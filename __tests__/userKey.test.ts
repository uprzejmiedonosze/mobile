// W1: klucz użytkownika z Firestore (src/api/userKey.ts). Kontrakt: API.md → „Klucz danych użytkownika” w backendzie.
const store = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItem: () => null, // config.ts czyta flagę konta demo
  getItemAsync: async (k: string) => store.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => { store.set(k, v); },
  deleteItemAsync: async (k: string) => { store.delete(k); },
}));
jest.mock('expo-crypto', () => ({ getRandomBytes: (n: number) => new Uint8Array(n).fill(7) }));
jest.mock('../src/lib/log', () => ({
  log: { info: () => {}, warn: () => {}, error: () => {} },
  logFetch: (_tag: string, url: string, init?: RequestInit) => (global as any).fetch(url, init),
}));

import { clearUserKey, uidFromIdToken, userKey } from '../src/api/userKey';

const b64url = (s: string) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const idToken = `h.${b64url(JSON.stringify({ user_id: 'uid-1', sub: 'uid-1' }))}.sig`;
const KEY = 'B'.repeat(43);
const otherToken = `h.${b64url(JSON.stringify({ user_id: 'uid-2', sub: 'uid-2' }))}.sig`;
const OTHER_KEY = 'D'.repeat(43);

const json = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body }) as unknown as Response;

beforeEach(async () => {
  store.clear();
  await clearUserKey();
});

describe('uidFromIdToken', () => {
  it('czyta user_id z ID tokenu Firebase', () => expect(uidFromIdToken(idToken)).toBe('uid-1'));
  it('zły token → null', () => expect(uidFromIdToken('abc')).toBeNull());
});

describe('userKey', () => {
  it('istniejący klucz: odczyt z Firestore, potem z pamięci', async () => {
    const fetchMock = jest.fn(async () => json(200, { fields: { k: { stringValue: KEY } } }));
    (global as any).fetch = fetchMock;

    expect(await userKey(idToken)).toBe(KEY);
    expect(await userKey(idToken)).toBe(KEY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as any[])[0]).toContain('/documents/udKeys/uid-1');
  });

  it('brak dokumentu: tworzy 32-bajtowy klucz raz (documentId = uid)', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    (global as any).fetch = jest.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return init?.method === 'POST' ? json(200, {}) : json(404, {});
    });

    const key = await userKey(idToken);

    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(calls[1].url).toContain('?documentId=uid-1');
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({ fields: { k: { stringValue: key } } });
  });

  it('wyścig przy tworzeniu: bierze klucz utworzony przez inne urządzenie', async () => {
    let reads = 0;
    (global as any).fetch = jest.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return json(409, {});
      return reads++ === 0 ? json(404, {}) : json(200, { fields: { k: { stringValue: KEY } } });
    });
    expect(await userKey(idToken)).toBe(KEY);
  });

  it('błąd Firestore nie blokuje żądania – null', async () => {
    (global as any).fetch = jest.fn(async () => json(403, {}));
    expect(await userKey(idToken)).toBeNull();
  });

  it('force pobiera klucz od nowa (nowe logowanie)', async () => {
    (global as any).fetch = jest.fn(async () => json(200, { fields: { k: { stringValue: KEY } } }));
    await userKey(idToken);
    const other = 'C'.repeat(43);
    (global as any).fetch = jest.fn(async () => json(200, { fields: { k: { stringValue: other } } }));
    expect(await userKey(idToken, { force: true })).toBe(other);
  });

  it('klucz w złym formacie: null, bez tworzenia nowego', async () => {
    const fetchMock = jest.fn(async () => json(200, { fields: { k: { stringValue: 'krótki' } } }));
    (global as any).fetch = fetchMock;
    expect(await userKey(idToken)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('po restarcie klucz z SecureStore, ale tylko dla tego samego konta', async () => {
    (global as any).fetch = jest.fn(async () => json(200, { fields: { k: { stringValue: KEY } } }));
    await userKey(idToken);
    const saved = [...store.entries()];
    const fresh = () => {
      let mod: typeof import('../src/api/userKey');
      jest.isolateModules(() => { mod = require('../src/api/userKey'); });
      return mod!;
    };
    const fetchMock = jest.fn(async () => json(200, { fields: { k: { stringValue: OTHER_KEY } } }));
    (global as any).fetch = fetchMock;

    expect(await fresh().userKey(idToken)).toBe(KEY);
    expect(fetchMock).not.toHaveBeenCalled();

    store.clear();
    saved.forEach(([k, v]) => store.set(k, v));
    expect(await fresh().userKey(otherToken)).toBe(OTHER_KEY);

    saved.forEach(([k]) => store.set(k, KEY)); // zapis bez UID (wcześniejsze buildy)
    expect(await fresh().userKey(otherToken)).toBe(OTHER_KEY);
  });
});

describe('zmiana konta nie miesza kluczy', () => {
  const tick = () => new Promise((r) => setTimeout(r, 5));
  let finishFirst: () => void;

  beforeEach(() => {
    (global as any).fetch = jest.fn((url: string) =>
      url.includes('uid-1')
        ? new Promise((r) => { finishFirst = () => r(json(200, { fields: { k: { stringValue: KEY } } })); })
        : Promise.resolve(json(200, { fields: { k: { stringValue: OTHER_KEY } } })));
  });

  it('token innego konta nie dostaje klucza z pamięci', async () => {
    const first = userKey(idToken);
    await tick();
    finishFirst();
    expect(await first).toBe(KEY);
    expect(await userKey(otherToken)).toBe(OTHER_KEY);
  });

  it('wylogowanie i logowanie na inne konto w trakcie wolnego odczytu', async () => {
    const first = userKey(idToken);
    await tick();
    await clearUserKey();
    const second = userKey(otherToken, { force: true });
    await tick();
    finishFirst();
    await first;

    expect(await second).toBe(OTHER_KEY);
    expect(await userKey(otherToken)).toBe(OTHER_KEY);
    expect([...store.values()].join()).not.toContain(KEY);
  });

  it('odczyt zakończony po wylogowaniu nie zostawia klucza na telefonie', async () => {
    const first = userKey(idToken);
    await tick();
    await clearUserKey();
    finishFirst();
    await first;
    expect(store.size).toBe(0);
  });
});
