import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ApiError, apiFetch, tokenStore } from '@/shared/api/client';
import {
  getDetectionPaused, getStreamSession, isExistingSessionError, isLiveKitHostStale,
  resolveLiveKitFallbackUrl, resolveLiveKitServerUrl, resolveStreamWebSocketUrl,
  startStream, stopStream, setDetectionPaused,
} from './streaming.service';

jest.mock('@/shared/api/client', () => {
  class MockApiError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
  return { API_BASE_URL: 'http://10.0.0.5:8080', ApiError: MockApiError, apiFetch: jest.fn(), tokenStore: { accessToken: null, refreshToken: null } };
});

const request = jest.mocked(apiFetch);

describe('streaming service', () => {
  beforeEach(() => { request.mockReset(); tokenStore.accessToken = null; tokenStore.refreshToken = null; });

  it('normalizes snake and camel stream session responses', async () => {
    request.mockResolvedValueOnce({ session_id: 's1', device_id: 'd1', token_viewer: 'viewer', ws_url: '/socket', expires_at: 'later', livekit_url: 'wss://lk.test', livekit_token: 'lk-token', room: 'room' });
    await expect(startStream('d1')).resolves.toEqual({ sessionId: 's1', deviceId: 'd1', tokenViewer: 'viewer', wsUrl: '/socket', expiresAt: 'later', livekitUrl: 'wss://lk.test', livekitToken: 'lk-token', room: 'room' });
    expect(request).toHaveBeenCalledWith('/api/v1/devices/d1/stream/start', { method: 'POST' });
    request.mockResolvedValueOnce({ sessionId: 's2', room: 'room-2' });
    await expect(startStream('d2')).resolves.toMatchObject({ sessionId: 's2', deviceId: 'd2', wsUrl: '/ws/stream' });
  });

  it('rejects start without a session id and maps missing existing sessions to null', async () => {
    request.mockResolvedValueOnce({ room: 'empty' });
    await expect(startStream('d1')).rejects.toThrow('identificador de sesión');
    request.mockRejectedValueOnce(new ApiError(404, 'missing'));
    await expect(getStreamSession('d1')).resolves.toBeNull();
    request.mockRejectedValueOnce(new ApiError(503, 'offline'));
    await expect(getStreamSession('d1')).rejects.toThrow('offline');
    request.mockResolvedValueOnce({ session_id: 's3', device_id: 'd3' });
    await expect(getStreamSession('d3')).resolves.toMatchObject({ sessionId: 's3', deviceId: 'd3' });
  });

  it('only stops an authenticated stream and includes the optional session id', async () => {
    await stopStream('d1', 's1');
    expect(request).not.toHaveBeenCalled();
    tokenStore.accessToken = 'access';
    await stopStream('d1', 's1');
    await stopStream('d2');
    expect(request).toHaveBeenNthCalledWith(1, '/api/v1/devices/d1/stream/stop', { method: 'POST', body: JSON.stringify({ session_id: 's1' }) });
    expect(request).toHaveBeenNthCalledWith(2, '/api/v1/devices/d2/stream/stop', { method: 'POST', body: '{}' });
  });

  it('reads and writes detection pause values from all supported response keys', async () => {
    request.mockResolvedValueOnce({ paused: false });
    await expect(setDetectionPaused('d1', true)).resolves.toBe(false);
    expect(request).toHaveBeenCalledWith('/api/v1/devices/d1/stream/detection', { method: 'POST', body: JSON.stringify({ paused: true }) });
    request.mockResolvedValueOnce({ detection_paused: true });
    await expect(getDetectionPaused('d1')).resolves.toBe(true);
    request.mockResolvedValueOnce({ detectionPaused: false });
    await expect(getDetectionPaused('d1')).resolves.toBe(false);
    request.mockResolvedValueOnce({});
    await expect(getDetectionPaused('d1')).resolves.toBe(false);
    request.mockResolvedValueOnce({});
    await expect(setDetectionPaused('d1', true)).resolves.toBe(true);
  });

  it('resolves websocket and LiveKit hosts safely, including stale LAN addresses', () => {
    expect(resolveStreamWebSocketUrl('wss://stream.test/ws')).toBe('wss://stream.test/ws');
    expect(resolveStreamWebSocketUrl('ws/stream')).toBe('ws://10.0.0.5:8080/ws/stream');
    expect(resolveLiveKitServerUrl('ws://localhost:7880/')).toBe('ws://10.0.0.5:7880');
    expect(resolveLiveKitServerUrl('not a url')).toBe('not a url');
    expect(resolveLiveKitFallbackUrl('ws://10.0.0.9:7880/')).toBe('ws://10.0.0.5:7880');
    expect(resolveLiveKitFallbackUrl('ws://10.0.0.5:7880/')).toBe('ws://10.0.0.5:7880');
    expect(isLiveKitHostStale('ws://192.168.1.5:7880')).toBe(true);
    expect(isLiveKitHostStale('ws://localhost:7880')).toBe(false);
    expect(isLiveKitHostStale('https://lk.example.com')).toBe(false);
    expect(isLiveKitHostStale('bad')).toBe(false);
    expect(isExistingSessionError(new ApiError(409, 'exists'))).toBe(true);
    expect(isExistingSessionError(new Error('exists'))).toBe(false);
  });
});
