// Odrzucony refresh token wylogowuje; przy błędzie sieci sesja zostaje.
jest.mock('../src/api/firebaseAuth', () => ({ refreshIdToken: jest.fn() }));
jest.mock('../src/api/userKey', () => ({ USER_KEY_HEADER: 'X-UD-Key', userKey: async () => null })); // klucz W1: osobno w userKey.test.ts
jest.mock('../src/store/useAuth', () => ({ useAuth: { getState: jest.fn() } }));
jest.mock('../src/store/useAppUpdate', () => ({ useAppUpdate: { getState: jest.fn() } }));
jest.mock('../src/lib/appVersion', () => ({ clientHeaders: () => ({}) }));
jest.mock('../src/lib/log', () => ({ log: { info: jest.fn(), warn: jest.fn(), error: jest.fn() }, logFetch: jest.fn() }));
jest.mock('../src/config', () => ({ udConfig: { base: 'http://x' } }));

import { refreshIdToken } from '../src/api/firebaseAuth';
import { authFetch, validIdToken } from '../src/api/udApi';
import { logFetch } from '../src/lib/log';
import { useAuth } from '../src/store/useAuth';

const state = { idToken: '', expiresAt: 0, refreshToken: 'r1', logout: jest.fn(async () => {}), applySession: jest.fn() };
const rejected = () => Object.assign(new Error('TOKEN_EXPIRED'), { tokenRejected: true });

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(state, { idToken: '', expiresAt: 0, refreshToken: 'r1' });
  (useAuth.getState as jest.Mock).mockReturnValue(state);
});

describe('odrzucona sesja', () => {
  it('validIdToken wylogowuje raz, także przy równoległych wywołaniach', async () => {
    (refreshIdToken as jest.Mock).mockRejectedValue(rejected());
    const results = await Promise.allSettled([validIdToken(), validIdToken()]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(state.logout).toHaveBeenCalledTimes(1);
  });

  it('401 z serwera i odrzucony refresh token też wylogowują', async () => {
    Object.assign(state, { idToken: 'id', expiresAt: Date.now() + 3_600_000 });
    (logFetch as jest.Mock).mockResolvedValue({ status: 401, ok: false });
    (refreshIdToken as jest.Mock).mockRejectedValue(rejected());
    await expect(authFetch('/api/rest/user/')).rejects.toThrow('TOKEN_EXPIRED');
    expect(state.logout).toHaveBeenCalledTimes(1);
  });

  it('błąd sieci nie wylogowuje', async () => {
    (refreshIdToken as jest.Mock).mockRejectedValue(Object.assign(new Error('Brak połączenia z internetem.'), { status: 0 }));
    await expect(validIdToken()).rejects.toThrow('Brak połączenia');
    expect(state.logout).not.toHaveBeenCalled();
  });

  it('nowsze logowanie w międzyczasie zostaje', async () => {
    (refreshIdToken as jest.Mock).mockImplementation(async () => {
      state.refreshToken = 'r2';
      throw rejected();
    });
    await expect(validIdToken()).rejects.toThrow('TOKEN_EXPIRED');
    expect(state.logout).not.toHaveBeenCalled();
  });
});
