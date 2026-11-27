import type {
  AttendanceRecord,
  AttendanceType,
  Employee,
  EmployeeLiveStatus,
} from '../types/attendance';
import { formatBaghdadDateTime, parseTimeToMinutes } from './baghdadTime';

export const MAX_OPEN_SHIFT_HOURS = 18;
export const DEFAULT_GRACE_MINUTES = 10;
export const DEFAULT_COOLDOWN_SECONDS = 60;

export interface AttendanceValidationResult {
  valid: boolean;
  errorCode?:
    | 'EMPLOYEE_INACTIVE'
    | 'ALREADY_CHECKED_IN'
    | 'NOT_CHECKED_IN'
    | 'COOLDOWN_ACTIVE';
  errorMessage?: string;
  activeCheckIn?: AttendanceRecord | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  workDurationMinutes: number | null;
}

/**
 * Finds the latest record for a given employee sorted descending by epochMs.
 */
export function getEmployeeRecordsDescending(
  employeeId: string,
  records: AttendanceRecord[]
): AttendanceRecord[] {
  return records
    .filter((r) => r.employeeId === employeeId)
    .sort((a, b) => b.epochMs - a.epochMs);
}

/**
 * Determines whether an employee currently has an open check-in session
 * (latest record is a check_in within MAX_OPEN_SHIFT_HOURS of nowEpochMs).
 */
export function findActiveOpenCheckIn(
  employeeId: string,
  records: AttendanceRecord[],
  nowEpochMs: number
): AttendanceRecord | null {
  const sorted = getEmployeeRecordsDescending(employeeId, records);
  const latest = sorted[0];
  if (!latest || latest.type !== 'check_in') {
    return null;
  }
  const elapsedMs = nowEpochMs - latest.epochMs;
  if (elapsedMs < 0 || elapsedMs > MAX_OPEN_SHIFT_HOURS * 60 * 60 * 1000) {
    return null;
  }
  return latest;
}

/**
 * Computes current live shift status and the strictly valid next attendance action
 * for an employee, preventing double check-ins or orphan check-outs.
 */
export function computeEmployeeLiveStatus(
  employee: Employee,
  records: AttendanceRecord[],
  nowEpochMs: number,
  cooldownSeconds: number = DEFAULT_COOLDOWN_SECONDS
): EmployeeLiveStatus {
  const sorted = getEmployeeRecordsDescending(employee.id, records);
  const lastRecord = sorted[0] ?? null;
  const activeCheckIn = findActiveOpenCheckIn(employee.id, records, nowEpochMs);
  const todayBaghdad = formatBaghdadDateTime(nowEpochMs).baghdadDate;

  let cooldownRemainingSeconds = 0;
  if (lastRecord) {
    const elapsedSec = Math.floor((nowEpochMs - lastRecord.epochMs) / 1000);
    if (elapsedSec >= 0 && elapsedSec < cooldownSeconds) {
      cooldownRemainingSeconds = cooldownSeconds - elapsedSec;
    }
  }

  if (activeCheckIn) {
    return {
      employee,
      status: 'checked_in',
      allowedNextAction: 'check_out',
      lastRecord,
      activeCheckIn,
      cooldownRemainingSeconds,
    };
  }

  const checkedOutToday =
    lastRecord?.type === 'check_out' && lastRecord.baghdadDate === todayBaghdad;

  return {
    employee,
    status: checkedOutToday ? 'checked_out' : 'not_checked_in',
    allowedNextAction: 'check_in',
    lastRecord,
    activeCheckIn: null,
    cooldownRemainingSeconds,
  };
}

/**
 * Error-proof validation & shift metrics calculator executed on the server (and mirrored in UI).
 */
export function validateAndComputeAttendance(params: {
  employee: Employee;
  requestedType: AttendanceType;
  records: AttendanceRecord[];
  authoritativeEpochMs: number;
  graceMinutes?: number;
  cooldownSeconds?: number;
}): AttendanceValidationResult {
  const {
    employee,
    requestedType,
    records,
    authoritativeEpochMs,
    graceMinutes = DEFAULT_GRACE_MINUTES,
    cooldownSeconds = DEFAULT_COOLDOWN_SECONDS,
  } = params;

  if (!employee.active) {
    return {
      valid: false,
      errorCode: 'EMPLOYEE_INACTIVE',
      errorMessage: 'حساب هذا الموظف غير مفعّل حالياً في نظام المختبر.',
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      workDurationMinutes: null,
    };
  }

  const liveStatus = computeEmployeeLiveStatus(
    employee,
    records,
    authoritativeEpochMs,
    cooldownSeconds
  );

  if (liveStatus.cooldownRemainingSeconds > 0) {
    return {
      valid: false,
      errorCode: 'COOLDOWN_ACTIVE',
      errorMessage: `تم تسجيل حركة للتو. يرجى الانتظار ${liveStatus.cooldownRemainingSeconds} ثانية لتجنب التكرار بالخطأ.`,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      workDurationMinutes: null,
    };
  }

  if (requestedType === 'check_in' && liveStatus.activeCheckIn) {
    return {
      valid: false,
      errorCode: 'ALREADY_CHECKED_IN',
      errorMessage: `الموظف مسجل حضوره مسبقاً الساعة ${liveStatus.activeCheckIn.baghdadTime12}. يجب تسجيل الانصراف أولاً.`,
      activeCheckIn: liveStatus.activeCheckIn,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      workDurationMinutes: null,
    };
  }

  if (requestedType === 'check_out' && !liveStatus.activeCheckIn) {
    return {
      valid: false,
      errorCode: 'NOT_CHECKED_IN',
      errorMessage: 'لا يمكن تسجيل الانصراف قبل تسجيل الحضور أولاً.',
      activeCheckIn: null,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      workDurationMinutes: null,
    };
  }

  const baghdadNow = formatBaghdadDateTime(authoritativeEpochMs);
  const nowMinutesOfDay = baghdadNow.hours24 * 60 + baghdadNow.minutes;
  const shiftStartMinutes = parseTimeToMinutes(employee.shiftStart);
  const shiftEndMinutes = parseTimeToMinutes(employee.shiftEnd);

  let lateMinutes = 0;
  let earlyLeaveMinutes = 0;
  let workDurationMinutes: number | null = null;

  if (requestedType === 'check_in') {
    const diff = nowMinutesOfDay - shiftStartMinutes;
    if (diff > graceMinutes) {
      lateMinutes = diff;
    }
  } else if (requestedType === 'check_out' && liveStatus.activeCheckIn) {
    workDurationMinutes = Math.max(
      1,
      Math.round((authoritativeEpochMs - liveStatus.activeCheckIn.epochMs) / 60000)
    );
    // Calculate early leave only if shift is same-day (shiftEnd > shiftStart) and checked out before shiftEnd
    if (shiftEndMinutes > shiftStartMinutes) {
      const earlyDiff = shiftEndMinutes - nowMinutesOfDay;
      if (earlyDiff > graceMinutes) {
        earlyLeaveMinutes = earlyDiff;
      }
    }
  }

  return {
    valid: true,
    activeCheckIn: liveStatus.activeCheckIn,
    lateMinutes,
    earlyLeaveMinutes,
    workDurationMinutes,
  };
}
