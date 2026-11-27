import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AttendanceRecord,
  AttendanceType,
  Employee,
  LabSettings,
} from '../src/types/attendance';
import { formatBaghdadDateTime, BAGHDAD_UTC_OFFSET_MS } from '../src/utils/baghdadTime';
import { DEFAULT_MANAGER_WHATSAPP, normalizeWhatsappNumber } from '../src/utils/whatsapp';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PHOTOS_DIR = path.resolve(DATA_DIR, 'photos');
const DB_FILE = path.resolve(DATA_DIR, 'lab-attendance.json');

interface PersistedDatabase {
  signingSecret: string;
  managerPasswordHash: string | null;
  settings: LabSettings;
  employees: Employee[];
  records: AttendanceRecord[];
}

interface AdminSession {
  token: string;
  expiresAtMs: number;
}

const adminSessions = new Map<string, AdminSession>();
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(PHOTOS_DIR)) {
    fs.mkdirSync(PHOTOS_DIR, { recursive: true });
  }
}

function buildSeedEmployees(): Employee[] {
  const createdAt = '2026-01-10T05:00:00Z';
  return [
    {
      id: 'emp-101',
      code: 'LAB-101',
      fullName: 'د. علي حسن الجبوري',
      role: 'محلل مختبري أول',
      department: 'الكيمياء السريرية',
      shiftStart: '08:00',
      shiftEnd: '15:00',
      active: true,
      createdAt,
    },
    {
      id: 'emp-102',
      code: 'LAB-102',
      fullName: 'زهراء كريم العزاوي',
      role: 'تقنية تحليلات مرضية',
      department: 'أمراض الدم (Hematology)',
      shiftStart: '08:00',
      shiftEnd: '15:00',
      active: true,
      createdAt,
    },
    {
      id: 'emp-103',
      code: 'LAB-103',
      fullName: 'مصطفى سعد الدليمي',
      role: 'أخصائي أحياء مجهرية',
      department: 'الأحياء المجهرية والزرع',
      shiftStart: '08:30',
      shiftEnd: '15:30',
      active: true,
      createdAt,
    },
    {
      id: 'emp-104',
      code: 'LAB-104',
      fullName: 'نور الهدى جاسم الخفاجي',
      role: 'مسؤولة سحب الدم والاستقبال',
      department: 'سحب العينات والاستقبال',
      shiftStart: '08:00',
      shiftEnd: '15:00',
      active: true,
      createdAt,
    },
    {
      id: 'emp-105',
      code: 'LAB-105',
      fullName: 'حيدر عادل الموسوي',
      role: 'محلل هرمونات ومناعة',
      department: 'المناعة والهرمونات',
      shiftStart: '14:00',
      shiftEnd: '21:00',
      active: true,
      createdAt,
    },
    {
      id: 'emp-106',
      code: 'LAB-106',
      fullName: 'مريم طارق الربيعي',
      role: 'مسؤولة ضبط الجودة',
      department: 'ضبط الجودة والتقارير',
      shiftStart: '14:00',
      shiftEnd: '21:00',
      active: true,
      createdAt,
    },
  ];
}

