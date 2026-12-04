import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { apiFetch, setTokens, tokenStore } from '@/shared/api/client';
import { eventsApi } from './eventsApi';

jest.mock('@/shared/api/client', () => {
  class MockApiError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
  return { API_BASE_URL: 'http://api.local', ApiError: MockApiError, apiFetch: jest.fn(), setTokens: jest.fn(), tokenStore: { accessToken: null, refreshToken: null } };
});

const request = jest.mocked(apiFetch);
const fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
const oldFetch = globalThis.fetch;
const oldReader = globalThis.FileReader;

function response(status: number, options: { contentType?: string; blob?: Blob; blobError?: boolean; json?: unknown } = {}): Response {
  return {
    status, ok: status >= 200 && status < 300,
    headers: { get: (name: string) => name.toLowerCase() === 'content-type' ? options.contentType ?? 'image/jpeg' : null },
    blob: options.blobError ? async () => { throw new Error('bad blob'); } : async () => options.blob ?? new Blob(['image'], { type: 'image/jpeg' }),
    json: async () => options.json,
  } as unknown as Response;
}

describe('events API', () => {
  beforeEach(() => {
    request.mockReset(); fetchMock.mockReset();
    Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: fetchMock });
    tokenStore.accessToken = null; tokenStore.refreshToken = null;
  });
  afterEach(() => {
    Object.defineProperty(globalThis, 'fetch', { configurable: true, writable: true, value: oldFetch });
    if (oldReader) Object.defineProperty(globalThis, 'FileReader', { configurable: true, writable: true, value: oldReader });
    else delete (globalThis as { FileReader?: typeof FileReader }).FileReader;
  });

  it('builds a safe event query, normalizes snake case and sorts newest first', async () => {
    request.mockResolvedValueOnce([
      { id: 'old', device_id: 'd1', occurred_at: '2026-01-01T00:00:00Z', has_evidence: false },
      { id: 'new', deviceId: 'd1', occurredAt: '2026-02-01T00:00:00Z', isOfflineSync: true },
    ]);
    const events = await eventsApi.listEvents({ deviceId: 'device /1', page: 0, pageSize: 500, from: '2026-01-01T00:00:00Z', severity: 'HIGH', eventTypeId: 'type?1' });
    expect(events.map((event) => event.id)).toEqual(['new', 'old']);
    expect(events[0]).toMatchObject({ deviceId: 'd1', isOfflineSync: true, hasEvidence: null });
    expect(request).toHaveBeenCalledWith('/api/v1/events?device_id=device%20%2F1&page=1&page_size=100&from=2026-01-01T00%3A00%3A00Z&severity=HIGH&event_type_id=type%3F1', { method: 'GET' });
  });

  it('supports recent/today helpers and normalizes page metadata with defaults', async () => {
    request.mockResolvedValueOnce({ data: [{ id: 'e1', occurred_at: null }], pagination: { page: 4, page_size: 5, total_items: 11, total_pages: 3 } });
    await expect(eventsApi.listEventsPage({ deviceId: 'd1', page: 4, pageSize: 5 })).resolves.toEqual({
      data: [expect.objectContaining({ id: 'e1', occurredAt: null })],
      pagination: { page: 4, pageSize: 5, totalItems: 11, totalPages: 3 },
    });
    expect(request).toHaveBeenCalledWith('/api/v1/events?device_id=d1&page=4&page_size=5', { method: 'GET' });
    request.mockResolvedValueOnce({ data: [] });
    await eventsApi.listRecentEvents('d2', 7);
    expect(request).toHaveBeenLastCalledWith('/api/v1/events?device_id=d2&page=1&page_size=7', { method: 'GET' });
    request.mockResolvedValueOnce([]);
    await eventsApi.listTodayEvents('d3', 9);
    const query = String(request.mock.calls[2][0]);
    expect(query).toContain('/api/v1/events?device_id=d3&page=1&page_size=9&from=');
    expect(decodeURIComponent(query)).toMatch(/from=\d{4}-\d\d-\d\dT/);
    request.mockResolvedValueOnce({ data: [] });
    await expect(eventsApi.listEventsPage({ deviceId: 'd4', page: -2, pageSize: 0 })).resolves.toMatchObject({ pagination: { page: 1, pageSize: 10, totalPages: 0 } });
  });

  it('normalizes and memoizes the event type catalog', async () => {
    request.mockResolvedValueOnce({ data: [{ id: 't1', event_category_id: 'c1', is_active: true }] });
    await expect(eventsApi.getEventTypeCatalog()).resolves.toEqual([{ id: 't1', code: null, name: null, eventCategoryId: 'c1', isActive: true }]);
    await expect(eventsApi.getEventTypeCatalog()).resolves.toHaveLength(1);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('rejects missing evidence and maps HTTP/storage errors to safe messages', async () => {
    await expect(eventsApi.fetchEvidenceDataUrl('')).rejects.toMatchObject({ status: 404 });
    for (const [status, message] of [[401, 'Unauthorized'], [403, 'Forbidden'], [404, 'Evidence not found'], [502, 'Evidence storage unavailable'], [500, 'Ocurrió un error']] as const) {
      fetchMock.mockResolvedValueOnce(response(status));
      await expect(eventsApi.fetchEvidenceDataUrl(`e-${status}`)).rejects.toMatchObject({ status, message: expect.stringContaining(message) });
    }
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    await expect(eventsApi.fetchEvidenceDataUrl('e-net')).rejects.toMatchObject({ status: 0, message: expect.stringContaining('No hay conexión') });
  });

  it('rejects JSON, unreadable, and empty evidence payloads', async () => {
    fetchMock.mockResolvedValueOnce(response(200, { contentType: 'application/json' }));
    await expect(eventsApi.fetchEvidenceDataUrl('e-json')).rejects.toMatchObject({ status: 502 });
    fetchMock.mockResolvedValueOnce(response(200, { blobError: true }));
    await expect(eventsApi.fetchEvidenceDataUrl('e-blob')).rejects.toMatchObject({ status: 502 });
    fetchMock.mockResolvedValueOnce(response(200, { blob: new Blob([]) }));
    await expect(eventsApi.fetchEvidenceDataUrl('e-empty')).rejects.toMatchObject({ status: 502 });
  });

  it('refreshes once after 401 and converts image evidence to a data URL', async () => {
    tokenStore.accessToken = 'old-access'; tokenStore.refreshToken = 'refresh';
    class ReaderMock {
      result: string | null = null; onload: (() => void) | null = null; onerror: (() => void) | null = null;
      readAsDataURL() { this.result = 'data:image/jpeg;base64,aW1hZ2U='; this.onload?.(); }
    }
    Object.defineProperty(globalThis, 'FileReader', { configurable: true, writable: true, value: ReaderMock });
    fetchMock.mockResolvedValueOnce(response(401));
    fetchMock.mockResolvedValueOnce(response(200, { json: { access_token: 'new-access', refresh_token: 'new-refresh' } }));
    fetchMock.mockResolvedValueOnce(response(200));
    await expect(eventsApi.fetchEvidenceDataUrl('event/1')).resolves.toBe('data:image/jpeg;base64,aW1hZ2U=');
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'http://api.local/api/v1/events/event%2F1/evidence', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer old-access' }) }));
    expect(setTokens).toHaveBeenCalledWith('new-access', 'new-refresh');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
