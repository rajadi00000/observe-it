import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PerformanceMonitor } from '../PerformanceMonitor';
import type { TelemetryEvent } from '../types';
import { MockPerformanceObserver } from '../../__tests__/setup';

function makeResourceEntry(
  overrides: Partial<PerformanceResourceTiming>,
): PerformanceResourceTiming {
  return {
    name: 'https://api.example.com/data',
    entryType: 'resource',
    initiatorType: 'fetch',
    startTime: 0,
    duration: 600,
    requestStart: 10,
    responseStart: 200,
    responseEnd: 610,
    fetchStart: 0,
    domainLookupStart: 0,
    domainLookupEnd: 0,
    connectStart: 0,
    connectEnd: 0,
    secureConnectionStart: 0,
    redirectStart: 0,
    redirectEnd: 0,
    transferSize: 1000,
    encodedBodySize: 900,
    decodedBodySize: 900,
    workerStart: 0,
    nextHopProtocol: 'h2',
    toJSON: () => ({}),
    ...overrides,
  } as PerformanceResourceTiming;
}

describe('PerformanceMonitor', () => {
  let onEvent: ReturnType<typeof vi.fn<(event: TelemetryEvent) => void>>;
  let monitor: PerformanceMonitor;

  beforeEach(() => {
    onEvent = vi.fn<(event: TelemetryEvent) => void>();
    monitor = new PerformanceMonitor('session-perf', 500 /* threshold ms */, onEvent);
  });

  afterEach(() => {
    monitor.destroy();
  });

  function fireEntries(entries: PerformanceResourceTiming[]) {
    const instances = MockPerformanceObserver.instances;
    const obs = instances[instances.length - 1];
    if (!obs) throw new Error('No PerformanceObserver instance found');
    const list = {
      getEntries: () => entries as PerformanceEntryList,
      getEntriesByName: () => [],
      getEntriesByType: () => [],
    } as unknown as PerformanceObserverEntryList;
    obs.callback(list, obs as unknown as PerformanceObserver);
  }

  it('emits a performance event when duration exceeds the threshold', () => {
    fireEntries([makeResourceEntry({ duration: 600 })]);
    expect(onEvent).toHaveBeenCalledOnce();
    const evt = onEvent.mock.calls[0][0];
    expect(evt.type).toBe('performance');
    // Narrow to access the typed payload.
    if (evt.type !== 'performance') throw new Error('wrong type');
    expect(evt.payload.duration).toBe(600);
  });

  it('does NOT emit when duration is within threshold', () => {
    fireEntries([makeResourceEntry({ duration: 400 })]);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('does NOT emit for non-fetch/XHR resource types (e.g. script)', () => {
    fireEntries([makeResourceEntry({ initiatorType: 'script', duration: 800 })]);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('emits for xmlhttprequest initiator type as well', () => {
    fireEntries([makeResourceEntry({ initiatorType: 'xmlhttprequest', duration: 700 })]);
    expect(onEvent).toHaveBeenCalledOnce();
  });

  it('calculates TTFB from responseStart − requestStart', () => {
    fireEntries([
      makeResourceEntry({ requestStart: 10, responseStart: 200, duration: 600 }),
    ]);
    const evt = onEvent.mock.calls[0][0];
    if (evt.type !== 'performance') throw new Error('wrong type');
    expect(evt.payload.ttfb).toBe(190); // 200 - 10
  });

  it('returns null TTFB when responseStart is 0 (cross-origin without CORS header)', () => {
    fireEntries([makeResourceEntry({ responseStart: 0, duration: 600 })]);
    const evt = onEvent.mock.calls[0][0];
    if (evt.type !== 'performance') throw new Error('wrong type');
    expect(evt.payload.ttfb).toBeNull();
  });

  it('disconnects the observer on destroy()', () => {
    const instances = MockPerformanceObserver.instances;
    const obs = instances[instances.length - 1]!;
    const disconnectSpy = vi.spyOn(obs, 'disconnect');
    monitor.destroy();
    expect(disconnectSpy).toHaveBeenCalledOnce();
  });
});
