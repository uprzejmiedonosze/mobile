// W1 (backend: docs/plans/2026-12-02-w1-klucze-uzytkownikow.md, API.md → „Klucz danych użytkownika”): klucz użytkownika
// K_u leży w Firestore udKeys/{uid}; serwer odwija nim klucz danych konta tylko na czas żądania. Appka pobiera K_u
// (albo tworzy przy pierwszym logowaniu), trzyma w SecureStore i wysyła w każdym żądaniu jako X-UD-Key.
// Firestore przez REST z ID tokenem Firebase – jak web (src/js/lib/userKey.js w backendzie), bez SDK.
import * as SecureStore from 'expo-secure-store';
import { firebaseConfig, firebaseEmulatorHost, udEnv } from '../config';
import { log, logFetch } from '../lib/log';

export const USER_KEY_HEADER = 'X-UD-Key';
const storeKey = () => `udpro.userkey.${udEnv}`;

let cached: string | null = null;
let loading: Promise<string | null> | null = null;
let failedAt = 0;
const RETRY_AFTER_MS = 60_000;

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

async function fetchOrCreate(idToken: string): Promise<string> {
  const uid = uidFromIdToken(idToken);
  if (!uid) throw new Error('Brak UID w tokenie Firebase.');
  const base = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/udKeys`;
  const headers = { Authorization: `Bearer ${idToken}` };
  const read = async (): Promise<string | null> => {
    const res = await logFetch('key', `${base}/${encodeURIComponent(uid)}`, { headers });
    if (res.ok) return ((await res.json()) as any)?.fields?.k?.stringValue ?? null;
    if (res.status === 404) return null;
    throw new Error(`Firestore: HTTP ${res.status}`);
  };

  const existing = await read();
  if (existing) return existing;

  const { getRandomBytes } = await import('expo-crypto'); // natywny moduł dopiero przy tworzeniu klucza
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
  if (opts?.force) {
    cached = null;
    failedAt = 0;
    await SecureStore.deleteItemAsync(storeKey()).catch(() => {});
  }
  if (cached) return cached;
  loading ??= (async () => {
    const stored = await SecureStore.getItemAsync(storeKey()).catch(() => null);
    if (stored) return (cached = stored);
    if (Date.now() - failedAt < RETRY_AFTER_MS) return null;
    try {
      const key = await fetchOrCreate(idToken);
      await SecureStore.setItemAsync(storeKey(), key);
      return (cached = key);
    } catch (e: any) {
      failedAt = Date.now();
      log.warn('key', `klucz użytkownika niedostępny: ${String(e?.message ?? e).slice(0, 150)}`);
      return null;
    }
  })().finally(() => { loading = null; });
  return loading;
}

// Nagłówek klucza dla wywołań z własnym fetch (geo, recydywa) – jak w authFetch: zawsze, pusty gdy brak klucza.
export async function userKeyHeaders(idToken: string): Promise<Record<string, string>> {
  return { [USER_KEY_HEADER]: (await userKey(idToken)) ?? '' };
}

export async function clearUserKey(): Promise<void> {
  cached = null;
  failedAt = 0;
  await SecureStore.deleteItemAsync(storeKey()).catch(() => {});
}