function buildSeedRecords(
  employees: Employee[],
  nowEpochMs: number,
  signingSecret: string
): AttendanceRecord[] {
  const todayParts = formatBaghdadDateTime(nowEpochMs);
  // Create two realistic morning check-ins earlier today in Baghdad time (guaranteed in the past)
  const makeTodayBaghdadMs = (hour24: number, minute: number, second: number): number => {
    const utcMidnightForBaghdadDate = Date.UTC(
      todayParts.year,
      todayParts.month - 1,
      todayParts.day,
      hour24,
      minute,
      second
    );
    return utcMidnightForBaghdadDate - BAGHDAD_UTC_OFFSET_MS;
  };

  const candidate1 = makeTodayBaghdadMs(7, 54, 18);
  const candidate2 = makeTodayBaghdadMs(8, 12, 43);

  const records: AttendanceRecord[] = [];

  if (candidate1 < nowEpochMs - 120_000) {
    const emp = employees[0];
    const parts = formatBaghdadDateTime(candidate1);
    records.push({
      id: 'rec-seed-101',
      employeeId: emp.id,
      employeeCode: emp.code,
      employeeName: emp.fullName,
      employeeRole: emp.role,
      employeeDepartment: emp.department,
      type: 'check_in',
      epochMs: candidate1,
      baghdadDate: parts.baghdadDate,
      baghdadTime24: parts.baghdadTime24,
      baghdadTime12: parts.baghdadTime12,
      baghdadArabicDate: parts.baghdadArabicDate,
      timeSource: 'الساعة العالمية لمدينة بغداد (UTC+3)',
      verificationCode: generateVerificationCode(signingSecret, emp.id, 'check_in', candidate1),
      photoUrl: null,
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      workDurationMinutes: null,
      deviceDriftSeconds: 0,
    });
  }

  if (candidate2 < nowEpochMs - 120_000) {
    const emp = employees[1];
    const parts = formatBaghdadDateTime(candidate2);
    records.push({
      id: 'rec-seed-102',
      employeeId: emp.id,
      employeeCode: emp.code,
      employeeName: emp.fullName,
      employeeRole: emp.role,
      employeeDepartment: emp.department,
      type: 'check_in',
      epochMs: candidate2,
      baghdadDate: parts.baghdadDate,
      baghdadTime24: parts.baghdadTime24,
      baghdadTime12: parts.baghdadTime12,
      baghdadArabicDate: parts.baghdadArabicDate,
      timeSource: 'الساعة العالمية لمدينة بغداد (UTC+3)',
      verificationCode: generateVerificationCode(signingSecret, emp.id, 'check_in', candidate2),
      photoUrl: null,
      lateMinutes: 12,
      earlyLeaveMinutes: 0,
      workDurationMinutes: null,
      deviceDriftSeconds: 0,
    });
  }

  return records;
}

