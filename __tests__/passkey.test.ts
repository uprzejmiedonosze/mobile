jest.mock('expo-secure-store', () => ({ getItem: () => null })); // config.ts czyta flagę konta demo
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));

import { passkeysAllowed, isPasskeyCancelled, isPasskeyUnavailable, isPasskeyTimeout, isPasskeyAssociationPending, webAuthnRequest } from '../src/lib/passkey';

describe('passkeysAllowed', () => {
  it('włączone tylko na prod z natywnym modułem', () => {
    expect(passkeysAllowed('prod', true)).toBe(true);
    expect(passkeysAllowed('prod', false)).toBe(false);
    expect(passkeysAllowed('staging', true)).toBe(false);
  });

});

describe('isPasskeyCancelled', () => {
  it('rozpoznaje anulowanie przez usera', () => {
    expect(isPasskeyCancelled({ error: 'UserCancelled' })).toBe(true);
    expect(isPasskeyCancelled(new Error('Network'))).toBe(false);
  });
});

describe('webAuthnRequest', () => {
  it('zdejmuje opakowanie {publicKey} z opcji backendu (lbuchs/WebAuthn)', () => {
    const inner = { challenge: 'abc', rpId: 'uprzejmiedonosze.net', userVerification: 'required' };
    expect(webAuthnRequest({ publicKey: inner })).toBe(inner);
  });
  it('opcje bez opakowania zostawia bez zmian', () => {
    const inner = { challenge: 'abc', rpId: 'uprzejmiedonosze.net' };
    expect(webAuthnRequest(inner)).toBe(inner);
  });
});

describe('isPasskeyTimeout', () => {
  it('rozpoznaje timeout okna Credential Managera', () => {
    expect(isPasskeyTimeout(new Error("Request doesn't finish on time!"))).toBe(true);
    expect(isPasskeyTimeout(new Error('fetch failed'))).toBe(false);
    expect(isPasskeyTimeout(null)).toBe(false);
  });
});

describe('isPasskeyAssociationPending', () => {
  it('rozpoznaje chwilowy błąd weryfikacji webcredentials na iOS', () => {
    expect(isPasskeyAssociationPending(new Error('The operation couldn’t be completed. Unable to verify webcredentials association of X with domain uprzejmiedonosze.net. Please try again in a few seconds.'))).toBe(true);
    expect(isPasskeyAssociationPending(new Error('fetch failed'))).toBe(false);
    expect(isPasskeyAssociationPending(null)).toBe(false);
  });
});

describe('isPasskeyUnavailable', () => {
  it('brak passkeya / NotSupported z Credential Managera to nie usterka', () => {
    expect(isPasskeyUnavailable({ error: 'NoCredentials', message: 'x' })).toBe(true);
    expect(isPasskeyUnavailable({ error: 'NotSupported', message: 'Passkeys not supported for this app' })).toBe(true);
  });
  it('polski komunikat systemowy też', () => {
    expect(isPasskeyUnavailable({ error: 'Native error', message: 'Klucze dostępu nie są obsługiwane dla tej aplikacji' })).toBe(true);
  });
  it('„not supported for this app” z innym kodem też', () => {
    expect(isPasskeyUnavailable({ error: 'Native error', message: 'Passkeys not supported for this app' })).toBe(true);
  });
  it('inne błędy nadal raportujemy', () => {
    expect(isPasskeyUnavailable({ error: 'RequestFailed' })).toBe(false);
    expect(isPasskeyUnavailable(new Error('fetch failed'))).toBe(false);
    expect(isPasskeyUnavailable(null)).toBe(false);
  });
});
