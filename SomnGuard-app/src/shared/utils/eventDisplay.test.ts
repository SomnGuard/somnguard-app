import { describe, expect, it } from '@jest/globals';
import { AlertSeverity } from '@/shared/theme/theme';
import {
  categoryIcon,
  categoryOfTypeId,
  categoryTypeIds,
  eventCategoryOf,
  eventDateKey,
  formatEventTime,
  severityColor,
  toAlertSeverity,
} from '@/shared/utils/eventDisplay';

describe('event severity presentation', () => {
  it.each([
    ['info', 'INFO'],
    ['WARNING', 'WARNING'],
    ['high', 'HIGH'],
    ['critical', 'CRITICAL'],
  ])('maps %s to the supported severity', (input, expected) => {
    expect(toAlertSeverity(input)).toBe(expected);
  });

  it('uses INFO for missing and unknown severities and resolves the palette color', () => {
    expect(toAlertSeverity(null)).toBe('INFO');
    expect(toAlertSeverity(undefined)).toBe('INFO');
    expect(toAlertSeverity('fatal')).toBe('INFO');
    expect(severityColor('warning')).toBe(AlertSeverity.WARNING);
    expect(severityColor('unknown')).toBe(AlertSeverity.INFO);
  });
});

describe('event category resolution', () => {
  it.each([
    ['EV-SOM-02', 'Cierre prolongado de ojos', 'eyeClosure'],
    ['EV-SOM-01', 'Somnolencia al conducir', 'sleepiness'],
    ['EV-DIS-01', 'Uso del teléfono', 'distraction'],
    ['EV-CIN-01', 'Cinturón', 'other'],
    [null, null, 'other'],
  ])('classifies code %s and name %s', (code, name, expected) => {
    expect(eventCategoryOf(code, name)).toBe(expected);
  });

  const catalog = [
    { id: 'dis', code: 'EV-DIS-01', name: 'Teléfono' },
    { id: 'sleep', code: 'EV-SOM-01', name: 'Somnolencia' },
    { id: 'eye', code: 'EV-SOM-02', name: 'Cierre de ojos' },
    { id: 'blink', code: 'EV-SOM-03', name: 'Parpadeo anómalo' },
    { id: 'other', code: 'EV-SYS-01', name: 'Error de sistema' },
    { id: 'belt', code: 'EV-CIN-01', name: 'Cinturón' },
    { id: 'no-code', code: null, name: 'Sin catálogo' },
    { id: null, code: 'EV-DIS-02', name: 'Sin identificador' },
  ];

  it('filters catalog IDs by the selected category and keeps all as no filter', () => {
    expect(categoryTypeIds(catalog, 'all')).toBeNull();
    expect(categoryTypeIds(catalog, 'distraction')).toEqual(['dis']);
    expect(categoryTypeIds(catalog, 'sleepiness')).toEqual(['sleep']);
    expect(categoryTypeIds(catalog, 'eyeClosure')).toEqual(['eye', 'blink']);
    expect(categoryTypeIds(catalog, 'other')).toEqual(['other', 'belt', 'no-code']);
  });

  it('resolves a category by catalog ID and returns null when it is absent', () => {
    expect(categoryOfTypeId(catalog, null)).toBeNull();
    expect(categoryOfTypeId(catalog, 'missing')).toBeNull();
    expect(categoryOfTypeId(catalog, 'dis')).toBe('distraction');
    expect(categoryOfTypeId(catalog, 'sleep')).toBe('sleepiness');
    expect(categoryOfTypeId(catalog, 'eye')).toBe('eyeClosure');
    expect(categoryOfTypeId(catalog, 'other')).toBe('other');
  });

  it('chooses the icon associated with each category', () => {
    expect(categoryIcon('sleepiness')).toBe('moon-outline');
    expect(categoryIcon('eyeClosure')).toBe('eye-off-outline');
    expect(categoryIcon('distraction')).toBe('warning-outline');
    expect(categoryIcon('other')).toBe('ellipse-outline');
  });
});

describe('event time formatting', () => {
  it('uses an em dash for absent or invalid timestamps', () => {
    expect(formatEventTime(null)).toBe('—');
    expect(formatEventTime('')).toBe('—');
    expect(formatEventTime('not-a-date')).toBe('—');
  });

  it('formats a valid time using the current locale', () => {
    const timestamp = '2026-12-04T12:30:00.000Z';
    const expected = new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    expect(formatEventTime(timestamp)).toBe(expected);
  });

  it('returns an empty date key for absent or invalid timestamps', () => {
    expect(eventDateKey(null)).toBe('');
    expect(eventDateKey('invalid')).toBe('');
  });

  it('builds a local calendar key for valid timestamps', () => {
    const date = new Date('2026-12-04T12:30:00.000Z');
    const expected = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    expect(eventDateKey('2026-12-04T12:30:00.000Z')).toBe(expected);
  });
});
