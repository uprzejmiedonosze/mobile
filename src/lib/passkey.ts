import { udEnv } from '../config';
import { log } from './log';

// react-native-passkey czyta natywny moduł przy require (wzorzec jak google-signin w useAuth): w Expo Go / buildzie
// sprzed dodania biblioteki statyczny import wywaliłby apkę na starcie.
type PasskeyModule = typeof import('react-native-passkey');
let PasskeyLib: PasskeyModule['Passkey'] | null = null;
try {
  PasskeyLib = (require('react-native-passkey') as PasskeyModule).Passkey;
} catch (e: any) {
  log.warn('auth', `Passkey niedostępny (brak natywnego modułu): ${String(e?.message ?? e).slice(0, 120)}`);
}

// Passkey jest związany z domeną (RP ID = host backendu) i działa tylko tam, gdzie backend ma assetlinks.json / AASA
// z kluczem podpisu buildu – na prod (i shadow, ten sam env). Poza prod przycisk jest ukryty: na stagingu logowanie
// passkeyem kończyło się błędem „An unknown error occurred” (UD-MOBILE-A/E).
export const passkeysAllowed = (env: string, nativeAvailable: boolean): boolean => env === 'prod' && nativeAvailable;

export function passkeysEnabled(): boolean {
  try {
    return passkeysAllowed(udEnv, !!PasskeyLib && PasskeyLib.isSupported());
  } catch {
    return false;
  }
}

export function getPasskeyLib(): NonNullable<typeof PasskeyLib> {
  if (!PasskeyLib) throw new Error('Passkey niedostępny w tej wersji aplikacji.');
  return PasskeyLib;
}

// lbuchs/WebAuthn w backendzie (getGetArgs/getCreateArgs) oddaje opcje jak dla navigator.credentials: {publicKey: {...}}.
// react-native-passkey chce samo wnętrze – z opakowaniem Android dostawał zapytanie bez challenge/rpId i Credential Manager
// odpowiadał „An unknown error occurred” (UD-MOBILE-A/E).
export const webAuthnRequest = <T = any>(options: any): T => (options && typeof options === 'object' && options.publicKey ? options.publicKey : options);

// Użytkownik zamknął systemowe okno (iOS: UserCancelled, Android: UserCancelled / NotAllowed po anulowaniu).
export const isPasskeyCancelled = (e: any): boolean => /UserCancelled|Cancelled|Canceled/i.test(String(e?.error ?? e?.message ?? ''));

// Na urządzeniu nie ma passkeya dla tej domeny albo Credential Manager nie ma czego zaproponować (NoCredentials / NotSupported,
// m.in. „Passkeys not supported for this app”) – sytuacja użytkownika, nie usterka: nie idzie do Sentry (UD-MOBILE-A).
// Systemowe okno Credential Managera wisiało bez reakcji użytkownika aż do timeoutu („Request doesn't finish on time!”) –
// to bezczynność użytkownika, nie usterka: nie idzie do Sentry.
export const isPasskeyTimeout = (e: any): boolean => /doesn'?t finish on time|timed? ?out/i.test(String(e?.message ?? ''));

// iOS nie potrafi chwilowo zweryfikować powiązania webcredentials (apple-app-site-association pobiera przez CDN Apple, więc
// bywa to świeża instalacja, brak sieci albo cache Apple) – komunikat sam prosi o ponowienie za kilka sekund. To nie usterka kodu.
export const isPasskeyAssociationPending = (e: any): boolean =>
  /unable to verify webcredentials association/i.test(String(e?.message ?? ''));

// „Passkeys not supported for this app” bywa zgłaszane z innym kodem niż NotSupported (UD-MOBILE-10) – poznajemy po treści.
// Credential Manager zwraca tekst w języku systemu (pl: „Klucze dostępu nie są obsługiwane dla tej aplikacji”).
export const isPasskeyUnavailable = (e: any): boolean =>
  /^(NoCredentials|NotSupported)$/.test(String(e?.error ?? '')) ||
  /passkeys not supported for this app|klucze dostępu nie są obsługiwane dla tej aplikacji/i.test(String(e?.message ?? ''));
