import type { AttendanceRecord } from '../types/attendance';
import { formatDurationArabic } from './baghdadTime';

export const DEFAULT_MANAGER_WHATSAPP = '+9647830697575';

/**
 * Strips all non-digit characters and normalizes Iraqi phone numbers for wa.me links.
 */
export function normalizeWhatsappNumber(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  if (digits.startsWith('07') && digits.length === 11) {
    return `964${digits.slice(1)}`;
  }
  return digits || '9647830697575';
}

/**
 * Formats a clean international display string for Iraqi phone numbers.
 */
export function formatPhoneDisplay(rawPhone: string): string {
  const digits = normalizeWhatsappNumber(rawPhone);
  if (digits.startsWith('964') && digits.length === 13) {
    return `+964 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`;
  }
  return `+${digits}`;
}

/**
 * Builds the official Arabic attendance report text sent to the manager's WhatsApp.
 */
export function buildWhatsappReportText(params: {
  record: AttendanceRecord;
  labName: string;
  absolutePhotoUrl?: string | null;
}): string {
  const { record, labName, absolutePhotoUrl } = params;
  const isCheckIn = record.type === 'check_in';
  const typeHeading = isCheckIn ? 'تسجيل حضور (دخول)' : 'تسجيل انصراف (خروج)';

  const lines: string[] = [
    `*${labName}*`,
    `تقرير الدوام الموثّق — *${typeHeading}*`,
    `────────────────────`,
    `الموظف: ${record.employeeName}`,
    `القسم / الصفة: ${record.employeeRole} (${record.employeeDepartment})`,
    `الرقم الوظيفي: ${record.employeeCode}`,
    `التاريخ (بغداد): ${record.baghdadArabicDate} (${record.baghdadDate})`,
    `الوقت العالمي لبغداد: ${record.baghdadTime12} (${record.baghdadTime24})`,
  ];

  if (isCheckIn && record.lateMinutes > 0) {
    lines.push(`حالة الدوام: تأخير ${formatDurationArabic(record.lateMinutes)}`);
  } else if (isCheckIn) {
    lines.push(`حالة الدوام: حضور منتظم في الوقت`);
  }

  if (!isCheckIn && record.workDurationMinutes != null) {
    lines.push(`مدة الدوام اليوم: ${formatDurationArabic(record.workDurationMinutes)}`);
  }
  if (!isCheckIn && record.earlyLeaveMinutes > 0) {
    lines.push(`ملاحظة: انصراف مبكر بـ ${formatDurationArabic(record.earlyLeaveMinutes)}`);
  }

  lines.push(`مصدر التوقيت: ${record.timeSource}`);
  lines.push(`رمز التحقق: ${record.verificationCode}`);

  if (absolutePhotoUrl) {
    lines.push(`────────────────────`);
    lines.push(`صورة السيلفي المختومة بالوقت والتاريخ:`);
    lines.push(absolutePhotoUrl);
  }

  return lines.join('\n');
}

/**
 * Constructs a safe https://wa.me/<digits>?text=<encoded> link.
 */
export function buildWhatsappDirectUrl(params: {
  managerPhone: string;
  record: AttendanceRecord;
  labName: string;
  absolutePhotoUrl?: string | null;
}): string {
  const phoneDigits = normalizeWhatsappNumber(params.managerPhone);
  const message = buildWhatsappReportText({
    record: params.record,
    labName: params.labName,
    absolutePhotoUrl: params.absolutePhotoUrl,
  });
  return `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message)}`;
}
