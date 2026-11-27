import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBaghdadDateTime,
  computeDeviceClockDriftSeconds,
  isDeviceClockTampered,
  formatDurationArabic,
} from './baghdadTime';
import {
  validateAndComputeAttendance,
  computeEmployeeLiveStatus,
} from './attendanceRules';
import {
  normalizeWhatsappNumber,
  buildWhatsappDirectUrl,
  buildWhatsappReportText,
} from './whatsapp';
import type { AttendanceRecord, Employee } from '../types/attendance';

const sampleEmployee: Employee = {
  id: 'emp-1',
  code: 'LAB-101',
  fullName: 'د. علي حسن الجبوري',
  role: 'محلل مختبري أول',
  department: 'الكيمياء السريرية',
  shiftStart: '08:00',
  shiftEnd: '15:00',
  active: true,
  createdAt: '2026-01-01T05:00:00Z',
};

test('formatBaghdadDateTime converts UTC epoch strictly to Asia/Baghdad (UTC+3)', () => {
  // 2026-11-27 05:15:30 UTC -> 2026-11-27 08:15:30 Baghdad (Friday)
  const utcMs = Date.UTC(2026, 10, 27, 5, 15, 30);
  const parts = formatBaghdadDateTime(utcMs);

  assert.equal(parts.baghdadDate, '2026-11-27');
  assert.equal(parts.baghdadTime24, '08:15:30');
  assert.equal(parts.baghdadTime12, '08:15:30 ص');
  assert.equal(parts.weekdayArabic, 'الجمعة');
  assert.equal(parts.baghdadIso, '2026-11-27T08:15:30+03:00');
});

test('formatBaghdadDateTime handles midnight UTC->Baghdad date rollover accurately', () => {
  // 2026-11-27 22:30:00 UTC -> 2026-11-28 01:30:00 Baghdad (Saturday)
  const utcMs = Date.UTC(2026, 10, 27, 22, 30, 0);
  const parts = formatBaghdadDateTime(utcMs);

  assert.equal(parts.baghdadDate, '2026-11-28');
  assert.equal(parts.baghdadTime24, '01:30:00');
  assert.equal(parts.baghdadTime12, '01:30:00 ص');
  assert.equal(parts.weekdayArabic, 'السبت');
});

test('device clock drift detection flags tampering >= 60s regardless of direction', () => {
  const serverMs = Date.UTC(2026, 10, 27, 6, 0, 0);
  const minorDrift = computeDeviceClockDriftSeconds(serverMs, serverMs + 25_000);
  assert.equal(minorDrift, 25);
  assert.equal(isDeviceClockTampered(minorDrift), false);

  const tamperedAhead = computeDeviceClockDriftSeconds(serverMs, serverMs + 180_000);
  assert.equal(tamperedAhead, 180);
  assert.equal(isDeviceClockTampered(tamperedAhead), true);

  const tamperedBehind = computeDeviceClockDriftSeconds(serverMs, serverMs - 3600_000);
  assert.equal(tamperedBehind, -3600);
  assert.equal(isDeviceClockTampered(tamperedBehind), true);
});

test('attendance state machine prevents check-out without prior check-in', () => {
  const nowMs = Date.UTC(2026, 10, 27, 5, 0, 0); // 08:00 Baghdad
  const res = validateAndComputeAttendance({
    employee: sampleEmployee,
    requestedType: 'check_out',
    records: [],
    authoritativeEpochMs: nowMs,
  });

  assert.equal(res.valid, false);
  assert.equal(res.errorCode, 'NOT_CHECKED_IN');
});

