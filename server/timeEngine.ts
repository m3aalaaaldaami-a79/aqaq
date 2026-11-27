import type { BaghdadTimePayload } from '../src/types/attendance';
import { formatBaghdadDateTime } from '../src/utils/baghdadTime';

interface AnchorState {
  epochMs: number;
  hrtimeNs: bigint;
  source: string;
  externalSynced: boolean;
  lastExternalSyncMs: number | null;
}

let anchor: AnchorState = {
  epochMs: Date.now(),
  hrtimeNs: process.hrtime.bigint(),
  source: 'خادم المختبر الموثوق (توقيت بغداد UTC+3)',
  externalSynced: false,
  lastExternalSyncMs: null,
};

let syncInFlight: Promise<BaghdadTimePayload> | null = null;
const SYNC_INTERVAL_MS = 5 * 60 * 1000;

async function fetchHttpDateHeader(url: string, label: string): Promise<{ epochMs: number; label: string } | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const startNs = process.hrtime.bigint();
    const res = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    });
    const rttMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const dateHeader = res.headers.get('date');
    if (!dateHeader) return null;
    const parsed = Date.parse(dateHeader);
    if (!Number.isFinite(parsed)) return null;
    // Compensate for half round-trip + ~500ms average sub-second HTTP Date truncation
    return {
      epochMs: Math.round(parsed + rttMs / 2 + 500),
      label,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchTimeApiBaghdad(): Promise<{ epochMs: number; label: string } | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);
  try {
    const startNs = process.hrtime.bigint();
    const res = await fetch(
      'https://timeapi.io/api/time/current/zone?timeZone=Asia/Baghdad',
      {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      }
    );
    const rttMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    if (!res.ok) return null;
    const data = (await res.json()) as { dateTime?: string };
    if (!data?.dateTime) return null;
    // timeapi.io returns local Baghdad wall clock without offset; append +03:00 explicitly
    const isoWithOffset = data.dateTime.endsWith('Z') || data.dateTime.includes('+')
      ? data.dateTime
      : `${data.dateTime}+03:00`;
    const parsed = Date.parse(isoWithOffset);
    if (!Number.isFinite(parsed)) return null;
    return {
      epochMs: Math.round(parsed + rttMs / 2),
      label: 'الساعة العالمية لمدينة بغداد (TimeAPI · UTC+3)',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Queries multiple authoritative external UTC / Baghdad time endpoints in parallel
 * and anchors the consensus timestamp against Node's monotonic hrtime clock.
 */
export async function syncAuthoritativeBaghdadTime(): Promise<BaghdadTimePayload> {
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    try {
      const results = await Promise.all([
        fetchTimeApiBaghdad(),
        fetchHttpDateHeader('https://www.google.com/generate_204', 'الساعة العالمية (Google UTC · بغداد)'),
        fetchHttpDateHeader('https://cloudflare.com/cdn-cgi/trace', 'الساعة العالمية (Cloudflare UTC · بغداد)'),
      ]);

      const valid = results.filter((r): r is { epochMs: number; label: string } => r !== null);

      if (valid.length > 0) {
        // Use median if multiple sources responded to resist single-source anomalies
        const sorted = [...valid].sort((a, b) => a.epochMs - b.epochMs);
        const chosen = sorted[Math.floor(sorted.length / 2)];
        const nowHr = process.hrtime.bigint();
        anchor = {
          epochMs: chosen.epochMs,
          hrtimeNs: nowHr,
          source: chosen.label,
          externalSynced: true,
          lastExternalSyncMs: chosen.epochMs,
        };
      }
    } finally {
      syncInFlight = null;
    }

    return getAuthoritativeBaghdadNow();
  })();

  return syncInFlight;
}

/**
 * Returns the exact current Baghdad timestamp using monotonic hrtime elapsed
 * since the last authoritative sync (immune to system/device clock tampering).
 */
export function getAuthoritativeBaghdadNow(): BaghdadTimePayload {
  const elapsedMs = Number(process.hrtime.bigint() - anchor.hrtimeNs) / 1e6;
  const authoritativeEpochMs = Math.round(anchor.epochMs + elapsedMs);
  const parts = formatBaghdadDateTime(authoritativeEpochMs);

  return {
    epochMs: parts.epochMs,
    baghdadIso: parts.baghdadIso,
    baghdadDate: parts.baghdadDate,
    baghdadTime24: parts.baghdadTime24,
    baghdadTime12: parts.baghdadTime12,
    baghdadArabicDate: parts.baghdadArabicDate,
    weekdayArabic: parts.weekdayArabic,
    source: anchor.source,
    externalSynced: anchor.externalSynced,
    lastExternalSyncMs: anchor.lastExternalSyncMs,
    timezone: 'Asia/Baghdad',
    utcOffsetMinutes: 180,
  };
}

export function startPeriodicTimeSync(): void {
  void syncAuthoritativeBaghdadTime();
  const timer = setInterval(() => {
    void syncAuthoritativeBaghdadTime();
  }, SYNC_INTERVAL_MS);
  timer.unref();
}
