jest.mock('../src/api/udApi', () => {
  class ApiError extends Error {
    constructor(message: string, public status: number) {
      super(message);
    }
  }
  return { ApiError, authFetch: jest.fn() };
});
jest.mock('../src/config', () => ({ udConfig: { base: 'https://example.test' } }));

import { changeStatus, fetchApps, fetchStatusCounts, setReportFields } from '../src/api/apps';
import { authFetch } from '../src/api/udApi';
import { isExpectedError } from '../src/lib/log';

describe('fetchApps – błędy HTTP', () => {
  it('429 niesie status, więc jest oczekiwany (nie idzie do Sentry)', async () => {
    (authFetch as jest.Mock).mockResolvedValue({ ok: false, status: 429 });
    const err = await fetchApps().catch((e) => e);
    expect(err.status).toBe(429);
    expect(isExpectedError(err)).toBe(true);
  });

  it('500 nadal jest raportowany', async () => {
    (authFetch as jest.Mock).mockResolvedValue({ ok: false, status: 500 });
    const err = await fetchApps().catch((e) => e);
    expect(isExpectedError(err)).toBe(false);
  });
});

describe.each([
  ['fetchStatusCounts', () => fetchStatusCounts()],
  ['changeStatus', () => changeStatus('abc', 'confirmed')],
  ['setReportFields', () => setReportFields('abc', { externalId: '1' })],
])('%s – błędy HTTP', (_name, call) => {
  it('429 niesie status, więc jest oczekiwany (nie idzie do Sentry)', async () => {
    (authFetch as jest.Mock).mockResolvedValue({ ok: false, status: 429 });
    const err = await call().catch((e: unknown) => e);
    expect((err as { status?: number }).status).toBe(429);
    expect(isExpectedError(err)).toBe(true);
  });

  it('500 nadal jest raportowany', async () => {
    (authFetch as jest.Mock).mockResolvedValue({ ok: false, status: 500 });
    const err = await call().catch((e: unknown) => e);
    expect(isExpectedError(err)).toBe(false);
  });
});
