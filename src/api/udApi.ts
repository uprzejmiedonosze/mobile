// Klient API UD z tokenem Firebase (Bearer) – ten sam mechanizm co web:
// AuthMiddleware weryfikuje Firebase ID token (RS256), endpointy /api/rest/*.
// Po zalogowaniu wołamy też POST /api/verify-token jak webowy postIdToken()
// (src/js/firebase.js) – zakłada sesję/telemetrię po stronie serwera.
import { udConfig } from '../config';
import { log, logFetch } from '../lib/log';
import { refreshIdToken } from './firebaseAuth';
import { useAuth } from '../store/useAuth';
import { useAppUpdate } from '../store/useAppUpdate';
import { clientHeaders } from '../lib/appVersion';
import { parseServerSchema } from '../lib/apiSchema';
import { useServer } from '../store/useServer';
import { retryTransient } from '../lib/retry';
import { USER_KEY_HEADER, userKey } from './userKey';

export async function verifySession(idToken: string): Promise<{ email?: string; name?: string } | null> {
  try {
    // Nowe logowanie (może to być inne konto) – klucz z Firestore od nowa.
    const key = await userKey(idToken, { force: true });
    const res = await logFetch('auth', `${udConfig.base}/api/verify-token`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${idToken}`, ...clientHeaders(), [USER_KEY_HEADER]: key ?? '' },
    });
    if (res.status === 426) await handleUpgradeRequired(res);
    if (!res.ok) {
      log.warn('auth', `verify-token: HTTP ${res.status} (non-fatal)`);
      return null;
    }
    const j = (await res.json()) as any;
    log.info('auth', `verify-token OK (${j?.user_email ?? '?'})`);
    if (j?.keyRequired) log.warn('auth', 'konto ma klucz danych, a appka go nie pobrała (Firestore)');
    return { email: j?.user_email, name: j?.user_name };
  } catch (e: any) {
    log.warn('auth', `verify-token: ${String(e?.message ?? e).slice(0, 150)} (non-fatal)`);
    return null;
  }
}

// Odświeża sesję. Gdy Firebase odrzuci refresh token, wylogowujemy – inaczej appka zostawałaby na ekranie błędu.
// Inny token w store = w międzyczasie było nowe logowanie, którego nie ruszamy.
async function refreshSession(refreshToken: string) {
  try {
    const sess = await refreshIdToken(refreshToken);
    useAuth.getState().applySession(sess);
    return sess;
  } catch (e: any) {
    if (e?.tokenRejected && useAuth.getState().refreshToken === refreshToken) {
      log.warn('auth', `sesja odrzucona (${String(e?.message ?? e).slice(0, 150)}) – wylogowuję`);
      await useAuth.getState().logout().catch(() => {});
    }
    throw e;
  }
}

// Zwraca ważny ID token (odświeża gdy <60s do końca). Rzuca gdy brak sesji.
export async function validIdToken(): Promise<string> {
  const s = useAuth.getState();
  if (s.idToken && Date.now() < s.expiresAt - 60_000) return s.idToken;
  if (!s.refreshToken) throw new Error('Brak sesji – zaloguj się (Konto).');
  // Jedno odświeżanie naraz: start appki z pamięci podręcznej odpala je w tle, a pulpit prosi o token w tej samej chwili.
  refreshing ??= (async () => {
    log.info('auth', 'odświeżam ID token…');
    return (await refreshSession(s.refreshToken)).idToken;
  })().finally(() => { refreshing = null; });
  return refreshing;
}
let refreshing: Promise<string> | null = null;

const DEFAULT_TIMEOUT_MS = 20_000;
// Upload zdjęć i analiza wizyjna (ALPR + LLM po stronie serwera) trwają dłużej niż zwykłe wywołanie.
export const UPLOAD_TIMEOUT_MS = 90_000;

// 426 = serwer wymaga nowszej wersji aplikacji → ekran blokujący (useAppUpdate), niezależnie od wołającego.
export async function handleUpgradeRequired(res: Response): Promise<never> {
  let body: any = null;
  try { body = await res.clone().json(); } catch { /* nie-JSON */ }
  useAppUpdate.getState().require({ storeUrl: body?.storeUrl, error: body?.error });
  throw new ApiError(body?.error ? String(body.error) : 'Wymagana aktualizacja aplikacji.', 426);
}

// Jedno wywołanie z timeoutem (łączy się z init.signal wołającego) i czytelnymi błędami sieci.
async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const outer = init.signal;
  const onOuterAbort = () => ctrl.abort();
  if (outer) {
    if (outer.aborted) ctrl.abort();
    else outer.addEventListener('abort', onOuterAbort);
  }
  let timedOut = false;
  const t = setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs);
  try {
    return await logFetch('api', url, { ...init, signal: ctrl.signal });
  } catch (e: any) {
    if (e?.name === 'AbortError') {
      if (timedOut) throw new ApiError('Serwer nie odpowiada – spróbuj ponownie.', 0);
      throw e; // anulowane przez wołającego
    }
    throw new OfflineError();
  } finally {
    clearTimeout(t);
    outer?.removeEventListener('abort', onOuterAbort);
  }
}

// fetch z Bearer + nagłówek wersji klienta + timeout + jeden retry po refreshu przy 401. GET/HEAD dodatkowo ponawiamy
// przy 502/503/504 i zerwanym połączeniu (retryTransient) – bez timeoutów, bo te już trwały pełne timeoutMs.
export async function authFetch(path: string, init?: RequestInit, opts?: { timeoutMs?: number }): Promise<Response> {
  const token = await validIdToken();
  const url = path.startsWith('http') ? path : `${udConfig.base}${path}`;
  const timeoutMs = opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const idempotent = ['GET', 'HEAD'].includes((init?.method ?? 'GET').toUpperCase());
  // X-UD-Key zawsze (pusty, gdy klucza brak): bez nagłówka serwer uznaje appkę za sprzed W1 i odpowiada 426.
  const call = async (bearer: string, key: string | null) => {
    const headers = { ...(init?.headers as any), ...clientHeaders(), Authorization: `Bearer ${bearer}`, [USER_KEY_HEADER]: key ?? '' };
    const once = () => fetchWithTimeout(url, { ...init, headers }, timeoutMs);
    return idempotent ? retryTransient(once, { isTransientError: (e) => e instanceof OfflineError }) : once();
  };
  let res = await call(token, await userKey(token));
  if (res.status === 401) {
    const s = useAuth.getState();
    if (!s.refreshToken) return res;
    log.info('auth', '401 – odświeżam i ponawiam raz');
    const fresh = (await refreshSession(s.refreshToken)).idToken;
    res = await call(fresh, await userKey(fresh));
  }
  if (res.status === 403 && (await isKeyRequired(res))) {
    log.info('key', '403 keyRequired – pobieram klucz z Firestore i ponawiam raz');
    const bearer = await validIdToken();
    res = await call(bearer, await userKey(bearer, { force: true }));
  }
  // schemat backendu (X-UD-Server-Schema) – nowsza appka chowa to, czego starszy backend nie ma (lib/apiSchema.ts)
  const serverSchema = parseServerSchema(res.headers?.get?.('X-UD-Server-Schema'));
  if (serverSchema != null) useServer.getState().setSchema(serverSchema);
  if (res.status === 426) await handleUpgradeRequired(res);
  return res;
}

// 403 z `keyRequired` (API.md → „Klucz danych użytkownika”): brak albo nieaktualny klucz w SecureStore.
async function isKeyRequired(res: Response): Promise<boolean> {
  try {
    return ((await res.clone().json()) as any)?.keyRequired === true;
  } catch {
    return false;
  }
}

// Błąd odpowiedzi API UD: backend zwraca {error, status, field?} (JsonErrorRenderer; `field` przy 422 –
// nazwa pola formularza, którego dotyczy walidacja serwerowa).
export class ApiError extends Error {
  constructor(message: string, public status: number, public field?: string, public quota?: PhotoQuota) {
    super(message);
  }
}

// Brak połączenia (fetch nie dostał żadnej odpowiedzi) – w odróżnieniu od timeoutu można od razu ponowić.
export class OfflineError extends ApiError {
  constructor() {
    super('Brak połączenia z internetem.', 0);
  }
}

// Limit unikalnych przetworzonych zdjęć (backend: store/PhotoQuota.php) – w odpowiedzi pulpitu i w błędzie 402 (`quota`).
// `limit`/`remaining` = null → bez limitu (patron 50 zł); okno kroczące `windowDays` dni, `resetsAt` = unix ts zwolnienia najstarszego miejsca.
// `tiers` = progi limitu rosnąco wg miesięcznej kwoty wsparcia w zł (pierwszy `minAmount: 0` = bez wsparcia; limit null = bez limitu) – brak u starszego backendu.
export type QuotaTier = { minAmount: number; limit: number | null };
export type PhotoQuota = { used: number; limit: number | null; remaining: number | null; windowDays: number; resetsAt: number | null; tier: string; tiers?: QuotaTier[] };

// 402 = limit zdjęć wyczerpany (komunikat serwera zawiera datę i link do Patronite).
export const isPhotoQuotaError = (e: unknown): e is ApiError => e instanceof ApiError && e.status === 402;

// res.json() albo ApiError z komunikatem serwera (zamiast ogólnego „HTTP 422”).
export async function apiJson<T>(res: Response, fallback: string): Promise<T> {
  if (res.ok) return (await res.json()) as T;
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* nie-JSON (np. HTML z proxy) */
  }
  throw new ApiError(body?.error ? String(body.error) : `${fallback} (HTTP ${res.status}).`, res.status, body?.field, body?.quota);
}
