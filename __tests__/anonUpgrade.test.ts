// Logowanie anonimowe (passkey, konto demo) też musi reagować na 426 ekranem aktualizacji, jak authFetch.
jest.mock('../src/config', () => ({ udConfig: { base: 'http://x' } }));
jest.mock('../src/lib/appVersion', () => ({ appVersion: '1.0.0', platform: 'android', clientHeaders: () => ({}) }));
jest.mock('../src/lib/log', () => ({
  log: { info: jest.fn(), warn: jest.fn(), debug: jest.fn(), error: jest.fn() },
  logFetch: jest.fn(),
}));
jest.mock('../src/lib/passkey', () => ({}));
jest.mock('../src/api/firebaseAuth', () => ({}));
jest.mock('../src/api/userKey', () => ({}));
jest.mock('../src/store/useAuth', () => ({}));
jest.mock('../src/store/useServer', () => ({}));

import { anonPost } from '../src/api/passkey';
import { logFetch } from '../src/lib/log';
import { useAppUpdate } from '../src/store/useAppUpdate';

const respond = (status: number, body: unknown) => {
  const res = { ok: status < 400, status, json: async () => body, clone: () => res };
  (logFetch as jest.Mock).mockResolvedValue(res);
};

describe('anonPost', () => {
  beforeEach(() => useAppUpdate.setState({ status: 'ok', storeUrl: '', message: '', lastCheck: 0 }));

  it('426 → ekran aktualizacji i błąd ze statusem', async () => {
    respond(426, { error: 'Zaktualizuj', storeUrl: 'https://store' });
    await expect(anonPost('/api/rest/passkey/login-options', {}, 'x')).rejects.toMatchObject({ status: 426 });
    expect(useAppUpdate.getState()).toMatchObject({ status: 'required', storeUrl: 'https://store', message: 'Zaktualizuj' });
  });

  it('inny błąd nie blokuje aplikacji', async () => {
    respond(500, { error: 'Awaria' });
    await expect(anonPost('/api/rest/passkey/login-options', {}, 'x')).rejects.toMatchObject({ status: 500 });
    expect(useAppUpdate.getState().status).toBe('ok');
  });
});
