// W1: authFetch zawsze niesie X-UD-Key (pusty = brak klucza, a nie stara appka) i raz pobiera klucz od nowa przy 403 keyRequired.
jest.mock('../src/api/firebaseAuth', () => ({ refreshIdToken: jest.fn() }));
jest.mock('../src/api/userKey', () => ({ USER_KEY_HEADER: 'X-UD-Key', userKey: jest.fn() }));
jest.mock('../src/store/useAuth', () => ({ useAuth: { getState: jest.fn() } }));
jest.mock('../src/store/useAppUpdate', () => ({ useAppUpdate: { getState: jest.fn() } }));
jest.mock('../src/lib/appVersion', () => ({ clientHeaders: () => ({}) }));
jest.mock('../src/lib/log', () => ({ log: { info: jest.fn(), warn: jest.fn(), error: jest.fn() }, logFetch: jest.fn() }));
jest.mock('../src/config', () => ({ udConfig: { base: 'http://x' } }));

import { authFetch } from '../src/api/udApi';
import { userKey } from '../src/api/userKey';
import { logFetch } from '../src/lib/log';
import { useAuth } from '../src/store/useAuth';

const res = (status: number, body: unknown = {}) =>
  ({ status, ok: status < 300, clone: () => ({ json: async () => body }), json: async () => body }) as unknown as Response;
const sentKey = (call: number) => ((logFetch as jest.Mock).mock.calls[call][2].headers as Record<string, string>)['X-UD-Key'];

beforeEach(() => {
  jest.clearAllMocks();
  (useAuth.getState as jest.Mock).mockReturnValue({ idToken: 'id', expiresAt: Date.now() + 3_600_000, refreshToken: 'r1' });
});

it('bez klucza wysyła pusty nagłówek', async () => {
  (userKey as jest.Mock).mockResolvedValue(null);
  (logFetch as jest.Mock).mockResolvedValue(res(200));
  await authFetch('/api/rest/user/');
  expect(sentKey(0)).toBe('');
});

it('403 keyRequired: klucz z Firestore od nowa i jedna powtórka', async () => {
  (userKey as jest.Mock).mockResolvedValueOnce('old').mockResolvedValueOnce('fresh');
  (logFetch as jest.Mock).mockResolvedValueOnce(res(403, { keyRequired: true })).mockResolvedValueOnce(res(200));

  const r = await authFetch('/api/rest/user/');

  expect(r.status).toBe(200);
  expect(sentKey(0)).toBe('old');
  expect(sentKey(1)).toBe('fresh');
  expect((userKey as jest.Mock).mock.calls[1][1]).toEqual({ force: true });
});

it('zwykłe 403 (brak uprawnień) bez powtórki', async () => {
  (userKey as jest.Mock).mockResolvedValue('k');
  (logFetch as jest.Mock).mockResolvedValue(res(403, { error: 'Brak uprawnień' }));
  expect((await authFetch('/api/rest/app/x')).status).toBe(403);
  expect(logFetch).toHaveBeenCalledTimes(1);
});