test('attendance state machine calculates late minutes, blocks double check-in, enforces cooldown, and computes work duration', () => {
  const checkInMs = Date.UTC(2026, 10, 27, 5, 25, 0); // 08:25 Baghdad (25 min late, > 10m grace)
  const checkInRes = validateAndComputeAttendance({
    employee: sampleEmployee,
    requestedType: 'check_in',
    records: [],
    authoritativeEpochMs: checkInMs,
  });

  assert.equal(checkInRes.valid, true);
  assert.equal(checkInRes.lateMinutes, 25);

  const existingCheckIn: AttendanceRecord = {
    id: 'rec-1',
    employeeId: sampleEmployee.id,
    employeeCode: sampleEmployee.code,
    employeeName: sampleEmployee.fullName,
    employeeRole: sampleEmployee.role,
    employeeDepartment: sampleEmployee.department,
    type: 'check_in',
    epochMs: checkInMs,
    baghdadDate: '2026-11-27',
    baghdadTime24: '08:25:00',
    baghdadTime12: '08:25:00 ص',
    baghdadArabicDate: 'الجمعة، 27 تشرين الثاني 2026',
    timeSource: 'توقيت بغداد العالمي',
    verificationCode: 'USRA-TEST1',
    photoUrl: null,
    lateMinutes: 25,
    earlyLeaveMinutes: 0,
    workDurationMinutes: null,
    deviceDriftSeconds: 0,
  };

  // Immediate tap 20s later should hit cooldown
  const rapidTap = validateAndComputeAttendance({
    employee: sampleEmployee,
    requestedType: 'check_out',
    records: [existingCheckIn],
    authoritativeEpochMs: checkInMs + 20_000,
  });
  assert.equal(rapidTap.valid, false);
  assert.equal(rapidTap.errorCode, 'COOLDOWN_ACTIVE');

  // Double check-in 5 minutes later should be rejected
  const doubleCheckIn = validateAndComputeAttendance({
    employee: sampleEmployee,
    requestedType: 'check_in',
    records: [existingCheckIn],
    authoritativeEpochMs: checkInMs + 5 * 60_000,
  });
  assert.equal(doubleCheckIn.valid, false);
  assert.equal(doubleCheckIn.errorCode, 'ALREADY_CHECKED_IN');

  // Live status should only allow check_out
  const live = computeEmployeeLiveStatus(
    sampleEmployee,
    [existingCheckIn],
    checkInMs + 5 * 60_000
  );
  assert.equal(live.status, 'checked_in');
  assert.equal(live.allowedNextAction, 'check_out');

  // Valid check-out at 15:05 Baghdad (6h 40m = 400 min)
  const checkOutMs = Date.UTC(2026, 10, 27, 12, 5, 0);
  const checkOutRes = validateAndComputeAttendance({
    employee: sampleEmployee,
    requestedType: 'check_out',
    records: [existingCheckIn],
    authoritativeEpochMs: checkOutMs,
  });
  assert.equal(checkOutRes.valid, true);
  assert.equal(checkOutRes.workDurationMinutes, 400);
  assert.equal(checkOutRes.earlyLeaveMinutes, 0);
  assert.equal(formatDurationArabic(400), '6 ساعات و 40 دقيقة');
});

test('WhatsApp normalization and dispatch URL correctly target +9647830697575', () => {
  assert.equal(normalizeWhatsappNumber('+9647830697575'), '9647830697575');
  assert.equal(normalizeWhatsappNumber('07830697575'), '9647830697575');

  const record: AttendanceRecord = {
    id: 'rec-2',
    employeeId: 'emp-1',
    employeeCode: 'LAB-101',
    employeeName: 'د. علي حسن الجبوري',
    employeeRole: 'محلل مختبري أول',
    employeeDepartment: 'الكيمياء السريرية',
    type: 'check_in',
    epochMs: Date.UTC(2026, 10, 27, 5, 0, 0),
    baghdadDate: '2026-11-27',
    baghdadTime24: '08:00:00',
    baghdadTime12: '08:00:00 ص',
    baghdadArabicDate: 'الجمعة، 27 تشرين الثاني 2026',
    timeSource: 'التوقيت العالمي لمدينة بغداد (UTC+3)',
    verificationCode: 'USRA-9A2B1C',
    photoUrl: '/api/photos/rec-2.jpg',
    lateMinutes: 0,
    earlyLeaveMinutes: 0,
    workDurationMinutes: null,
    deviceDriftSeconds: 0,
  };

  const text = buildWhatsappReportText({
    record,
    labName: 'مختبر الأسرة للتحليلات المرضية',
    absolutePhotoUrl: 'https://example.com/api/photos/rec-2.jpg',
  });
  assert.match(text, /مختبر الأسرة للتحليلات المرضية/);
  assert.match(text, /USRA-9A2B1C/);
  assert.match(text, /08:00:00 ص/);
  assert.match(text, /https:\/\/example\.com\/api\/photos\/rec-2\.jpg/);

  const url = buildWhatsappDirectUrl({
    managerPhone: '+9647830697575',
    record,
    labName: 'مختبر الأسرة للتحليلات المرضية',
    absolutePhotoUrl: 'https://example.com/api/photos/rec-2.jpg',
  });
  assert.ok(url.startsWith('https://wa.me/9647830697575?text='));
});
