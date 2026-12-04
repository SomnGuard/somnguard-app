import { act, renderHook } from '@testing-library/react-native';
import { describe, expect, it } from '@jest/globals';
import { MonitoringProvider, useMonitoring } from './useMonitoring';

describe('useMonitoring', () => {
  it('requires its provider', () => {
    expect(() => renderHook(() => useMonitoring())).toThrow('useMonitoring debe usarse dentro de MonitoringProvider');
  });
  it('shares, sets and toggles monitoring state for children', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => <MonitoringProvider>{children}</MonitoringProvider>;
    const { result } = renderHook(() => useMonitoring(), { wrapper });
    expect(result.current.isMonitoring).toBe(false);
    act(() => result.current.setIsMonitoring(true));
    expect(result.current.isMonitoring).toBe(true);
    act(() => result.current.toggleMonitoring());
    expect(result.current.isMonitoring).toBe(false);
  });
});
