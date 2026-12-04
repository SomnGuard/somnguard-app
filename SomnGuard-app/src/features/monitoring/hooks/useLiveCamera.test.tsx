import { act, renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { getStreamSession, isExistingSessionError, startStream, stopStream } from '../services/streaming.service';
import { useLiveCamera } from './useLiveCamera';

jest.mock('../services/streaming.service', () => ({
  getStreamSession: jest.fn(), isExistingSessionError: jest.fn(), startStream: jest.fn(), stopStream: jest.fn(),
}));
const startRequest = jest.mocked(startStream);
const getSession = jest.mocked(getStreamSession);
const stopRequest = jest.mocked(stopStream);
const existingError = jest.mocked(isExistingSessionError);
const session = { sessionId: 's1', deviceId: 'd1', room: 'r1', tokenViewer: 'viewer', wsUrl: '/ws', expiresAt: '' };

describe('useLiveCamera', () => {
  beforeEach(() => {
    startRequest.mockReset(); getSession.mockReset(); stopRequest.mockReset(); existingError.mockReset();
    stopRequest.mockResolvedValue(undefined);
    existingError.mockImplementation((error) => error instanceof Error && error.message === 'already active');
  });
  it('starts a stream, clears errors and stops its active session', async () => {
    startRequest.mockResolvedValue(session); stopRequest.mockResolvedValue(undefined);
    const { result } = renderHook(() => useLiveCamera());
    await act(async () => { await result.current.start('d1'); });
    expect(result.current.session).toEqual(session);
    expect(result.current.isStarting).toBe(false);
    await act(async () => { await result.current.stop(); });
    expect(stopRequest).toHaveBeenCalledWith('d1', 's1');
    expect(result.current.session).toBeNull();
    expect(result.current.isStopping).toBe(false);
  });
  it('reuses an existing session on conflict and reports other start errors', async () => {
    startRequest.mockRejectedValueOnce(new Error('already active'));
    getSession.mockResolvedValueOnce(session);
    const { result } = renderHook(() => useLiveCamera());
    await act(async () => { await result.current.start('d1'); });
    expect(result.current.session).toEqual(session);
    startRequest.mockRejectedValueOnce(new Error('camera denied'));
    await act(async () => { await result.current.start('d2'); });
    expect(result.current.error).toBe('camera denied');
    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();
  });
  it('preserves the conflict when no existing session can be retrieved', async () => {
    const error = new Error('already active');
    startRequest.mockRejectedValue(error); getSession.mockResolvedValue(null);
    const { result } = renderHook(() => useLiveCamera());
    await act(async () => { await result.current.start('d1'); });
    expect(result.current.error).toBe('already active');
  });
  it('guards concurrent starts and maps non-Error failures', async () => {
    let finish!: (value: typeof session) => void;
    startRequest.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const { result } = renderHook(() => useLiveCamera());
    let first!: Promise<typeof session | null>;
    await act(async () => {
      first = result.current.start('d1');
      await expect(result.current.start('d1')).resolves.toBeNull();
      finish(session);
      await first;
    });
    expect(startRequest).toHaveBeenCalledTimes(1);
    startRequest.mockRejectedValueOnce('unknown');
    await act(async () => { await result.current.start('d2'); });
    expect(result.current.error).toBe('No se pudo iniciar la cámara.');
  });
  it('maps stop failures and cleans up active streams when unmounted', async () => {
    startRequest.mockResolvedValue(session); stopRequest.mockRejectedValueOnce(new Error('stop rejected'));
    const { result, unmount } = renderHook(() => useLiveCamera());
    await act(async () => { await result.current.start('d1'); });
    await act(async () => { await result.current.stop(); });
    expect(result.current.error).toBe('stop rejected');
    await act(async () => { await result.current.start('d1'); });
    unmount();
    expect(stopRequest).toHaveBeenLastCalledWith('d1', 's1');
  });
  it('stops a session that starts after the hook has already unmounted', async () => {
    let finish!: (value: typeof session) => void;
    startRequest.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    stopRequest.mockResolvedValue(undefined);
    const { result, unmount } = renderHook(() => useLiveCamera());
    let starting!: Promise<typeof session | null>;
    act(() => { starting = result.current.start('d1'); });
    unmount(); finish(session);
    await expect(starting).resolves.toBeNull();
    expect(stopRequest).toHaveBeenCalledWith('d1', 's1');
  });
});
