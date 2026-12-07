import { forcesPolice, policyNote, recipientPolicy, toVoivodeship } from '../src/lib/recipientPolicy';

test('polityka adresata: wideo → wojewódzka skrzynka, tylko Policja → komisariat, reszta → wybór użytkownika', () => {
  expect(recipientPolicy({ requiresVideo: true, stopAgresjiOnly: true })).toBe('voivodeship'); // hałas, drift mają obie flagi
  expect(recipientPolicy({ stopAgresjiOnly: true })).toBe('police');
  expect(recipientPolicy({})).toBe('sm');
  expect(recipientPolicy(undefined)).toBe('sm');
});

test('Straż Miejska jest wykluczona dla police i voivodeship, a komunikaty się różnią', () => {
  expect(forcesPolice('sm')).toBe(false);
  expect(forcesPolice('police')).toBe(true);
  expect(forcesPolice('voivodeship')).toBe(true);
  expect(policyNote('sm')).toBeNull();
  expect(policyNote('police')).toContain('na Policję');
  expect(policyNote('voivodeship')).toContain('wojewódzką skrzynkę');
});

test('film: każde zgłoszenie na Policję idzie na skrzynkę wojewódzką', () => {
  expect(toVoivodeship('sm', true)).toBe(true);
  expect(toVoivodeship('police', true)).toBe(true);
  expect(toVoivodeship('police', false)).toBe(false);
  expect(toVoivodeship('voivodeship', false)).toBe(true);
  expect(policyNote('police', true)).toContain('z filmem');
  expect(policyNote('sm', true)).toContain('wojewódzką skrzynkę');
  expect(policyNote('voivodeship', true)).toContain('Ta kategoria');
});
