import type {
  AttendanceRecord,
  AttendanceType,
  BaghdadTimePayload,
  Employee,
  LabSettings,
} from '../types/attendance';

export interface BootstrapResponse {
  time: BaghdadTimePayload;
  settings: LabSettings;
  employees: Employee[];
  records: AttendanceRecord[];
  adminSetupRequired: boolean;
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data?.error || 'حدث خطأ غير متوقع أثناء الاتصال بخادم المختبر.');
  }
  return data;
}

export async function fetchBootstrap(): Promise<BootstrapResponse> {
  const res = await fetch('/api/bootstrap', { cache: 'no-store' });
  return parseJsonOrThrow<BootstrapResponse>(res);
}

export async function fetchAuthoritativeTime(): Promise<{
  payload: BaghdadTimePayload;
  rttMs: number;
}> {
  const t0 = performance.now();
  const res = await fetch('/api/time', { cache: 'no-store' });
  const payload = await parseJsonOrThrow<BaghdadTimePayload>(res);
  const rttMs = performance.now() - t0;
  return { payload, rttMs };
}

export async function triggerServerTimeSync(): Promise<{
  payload: BaghdadTimePayload;
  rttMs: number;
}> {
  const t0 = performance.now();
  const res = await fetch('/api/time/sync', { method: 'POST', cache: 'no-store' });
  const payload = await parseJsonOrThrow<BaghdadTimePayload>(res);
  const rttMs = performance.now() - t0;
  return { payload, rttMs };
}

export async function createAttendanceRecord(params: {
  employeeId: string;
  type: AttendanceType;
  clientReportedEpochMs: number;
}): Promise<{ record: AttendanceRecord; time: BaghdadTimePayload }> {
  const res = await fetch('/api/attendance', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonOrThrow<{ record: AttendanceRecord; time: BaghdadTimePayload }>(res);
}

export async function uploadAttendancePhoto(
  recordId: string,
  photoDataUrl: string
): Promise<{ record: AttendanceRecord }> {
  const res = await fetch(`/api/attendance/${encodeURIComponent(recordId)}/photo`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ photoDataUrl }),
  });
  return parseJsonOrThrow<{ record: AttendanceRecord }>(res);
}

export async function adminSetupPassword(
  password: string
): Promise<{ token: string; setupRequired: boolean }> {
  const res = await fetch('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return parseJsonOrThrow<{ token: string; setupRequired: boolean }>(res);
}

export async function adminLogin(password: string): Promise<{ token: string }> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return parseJsonOrThrow<{ token: string }>(res);
}

export async function adminLogout(token: string): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createEmployeeApi(
  token: string,
  payload: {
    fullName: string;
    role: string;
    department: string;
    shiftStart: string;
    shiftEnd: string;
    code?: string;
  }
): Promise<{ employee: Employee }> {
  const res = await fetch('/api/employees', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ employee: Employee }>(res);
}

export async function updateEmployeeApi(
  token: string,
  id: string,
  patch: Partial<Employee>
): Promise<{ employee: Employee }> {
  const res = await fetch(`/api/employees/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow<{ employee: Employee }>(res);
}

export async function updateSettingsApi(
  token: string,
  patch: Partial<LabSettings>
): Promise<{ settings: LabSettings }> {
  const res = await fetch('/api/settings', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow<{ settings: LabSettings }>(res);
}
