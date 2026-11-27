export type AttendanceType = 'check_in' | 'check_out';

export type ShiftType = 'morning' | 'evening' | 'full';

export interface Employee {
  id: string;
  code: string;
  fullName: string;
  role: string;
  department: string;
  shiftStart: string; // HH:mm in Baghdad time, e.g. "08:00"
  shiftEnd: string; // HH:mm in Baghdad time, e.g. "15:00"
  active: boolean;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeRole: string;
  employeeDepartment: string;
  type: AttendanceType;
  epochMs: number;
  baghdadDate: string; // YYYY-MM-DD
  baghdadTime24: string; // HH:mm:ss
  baghdadTime12: string; // e.g. 08:14:22 ص
  baghdadArabicDate: string; // e.g. الجمعة، 27 تشرين الثاني 2026
  timeSource: string;
  verificationCode: string;
  photoUrl: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  workDurationMinutes: number | null;
  deviceDriftSeconds: number;
  notes?: string;
}

export interface BaghdadTimePayload {
  epochMs: number;
  baghdadIso: string;
  baghdadDate: string;
  baghdadTime24: string;
  baghdadTime12: string;
  baghdadArabicDate: string;
  weekdayArabic: string;
  source: string;
  externalSynced: boolean;
  lastExternalSyncMs: number | null;
  timezone: 'Asia/Baghdad';
  utcOffsetMinutes: 180;
}

export interface LabSettings {
  labName: string;
  managerWhatsapp: string;
  graceMinutes: number;
  minActionCooldownSeconds: number;
}

export interface EmployeeLiveStatus {
  employee: Employee;
  status: 'checked_in' | 'checked_out' | 'not_checked_in';
  allowedNextAction: AttendanceType;
  lastRecord: AttendanceRecord | null;
  activeCheckIn: AttendanceRecord | null;
  cooldownRemainingSeconds: number;
}