export function generateVerificationCode(
  signingSecret: string,
  employeeId: string,
  type: AttendanceType,
  epochMs: number
): string {
  const parts = formatBaghdadDateTime(epochMs);
  const yy = String(parts.year).slice(-2);
  const mm = String(parts.month).padStart(2, '0');
  const dd = String(parts.day).padStart(2, '0');
  const hmac = crypto
    .createHmac('sha256', signingSecret)
    .update(`${employeeId}|${type}|${epochMs}`)
    .digest('hex')
    .slice(0, 6)
    .toUpperCase();
  return `USRA-${yy}${mm}${dd}-${hmac}`;
}

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(plain: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

class AttendanceStore {
  private db: PersistedDatabase;

  constructor() {
    ensureDirectories();
    this.db = this.loadOrSeed();
  }

  private loadOrSeed(): PersistedDatabase {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
        if (parsed && Array.isArray(parsed.employees) && Array.isArray(parsed.records)) {
          return {
            signingSecret:
              typeof parsed.signingSecret === 'string' && parsed.signingSecret.length >= 32
                ? parsed.signingSecret
                : crypto.randomBytes(32).toString('hex'),
            managerPasswordHash:
              typeof parsed.managerPasswordHash === 'string' ? parsed.managerPasswordHash : null,
            settings: {
              labName: parsed.settings?.labName || 'مختبر الأسرة للتحليلات المرضية',
              managerWhatsapp:
                parsed.settings?.managerWhatsapp || DEFAULT_MANAGER_WHATSAPP,
              graceMinutes:
                typeof parsed.settings?.graceMinutes === 'number'
                  ? parsed.settings.graceMinutes
                  : 10,
              minActionCooldownSeconds:
                typeof parsed.settings?.minActionCooldownSeconds === 'number'
                  ? parsed.settings.minActionCooldownSeconds
                  : 60,
            },
            employees: parsed.employees,
            records: parsed.records,
          };
        }
      }
    } catch {
      // Fall through to clean seed on corrupted file
    }

    const signingSecret = crypto.randomBytes(32).toString('hex');
    const employees = buildSeedEmployees();
    const initial: PersistedDatabase = {
      signingSecret,
      managerPasswordHash: null,
      settings: {
        labName: 'مختبر الأسرة للتحليلات المرضية',
        managerWhatsapp: DEFAULT_MANAGER_WHATSAPP,
        graceMinutes: 10,
        minActionCooldownSeconds: 60,
      },
      employees,
      records: buildSeedRecords(employees, Date.now(), signingSecret),
    };
    this.persist(initial);
    return initial;
  }

  private persist(data: PersistedDatabase = this.db): void {
    ensureDirectories();
    const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  }

  getSigningSecret(): string {
    return this.db.signingSecret;
  }

  getSettings(): LabSettings {
    return { ...this.db.settings };
  }

  updateSettings(patch: Partial<LabSettings>): LabSettings {
    const next: LabSettings = {
      labName:
        typeof patch.labName === 'string' && patch.labName.trim().length > 1
          ? patch.labName.trim().slice(0, 120)
          : this.db.settings.labName,
      managerWhatsapp:
        typeof patch.managerWhatsapp === 'string' && patch.managerWhatsapp.trim().length >= 8
          ? `+${normalizeWhatsappNumber(patch.managerWhatsapp)}`
          : this.db.settings.managerWhatsapp,
      graceMinutes:
        typeof patch.graceMinutes === 'number' && Number.isFinite(patch.graceMinutes)
          ? Math.min(120, Math.max(0, Math.round(patch.graceMinutes)))
          : this.db.settings.graceMinutes,
      minActionCooldownSeconds:
        typeof patch.minActionCooldownSeconds === 'number' &&
        Number.isFinite(patch.minActionCooldownSeconds)
          ? Math.min(600, Math.max(10, Math.round(patch.minActionCooldownSeconds)))
          : this.db.settings.minActionCooldownSeconds,
    };
    this.db.settings = next;
    this.persist();
    return { ...next };
  }

  getEmployees(): Employee[] {
    return [...this.db.employees];
  }

  getEmployeeById(id: string): Employee | undefined {
    return this.db.employees.find((e) => e.id === id);
  }

  addEmployee(input: {
    fullName: string;
    role: string;
    department: string;
    shiftStart: string;
    shiftEnd: string;
    code?: string;
  }): Employee {
    const nextIndex = this.db.employees.length + 101;
    const code =
      input.code && input.code.trim().length > 0
        ? input.code.trim().toUpperCase().slice(0, 20)
        : `LAB-${nextIndex}`;
    const employee: Employee = {
      id: `emp-${crypto.randomBytes(5).toString('hex')}`,
      code,
      fullName: input.fullName.trim().slice(0, 80),
      role: input.role.trim().slice(0, 80),
      department: input.department.trim().slice(0, 80),
      shiftStart: /^\d{2}:\d{2}$/.test(input.shiftStart) ? input.shiftStart : '08:00',
      shiftEnd: /^\d{2}:\d{2}$/.test(input.shiftEnd) ? input.shiftEnd : '15:00',
      active: true,
      createdAt: new Date().toISOString(),
    };
    this.db.employees.push(employee);
    this.persist();
    return employee;
  }

  updateEmployee(
    id: string,
    patch: Partial<Pick<Employee, 'fullName' | 'role' | 'department' | 'shiftStart' | 'shiftEnd' | 'active' | 'code'>>
  ): Employee | null {
    const idx = this.db.employees.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    const current = this.db.employees[idx];
    const updated: Employee = {
      ...current,
      fullName:
        typeof patch.fullName === 'string' && patch.fullName.trim()
          ? patch.fullName.trim().slice(0, 80)
          : current.fullName,
      role:
        typeof patch.role === 'string' && patch.role.trim()
          ? patch.role.trim().slice(0, 80)
          : current.role,
      department:
        typeof patch.department === 'string' && patch.department.trim()
          ? patch.department.trim().slice(0, 80)
          : current.department,
      code:
        typeof patch.code === 'string' && patch.code.trim()
          ? patch.code.trim().toUpperCase().slice(0, 20)
          : current.code,
      shiftStart:
        typeof patch.shiftStart === 'string' && /^\d{2}:\d{2}$/.test(patch.shiftStart)
          ? patch.shiftStart
          : current.shiftStart,
      shiftEnd:
        typeof patch.shiftEnd === 'string' && /^\d{2}:\d{2}$/.test(patch.shiftEnd)
          ? patch.shiftEnd
          : current.shiftEnd,
      active: typeof patch.active === 'boolean' ? patch.active : current.active,
    };
    this.db.employees[idx] = updated;
    this.persist();
    return updated;
  }

  getRecords(filters?: { date?: string; employeeId?: string }): AttendanceRecord[] {
    let list = [...this.db.records];
    if (filters?.date) {
      list = list.filter((r) => r.baghdadDate === filters.date);
    }
    if (filters?.employeeId) {
      list = list.filter((r) => r.employeeId === filters.employeeId);
    }
    return list.sort((a, b) => b.epochMs - a.epochMs);
  }

  getRecordById(id: string): AttendanceRecord | undefined {
    return this.db.records.find((r) => r.id === id);
  }

  addRecord(record: AttendanceRecord): AttendanceRecord {
    this.db.records.unshift(record);
    this.persist();
    return record;
  }

  attachPhotoToRecord(recordId: string, photoDataUrl: string): AttendanceRecord | null {
    const idx = this.db.records.findIndex((r) => r.id === recordId);
    if (idx === -1) return null;

    const match = /^data:image\/(jpeg|jpg|png);base64,([A-Za-z0-9+/=]+)$/.exec(photoDataUrl);
    if (!match) {
      throw new Error('صيغة الصورة غير صالحة. يجب أن تكون بصيغة JPEG أو PNG.');
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length < 100 || buffer.length > 4 * 1024 * 1024) {
      throw new Error('حجم الصورة يتجاوز الحد المسموح به (4 ميجابايت).');
    }

    const safeFilePath = this.resolveSafePhotoPath(recordId);
    if (!safeFilePath) {
      throw new Error('معرّف السجل غير صالح لحفظ الصورة.');
    }

    ensureDirectories();
    fs.writeFileSync(safeFilePath, buffer);

    const photoUrl = `/api/photos/${recordId}.jpg`;
    this.db.records[idx] = {
      ...this.db.records[idx],
      photoUrl,
    };
    this.persist();
    return this.db.records[idx];
  }

  resolveSafePhotoPath(recordId: string): string | null {
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(recordId)) {
      return null;
    }
    const resolved = path.resolve(PHOTOS_DIR, `${recordId}.jpg`);
    if (!resolved.startsWith(PHOTOS_DIR + path.sep)) {
      return null;
    }
    return resolved;
  }

  // --- Manager Authentication ---

  private getEnvManagerPin(): string | null {
    const raw = process.env.MANAGER_PIN;
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return raw.trim();
    }
    return null;
  }

  isAdminSetupRequired(): boolean {
    if (this.getEnvManagerPin()) return false;
    return !this.db.managerPasswordHash;
  }

  claimInitialAdminPassword(password: string): string {
    if (!this.isAdminSetupRequired()) {
      throw new Error('تم تعيين كلمة مرور المدير مسبقاً.');
    }
    const trimmed = password.trim();
    if (trimmed.length < 4 || trimmed.length > 64) {
      throw new Error('يجب أن تكون كلمة المرور بين 4 و 64 حرفاً.');
    }
    this.db.managerPasswordHash = hashPassword(trimmed);
    this.persist();
    return this.createAdminSession();
  }

  verifyManagerLogin(password: string): string | null {
    const trimmed = password.trim();
    if (!trimmed) return null;
    const envPin = this.getEnvManagerPin();
    if (envPin) {
      if (constantTimeStringMatch(trimmed, envPin)) {
        return this.createAdminSession();
      }
      return null;
    }
    if (!this.db.managerPasswordHash) {
      return null;
    }
    if (verifyPasswordHash(trimmed, this.db.managerPasswordHash)) {
      return this.createAdminSession();
    }
    return null;
  }

  private createAdminSession(): string {
    const token = crypto.randomBytes(32).toString('hex');
    adminSessions.set(token, {
      token,
      expiresAtMs: Date.now() + SESSION_TTL_MS,
    });
    return token;
  }

  isValidAdminToken(token: string | undefined): boolean {
    if (!token) return false;
    const session = adminSessions.get(token);
    if (!session) return false;
    if (Date.now() > session.expiresAtMs) {
      adminSessions.delete(token);
      return false;
    }
    return true;
  }

  revokeAdminToken(token: string | undefined): void {
    if (token) {
      adminSessions.delete(token);
    }
  }
}

export const store = new AttendanceStore();
