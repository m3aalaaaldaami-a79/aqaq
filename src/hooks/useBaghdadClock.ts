import { useCallback, useEffect, useRef, useState } from 'react';
import type { BaghdadTimePayload } from '../types/attendance';
import {
  computeDeviceClockDriftSeconds,
  formatBaghdadDateTime,
  isDeviceClockTampered,
  type BaghdadDateTimeParts,
} from '../utils/baghdadTime';
import { fetchAuthoritativeTime, triggerServerTimeSync } from '../utils/api';

export interface BaghdadClockState {
  ready: boolean;
  syncing: boolean;
  parts: BaghdadDateTimeParts;
  source: string;
  externalSynced: boolean;
  deviceDriftSeconds: number;
  deviceTampered: boolean;
  syncError: string | null;
  resyncNow: () => Promise<void>;
  anchorFromServer: (payload: BaghdadTimePayload, rttMs?: number) => void;
}

export function useBaghdadClock(initialPayload: BaghdadTimePayload | null): BaghdadClockState {
  const anchorRef = useRef<{
    serverEpochMs: number;
    perfMs: number;
  } | null>(
    initialPayload
      ? { serverEpochMs: initialPayload.epochMs, perfMs: performance.now() }
      : null
  );

  const [ready, setReady] = useState<boolean>(Boolean(initialPayload));
  const [syncing, setSyncing] = useState<boolean>(false);
  const [source, setSource] = useState<string>(
    initialPayload?.source || 'جاري المزامنة مع توقيت بغداد العالمي...'
  );
  const [externalSynced, setExternalSynced] = useState<boolean>(
    Boolean(initialPayload?.externalSynced)
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [nowEpochMs, setNowEpochMs] = useState<number>(
    initialPayload?.epochMs ?? Date.now()
  );
  const [deviceDriftSeconds, setDeviceDriftSeconds] = useState<number>(0);

  const anchorFromServer = useCallback((payload: BaghdadTimePayload, rttMs = 0) => {
    const compensatedEpoch = Math.round(payload.epochMs + rttMs / 2);
    anchorRef.current = {
      serverEpochMs: compensatedEpoch,
      perfMs: performance.now(),
    };
    setNowEpochMs(compensatedEpoch);
    setSource(payload.source);
    setExternalSynced(payload.externalSynced);
    setDeviceDriftSeconds(computeDeviceClockDriftSeconds(compensatedEpoch, Date.now()));
    setReady(true);
    setSyncError(null);
  }, []);

  useEffect(() => {
    if (initialPayload && !anchorRef.current) {
      anchorFromServer(initialPayload, 0);
    }
  }, [initialPayload, anchorFromServer]);

  const pollServerTime = useCallback(async () => {
    try {
      const { payload, rttMs } = await fetchAuthoritativeTime();
      anchorFromServer(payload, rttMs);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'تعذر الاتصال بخادم توقيت بغداد.'
      );
    }
  }, [anchorFromServer]);

  const resyncNow = useCallback(async () => {
    setSyncing(true);
    try {
      const { payload, rttMs } = await triggerServerTimeSync();
      anchorFromServer(payload, rttMs);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'تعذر تحديث التوقيت العالمي حالياً.'
      );
    } finally {
      setSyncing(false);
    }
  }, [anchorFromServer]);

  // Tick strictly via monotonic performance.now() relative to server anchor (never Date.now())
  useEffect(() => {
    const tickInterval = window.setInterval(() => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const elapsed = performance.now() - anchor.perfMs;
      const authoritativeNow = Math.round(anchor.serverEpochMs + elapsed);
      setNowEpochMs(authoritativeNow);
      setDeviceDriftSeconds(computeDeviceClockDriftSeconds(authoritativeNow, Date.now()));
    }, 250);

    return () => window.clearInterval(tickInterval);
  }, []);

  // Re-sync with server every 60 seconds to prevent long-session drift
  useEffect(() => {
    const resyncInterval = window.setInterval(() => {
      void pollServerTime();
    }, 60_000);
    return () => window.clearInterval(resyncInterval);
  }, [pollServerTime]);

  const parts = formatBaghdadDateTime(nowEpochMs);

  return {
    ready,
    syncing,
    parts,
    source,
    externalSynced,
    deviceDriftSeconds,
    deviceTampered: isDeviceClockTampered(deviceDriftSeconds),
    syncError,
    resyncNow,
    anchorFromServer,
  };
}
