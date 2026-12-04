// W1 (backend: API.md → „Klucz danych użytkownika”): klucz użytkownika
// K_u leży w Firestore udKeys/{uid}; serwer odwija nim klucz danych konta tylko na czas żądania. Appka pobiera K_u
// (albo tworzy przy pierwszym logowaniu), trzyma w SecureStore i wysyła w każdym żądaniu jako X-UD-Key.
// Firestore przez REST z ID tokenem Firebase – jak web (src/js/lib/userKey.js w backendzie), bez SDK.
import * as SecureStore from 'expo-secure-store';
import { firebaseConfig, firebaseEmulatorHost, udEnv } from '../config';
import { log, logFetch } from '../lib/log';

export const USER_KEY_HEADER = 'X-UD-Key';
const storeKey = () => `udpro.userkey.${udEnv}`;

// Klucz jest zawsze związany z UID: cudzy klucz wysłany z kontem, które swojego jeszcze nie ma, zostałby mu przypisany na stałe.
let cached: { uid: string; key: string } | null = null;
let loading: { uid: string; promise: Promise<string | null> } | null = null;
let failed: { uid: string; at: number } | null = null;
// Rośnie przy wylogowaniu i `force`; odczyt zaczęty wcześniej nie zapisuje już wyniku.
let generation = 0;
const RETRY_AFTER_MS = 60_000;
const KEY_FORMAT = /^[A-Za-z0-9_-]{43}$/; // 32 bajty w base64url, jak w regułach Firestore

// Zapisy i kasowanie w SecureStore po kolei: spóźniony zapis nie może wyprzedzić kasowania przy wylogowaniu.
let storeQueue: Promise<unknown> = Promise.resolve();
function inStoreQueue<T>(op: () => Promise<T>): Promise<T> {
  const run = storeQueue.then(op);
  storeQueue = run.catch(() => {});
  return run;
}

async function readStored(uid: string): Promise<string | null> {
  try {
    const entry = JSON.parse((await inStoreQueue(() => SecureStore.getItemAsync(storeKey()))) ?? 'null');
    return entry?.uid === uid && KEY_FORMAT.test(entry.key) ? entry.key : null;
  } catch {
    return null; // zapis bez UID albo uszkodzony – klucz z Firestore od nowa
  }
}

async function remember(uid: string, key: string, gen: number): Promise<void> {
  if (gen !== generation) return;
  cached = { uid, key };
  await inStoreQueue(async () => {
    if (gen === generation) await SecureStore.setItemAsync(storeKey(), JSON.stringify({ uid, key }));
  }).catch(() => {}); // bez SecureStore klucz działa z pamięci do końca sesji
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// UID z ID tokenu Firebase (claim user_id/sub) – adres dokumentu w Firestore.
export function uidFromIdToken(idToken: string): string | null {
  try {
    const payload = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const j = JSON.parse(atob(payload + '='.repeat((4 - (payload.length % 4)) % 4)));
    return j.user_id ?? j.sub ?? null;
  } catch {
    return null;
  }
}

async function fetchOrCreate(idToken: string, uid: string): Promise<string> {
  const base = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/udKeys`;
  const headers = { Authorization: `Bearer ${idToken}` };
  const read = async (): Promise<string | null> => {
    const res = await logFetch('key', `${base}/${encodeURIComponent(uid)}`, { headers });
    if (res.ok) {
      const key = ((await res.json()) as any)?.fields?.k?.stringValue;
      if (!KEY_FORMAT.test(key ?? '')) throw new Error('Firestore: klucz w złym formacie');
      return key;
    }
    if (res.status === 404) return null;
    throw new Error(`Firestore: HTTP ${res.status}`);
  };

  const existing = await read();
  if (existing) return existing;

  // require, nie import(): moduł jest w głównej paczce, a natywna część ładuje się dopiero przy tworzeniu klucza
  const { getRandomBytes } = require('expo-crypto') as typeof import('expo-crypto');
  const key = b64url(getRandomBytes(32));
  const res = await logFetch('key', `${base}?documentId=${encodeURIComponent(uid)}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { k: { stringValue: key } } }),
  });
  if (res.ok) return key;
  // równoległe logowanie (web, drugie urządzenie) utworzyło klucz pierwsze – bierzemy tamten
  const created = await read();
  if (created) return created;
  throw new Error(`Firestore: HTTP ${res.status}`);
}

// K_u dla nagłówka: z pamięci, z SecureStore, a w ostateczności z Firestore. null = brak (serwer odpowie 403/keyRequired,
// emulator: serwer dev ma własny klucz). Błąd Firestore nie blokuje żądania; kolejna próba po RETRY_AFTER_MS.
export async function userKey(idToken: string, opts?: { force?: boolean }): Promise<string | null> {
  if (firebaseEmulatorHost) return null;
  const uid = uidFromIdToken(idToken);
  if (!uid) return null;
  if (opts?.force) await clearUserKey();
  if (cached?.uid === uid) return cached.key;
  if (loading?.uid === uid) return loading.promise;
  const gen = generation;
  const promise = (async () => {
    const stored = opts?.force ? null : await readStored(uid);
    if (stored) {
      if (gen === generation) cached = { uid, key: stored };
      return stored;
    }
    if (failed?.uid === uid && Date.now() - failed.at < RETRY_AFTER_MS) return null;
    try {
      const key = await fetchOrCreate(idToken, uid);
      await remember(uid, key, gen);
      return key;
    } catch (e: any) {
      if (gen === generation) failed = { uid, at: Date.now() };
      log.warn('key', `klucz użytkownika niedostępny: ${String(e?.message ?? e).slice(0, 150)}`);
      return null;
    }
  })().finally(() => { if (loading?.promise === promise) loading = null; });
  loading = { uid, promise };
  return promise;
}

// Nagłówek klucza dla wywołań z własnym fetch (geo, recydywa) – jak w authFetch: zawsze, pusty gdy brak klucza.
export async function userKeyHeaders(idToken: string): Promise<Record<string, string>> {
  return { [USER_KEY_HEADER]: (await userKey(idToken)) ?? '' };
}

export async function clearUserKey(): Promise<void> {
  generation++;
  cached = null;
  loading = null;
  failed = null;
  await inStoreQueue(() => SecureStore.deleteItemAsync(storeKey())).catch(() => {});
}
