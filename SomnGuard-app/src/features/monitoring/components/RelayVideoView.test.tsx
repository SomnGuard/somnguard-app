import React from 'react';
import { act, render } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { resolveStreamWebSocketUrl } from '../services/streaming.service';
import { RelayVideoView } from './RelayVideoView';

const mockTranslate = (key: string) => key;

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: mockTranslate }) }));
jest.mock('expo-image', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const Native = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Image: ({ source, onLoad }: { source: { uri: string }; onLoad: () => void }) =>
      ReactActual.createElement(Native.View, { testID: source.uri, onLoad } as never),
  };
});
jest.mock('../services/streaming.service', () => ({
  resolveStreamWebSocketUrl: jest.fn((url: string) => url),
}));

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  static failNext = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  readonly send = jest.fn<(data: string) => void>();
  readonly close = jest.fn<() => void>();

  constructor(readonly url: string) {
    if (MockWebSocket.failNext) {
      MockWebSocket.failNext = false;
      throw new Error('socket construction failed');
    }
    MockWebSocket.instances.push(this);
  }
}

const originalWebSocket = globalThis.WebSocket;
const session = { sessionId: 'session-1', deviceId: 'device-1', wsUrl: 'ws://relay.test' };
const payload = 'a'.repeat(1000);
const frameMessage = (data: string) => ({ data: JSON.stringify({ type: 'frame', data }) });

function installWebSocket() {
  Object.defineProperty(globalThis, 'WebSocket', { configurable: true, value: MockWebSocket });
}

async function advanceTimers(milliseconds = 0) {
  await act(async () => { await jest.advanceTimersByTimeAsync(milliseconds); });
}

describe('RelayVideoView websocket and frame handling', () => {
  const onFrame = jest.fn<() => void>();
  const onDeviceStatus = jest.fn<(status: string) => void>();

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-04T12:00:00Z'));
    jest.clearAllMocks();
    MockWebSocket.instances = [];
    MockWebSocket.failNext = false;
    installWebSocket();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    Object.defineProperty(globalThis, 'WebSocket', { configurable: true, value: originalWebSocket });
  });

  it('subscribes, rejects malformed frames, paints alternating buffers, and reports status', async () => {
    const view = render(<RelayVideoView session={session as never} onFrame={onFrame} onDeviceStatus={onDeviceStatus} />);
    await advanceTimers();
    const socket = MockWebSocket.instances[0];
    expect(resolveStreamWebSocketUrl).toHaveBeenCalledWith('ws://relay.test');
    expect(socket.url).toBe('ws://relay.test');

    act(() => socket.onopen?.());
    expect(socket.send).toHaveBeenCalledTimes(3);
    expect(socket.send).toHaveBeenNthCalledWith(1, JSON.stringify({ type: 'subscribe', session_id: 'session-1' }));

    act(() => {
      socket.onmessage?.({ data: new Blob(['ignored']) });
      socket.onmessage?.({ data: '{invalid json' });
      socket.onmessage?.(frameMessage('short'));
      socket.onmessage?.(frameMessage('x'.repeat(700_001)));
    });
    expect(onFrame).not.toHaveBeenCalled();

    act(() => socket.onmessage?.(frameMessage(payload)));
    expect(onFrame).toHaveBeenCalledTimes(1);
    const uri = `data:image/jpeg;base64,${payload}`;
    act(() => view.getByTestId(uri).props.onLoad());

    act(() => socket.onmessage?.({ data: JSON.stringify({ type: 'status', status: 'ACTIVE' }) }));
    expect(onDeviceStatus).toHaveBeenCalledWith('ACTIVE');
    await advanceTimers(200);
    act(() => socket.onmessage?.(frameMessage(`data:image/jpeg;base64,${payload}`)));
    const secondBuffer = view.getAllByTestId(uri);
    expect(secondBuffer.length).toBeGreaterThanOrEqual(1);

    act(() => secondBuffer[0].props.onLoad());
    expect(view.queryByText('monitoring.waitingForVideo')).toBeNull();
    view.unmount();
    expect(socket.close).toHaveBeenCalled();
  });

  it('shows pre-video errors and retries a disconnected socket with the short post-frame delay', async () => {
    const view = render(<RelayVideoView session={session as never} onFrame={onFrame} onDeviceStatus={onDeviceStatus} />);
    await advanceTimers();
    const socket = MockWebSocket.instances[0];

    act(() => socket.onmessage?.({ data: JSON.stringify({ type: 'error' }) }));
    expect(view.getByText('monitoring.streamConnectionError')).toBeTruthy();
    act(() => socket.onerror?.());
    expect(view.getByText('monitoring.streamConnectionError')).toBeTruthy();

    act(() => socket.onmessage?.(frameMessage(payload)));
    act(() => socket.onclose?.());
    await advanceTimers(1199);
    expect(MockWebSocket.instances).toHaveLength(1);
    await advanceTimers(1);
    expect(MockWebSocket.instances).toHaveLength(2);
    view.unmount();
  });

  it('retries after a synchronous socket construction error and resets buffers on session change', async () => {
    MockWebSocket.failNext = true;
    const view = render(<RelayVideoView session={session as never} onFrame={onFrame} onDeviceStatus={onDeviceStatus} />);
    await advanceTimers();
    expect(MockWebSocket.instances).toHaveLength(0);
    await advanceTimers(1499);
    expect(MockWebSocket.instances).toHaveLength(0);
    await advanceTimers(1);
    expect(MockWebSocket.instances).toHaveLength(1);
    const firstSocket = MockWebSocket.instances[0];

    act(() => firstSocket.onmessage?.(frameMessage(payload)));
    const nextSession = { ...session, sessionId: 'session-2' };
    view.rerender(<RelayVideoView session={nextSession as never} onFrame={onFrame} onDeviceStatus={onDeviceStatus} />);
    await advanceTimers();
    expect(firstSocket.close).toHaveBeenCalled();
    expect(MockWebSocket.instances).toHaveLength(2);
    expect(view.queryByTestId(`data:image/jpeg;base64,${payload}`)).toBeNull();
    view.unmount();
  });
});
