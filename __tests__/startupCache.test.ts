import { parseCache } from '../src/lib/startupCache';

jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../src/lib/log', () => ({ log: { warn: jest.fn() } }));

const raw = (o: object) => JSON.stringify({ v: 1, env: 'prod', email: 'a@b.pl', session: { name: 'A', isRegistered: true, isTermsConfirmed: true, isPatron: false }, ...o });

describe('parseCache', () => {
  test('zwraca wpis dla tego samego środowiska i konta (e-mail bez rozróżniania wielkości liter)', () => {
    expect(parseCache(raw({}), 'prod', ' A@B.pl ')?.session?.name).toBe('A');
  });
  test('ignoruje inne konto, środowisko i wersję', () => {
    expect(parseCache(raw({}), 'prod', 'x@y.pl')).toBeNull();
    expect(parseCache(raw({}), 'staging', 'a@b.pl')).toBeNull();
    expect(parseCache(raw({ v: 2 }), 'prod', 'a@b.pl')).toBeNull();
  });
  test('uszkodzony lub pusty plik = brak cache', () => {
    expect(parseCache('{nie json', 'prod', 'a@b.pl')).toBeNull();
    expect(parseCache(null, 'prod', 'a@b.pl')).toBeNull();
    expect(parseCache(raw({}), 'prod', '')).toBeNull();
  });
});

test('schemat backendu wraca z cache po ponownym odczycie pliku', () => {
  const { useCacheFor, cachedServerSchema, saveServerSchema, clearCache } = require('../src/lib/startupCache');
  const fs = require('expo-file-system');
  let stored = '';
  fs.File = class {
    get exists() { return !!stored; }
    textSync() { return stored; }
    write(v: string) { stored = v; }
    delete() { stored = ''; }
  };
  useCacheFor('prod', 'a@b.pl');
  expect(cachedServerSchema()).toBeNull();
  saveServerSchema(11);
  useCacheFor('staging', 'a@b.pl'); // inny klucz czyści pamięć…
  useCacheFor('prod', 'a@b.pl'); // …a powrót czyta z pliku
  expect(cachedServerSchema()).toBe(11);
  clearCache();
  expect(cachedServerSchema()).toBeNull();
});
