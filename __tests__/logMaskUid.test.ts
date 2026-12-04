// UID konta nie może trafić do logu ani do Sentry z adresu klucza w Firestore.
import { logFetch, maskUid } from '../src/lib/log';

const BASE = 'https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents/udKeys';

it('maskuje UID w ścieżce i w documentId, resztę zostawia', () => {
  expect(maskUid(`${BASE}/SekretUid1`)).toBe(`${BASE}/…`);
  expect(maskUid(`${BASE}?documentId=SekretUid1`)).toBe(`${BASE}?documentId=…`);
  expect(maskUid('https://x/api/rest/app/abc?q=1')).toBe('https://x/api/rest/app/abc?q=1');
});

it('logFetch pyta o pełny adres, a w logu nie ma UID – także w treści błędu i przy zerwanym połączeniu', async () => {
  const lines: string[] = [];
  const spies = (['log', 'warn', 'error'] as const).map((m) => jest.spyOn(console, m).mockImplementation((...a: unknown[]) => { lines.push(String(a[0])); }));
  const body = JSON.stringify({ error: { message: 'Document "projects/p/databases/(default)/documents/udKeys/SekretUid1" not found.' } });
  const fetchMock = jest.fn(async (_url: string) => ({ ok: false, status: 404, clone: () => ({ text: async () => body }) }));
  (global as any).fetch = fetchMock;
  await logFetch('key', `${BASE}/SekretUid1`);
  (global as any).fetch = async () => { throw new Error(`fetch failed: ${BASE}/SekretUid1`); };
  await expect(logFetch('key', `${BASE}/SekretUid1`)).rejects.toThrow();
  spies.forEach((s) => s.mockRestore());

  expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/SekretUid1`);
  expect(lines).toHaveLength(4);
  expect(lines.join('\n')).not.toContain('SekretUid1');
});
