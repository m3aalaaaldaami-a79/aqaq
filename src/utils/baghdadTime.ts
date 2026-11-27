/**
 * Authoritative Baghdad Universal Time (Asia/Baghdad, UTC+3 fixed year-round).
 * Pure mathematical UTC+3 conversion — never depends on host OS or browser local timezone.
 */

export const BAGHDAD_UTC_OFFSET_MINUTES = 180; // UTC+3 (Iraq does not observe DST)
export const BAGHDAD_UTC_OFFSET_MS = BAGHDAD_UTC_OFFSET_MINUTES * 60 * 1000;
export const DEVICE_DRIFT_WARNING_THRESHOLD_SECONDS = 60;

const ARABIC_WEEKDAYS = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const;

const ARABIC_MONTHS_IRAQ = [
  'كانون الثاني',
  'شباط',
  'آذار',
  'نيسان',
  'أيار',
  'حزيران',
  'تموز',
  'آب',
  'أيلول',
  'تشرين الأول',
  'تشرين الثاني',
  'كانون الأول',
] as const;

export interface BaghdadDateTimeParts {
  epochMs: number;
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hours24: number; // 0-23
  minutes: number; // 0-59
  seconds: number; // 0-59
  weekdayIndex: number; // 0 (Sunday) - 6 (Saturday)
  weekdayArabic: string;
  baghdadDate: string; // YYYY-MM-DD
  baghdadTime24: string; // HH:mm:ss
  baghdadTime12: string; // hh:mm:ss ص/م
  baghdadShortTime12: string; // hh:mm ص/م
  baghdadArabicDate: string; // e.g. الجمعة، 27 تشرين الثاني 2026
  baghdadIso: string; // YYYY-MM-DDTHH:mm:ss+03:00
}

function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}

/**
 * Converts any UTC epoch timestamp (ms) into exact Asia/Baghdad (UTC+3) calendar parts.
 * Uses pure UTC date arithmetic after shifting by +3 hours so local machine TZ has zero effect.
 */
export function formatBaghdadDateTime(epochMs: number): BaghdadDateTimeParts {
  const safeEpoch = Number.isFinite(epochMs) ? Math.floor(epochMs) : 0;
  const shifted = new Date(safeEpoch + BAGHDAD_UTC_OFFSET_MS);

  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hours24 = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const seconds = shifted.getUTCSeconds();
  const weekdayIndex = shifted.getUTCDay();

  const weekdayArabic = ARABIC_WEEKDAYS[weekdayIndex];
  const monthArabic = ARABIC_MONTHS_IRAQ[month - 1];

  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;

  const baghdadDate = `${year}-${pad2(month)}-${pad2(day)}`;
  const baghdadTime24 = `${pad2(hours24)}:${pad2(minutes)}:${pad2(seconds)}`;
  const baghdadTime12 = `${pad2(hours12)}:${pad2(minutes)}:${pad2(seconds)} ${period}`;
  const baghdadShortTime12 = `${pad2(hours12)}:${pad2(minutes)} ${period}`;
  const baghdadArabicDate = `${weekdayArabic}، ${day} ${monthArabic} ${year}`;
  const baghdadIso = `${baghdadDate}T${baghdadTime24}+03:00`;

  return {
    epochMs: safeEpoch,
    year,
    month,
    day,
    hours24,
    minutes,
    seconds,
    weekdayIndex,
    weekdayArabic,
    baghdadDate,
    baghdadTime24,
    baghdadTime12,
    baghdadShortTime12,
    baghdadArabicDate,
    baghdadIso,
  };
}

/**
 * Computes signed drift in whole seconds between the device's local clock and
 * the authoritative Baghdad server timestamp.
 * Positive = device is ahead; Negative = device is behind.
 */
export function computeDeviceClockDriftSeconds(
  authoritativeEpochMs: number,
  deviceEpochMs: number
): number {
  return Math.round((deviceEpochMs - authoritativeEpochMs) / 1000);
}

export function isDeviceClockTampered(driftSeconds: number): boolean {
  return Math.abs(driftSeconds) >= DEVICE_DRIFT_WARNING_THRESHOLD_SECONDS;
}

/**
 * Parses "HH:mm" into total minutes from midnight (0 - 1439).
 */
export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 8 * 60;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

/**
 * Formats a duration in minutes into clear Iraqi Arabic prose (e.g. "7 ساعات و 15 دقيقة").
 */
export function formatDurationArabic(totalMinutes: number | null | undefined): string {
  if (totalMinutes == null || !Number.isFinite(totalMinutes) || totalMinutes < 0) {
    return '—';
  }
  const rounded = Math.round(totalMinutes);
  const hours = Math.floor(rounded / 60);
  const mins = rounded % 60;

  if (hours === 0 && mins === 0) return 'أقل من دقيقة';
  if (hours === 0) return `${mins} دقيقة`;
  if (mins === 0) return hours === 1 ? 'ساعة واحدة' : hours === 2 ? 'ساعتان' : `${hours} ساعات`;

  const hLabel = hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتان' : `${hours} ساعات`;
  return `${hLabel} و ${mins} دقيقة`;
}

/**
 * Formats signed clock drift into readable Arabic.
 */
export function formatDriftArabic(driftSeconds: number): string {
  const abs = Math.abs(driftSeconds);
  const direction = driftSeconds > 0 ? 'متقدمة' : 'متأخرة';
  if (abs < 60) {
    return `${direction} بمقدار ${abs} ثانية`;
  }
  const mins = Math.floor(abs / 60);
  if (mins < 60) {
    return `${direction} بمقدار ${mins} دقيقة`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0
    ? `${direction} بمقدار ${hrs} ساعة و ${remMins} دقيقة`
    : `${direction} بمقدار ${hrs} ساعة`;
}
