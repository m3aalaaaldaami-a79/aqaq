import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  getAuthoritativeBaghdadNow,
  startPeriodicTimeSync,
  syncAuthoritativeBaghdadTime,
} from './server/timeEngine';
import { generateVerificationCode, store } from './server/store';
import {
  computeDeviceClockDriftSeconds,
  formatBaghdadDateTime,
} from './src/utils/baghdadTime';
import { validateAndComputeAttendance } from './src/utils/attendanceRules';
import type { AttendanceRecord, AttendanceType } from './src/types/attendance';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!store.isValidAdminToken(token)) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول بصلاحية المدير لإجراء هذا التعديل.' });
    return;
  }
  next();
}

async function startServer(): Promise<void> {
  startPeriodicTimeSync();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  // --- Authoritative Baghdad Time Endpoints ---
  app.get('/api/time', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json(getAuthoritativeBaghdadNow());
  });

  app.post('/api/time/sync', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const synced = await syncAuthoritativeBaghdadTime();
    res.json(synced);
  });

  // --- Public Lab Settings & Employee Directory ---
  app.get('/api/bootstrap', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const now = getAuthoritativeBaghdadNow();
    res.json({
      time: now,
      settings: store.getSettings(),
      employees: store.getEmployees(),
      records: store.getRecords(),
      adminSetupRequired: store.isAdminSetupRequired(),
    });
  });

  app.get('/api/employees', (_req: Request, res: Response) => {
    res.json({ employees: store.getEmployees() });
  });

  app.get('/api/attendance', (req: Request, res: Response) => {
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const employeeId =
      typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined;
    res.json({ records: store.getRecords({ date, employeeId }) });
  });

  // --- Error-Proof Server-Stamped Attendance Recording ---
  app.post('/api/attendance', (req: Request, res: Response) => {
    const body = req.body as {
      employeeId?: unknown;
      type?: unknown;
      clientReportedEpochMs?: unknown;
      notes?: unknown;
    };

    const employeeId = typeof body?.employeeId === 'string' ? body.employeeId.trim() : '';
    const requestedType: AttendanceType | null =
      body?.type === 'check_in' || body?.type === 'check_out' ? body.type : null;

    if (!employeeId || !requestedType) {
      res.status(400).json({ error: 'بيانات الموظف أو نوع التسجيل غير مكتملة.' });
      return;
    }

    const employee = store.getEmployeeById(employeeId);
    if (!employee) {
      res.status(404).json({ error: 'لم يتم العثور على الموظف المحدد في سجل المختبر.' });
      return;
    }

    // Strictly use authoritative Baghdad time from server — client clock is NEVER trusted
    const authoritativeNow = getAuthoritativeBaghdadNow();
    const settings = store.getSettings();
    const existingRecords = store.getRecords({ employeeId });

    const validation = validateAndComputeAttendance({
      employee,
      requestedType,
      records: existingRecords,
      authoritativeEpochMs: authoritativeNow.epochMs,
      graceMinutes: settings.graceMinutes,
      cooldownSeconds: settings.minActionCooldownSeconds,
    });

    if (!validation.valid) {
      res.status(409).json({
        error: validation.errorMessage,
        errorCode: validation.errorCode,
      });
      return;
    }

    const clientReportedMs =
      typeof body.clientReportedEpochMs === 'number' &&
      Number.isFinite(body.clientReportedEpochMs)
        ? body.clientReportedEpochMs
        : authoritativeNow.epochMs;

    const deviceDriftSeconds = computeDeviceClockDriftSeconds(
      authoritativeNow.epochMs,
      clientReportedMs
    );

    const recordId = `rec_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const parts = formatBaghdadDateTime(authoritativeNow.epochMs);
    const verificationCode = generateVerificationCode(
      store.getSigningSecret(),
      employee.id,
      requestedType,
      authoritativeNow.epochMs
    );

    const newRecord: AttendanceRecord = {
      id: recordId,
      employeeId: employee.id,
      employeeCode: employee.code,
      employeeName: employee.fullName,
      employeeRole: employee.role,
      employeeDepartment: employee.department,
      type: requestedType,
      epochMs: authoritativeNow.epochMs,
      baghdadDate: parts.baghdadDate,
      baghdadTime24: parts.baghdadTime24,
      baghdadTime12: parts.baghdadTime12,
      baghdadArabicDate: parts.baghdadArabicDate,
      timeSource: authoritativeNow.source,
      verificationCode,
      photoUrl: null,
      lateMinutes: validation.lateMinutes,
      earlyLeaveMinutes: validation.earlyLeaveMinutes,
      workDurationMinutes: validation.workDurationMinutes,
      deviceDriftSeconds,
      notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 200) : undefined,
    };

    const saved = store.addRecord(newRecord);
    res.status(201).json({ record: saved, time: authoritativeNow });
  });

  // --- Attach Watermarked Selfie Photo to Verified Record ---
  app.put('/api/attendance/:id/photo', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const photoDataUrl =
      typeof req.body?.photoDataUrl === 'string' ? req.body.photoDataUrl : '';

    if (!photoDataUrl) {
      res.status(400).json({ error: 'صورة السيلفي مطلوبة لإتمام التوثيق.' });
      return;
    }

    const existing = store.getRecordById(id);
    if (!existing) {
      res.status(404).json({ error: 'لم يتم العثور على سجل الدوام المطلوب.' });
      return;
    }

    // Prevent overwriting an already-sealed attendance photo after 2 minutes
    if (existing.photoUrl) {
      res.status(409).json({ error: 'تم توثيق الصورة لهذا السجل مسبقاً ولا يمكن تعديلها.' });
      return;
    }

    try {
      const updated = store.attachPhotoToRecord(id, photoDataUrl);
      res.json({ record: updated });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر حفظ صورة السيلفي.';
      res.status(400).json({ error: message });
    }
  });

  // --- Serve Watermarked Attendance Selfie Photos Safely ---
  app.get('/api/photos/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    const match = /^([a-zA-Z0-9_-]{8,64})\.jpg$/.exec(filename);
    if (!match) {
      res.status(400).json({ error: 'اسم الصورة غير صالح.' });
      return;
    }

    const safePath = store.resolveSafePhotoPath(match[1]);
    if (!safePath || !fs.existsSync(safePath)) {
      res.status(404).json({ error: 'الصورة غير موجودة.' });
      return;
    }

    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(safePath);
  });

  // --- Manager Authentication & Protected Routes ---
  app.get('/api/admin/status', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    res.json({
      setupRequired: store.isAdminSetupRequired(),
      authenticated: store.isValidAdminToken(token),
    });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    try {
      const token = store.claimInitialAdminPassword(password);
      res.status(201).json({ token, setupRequired: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'تعذر إعداد كلمة مرور المدير.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const token = store.verifyManagerLogin(password);
    if (!token) {
      res.status(401).json({ error: 'كلمة مرور المدير غير صحيحة.' });
      return;
    }
    res.json({ token });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    store.revokeAdminToken(extractBearerToken(req));
    res.json({ ok: true });
  });

  app.post('/api/employees', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as {
      fullName?: unknown;
      role?: unknown;
      department?: unknown;
      shiftStart?: unknown;
      shiftEnd?: unknown;
      code?: unknown;
    };

    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim() : '';
    const role = typeof body?.role === 'string' ? body.role.trim() : '';
    const department = typeof body?.department === 'string' ? body.department.trim() : '';
    const shiftStart = typeof body?.shiftStart === 'string' ? body.shiftStart.trim() : '08:00';
    const shiftEnd = typeof body?.shiftEnd === 'string' ? body.shiftEnd.trim() : '15:00';
    const code = typeof body?.code === 'string' ? body.code.trim() : undefined;

    if (fullName.length < 3 || role.length < 2 || department.length < 2) {
      res.status(400).json({ error: 'يرجى إدخال الاسم الثلاثي والصفة الوظيفية والقسم بشكل صحيح.' });
      return;
    }

    const employee = store.addEmployee({
      fullName,
      role,
      department,
      shiftStart,
      shiftEnd,
      code,
    });
    res.status(201).json({ employee });
  });

  app.patch('/api/employees/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const updated = store.updateEmployee(id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'لم يتم العثور على الموظف المطلوب.' });
      return;
    }
    res.json({ employee: updated });
  });

  app.patch('/api/settings', requireAdmin, (req: Request, res: Response) => {
    const updated = store.updateSettings(req.body ?? {});
    res.json({ settings: updated });
  });

  // --- Vite Dev Middleware / Production Static Serving ---
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Usra Lab Attendance server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
