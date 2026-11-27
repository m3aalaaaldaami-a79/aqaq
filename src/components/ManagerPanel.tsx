import { useState } from 'react';
import { Lock, LogOut, Plus, Save, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import type { Employee, LabSettings } from '../types/attendance';
import {
  adminLogin,
  adminLogout,
  adminSetupPassword,
  createEmployeeApi,
  updateEmployeeApi,
  updateSettingsApi,
} from '../utils/api';

interface ManagerPanelProps {
  employees: Employee[];
  settings: LabSettings;
  adminSetupRequired: boolean;
  adminToken: string | null;
  onAdminAuthenticated: (token: string) => void;
  onAdminSignedOut: () => void;
  onEmployeeAdded: (employee: Employee) => void;
  onEmployeeUpdated: (employee: Employee) => void;
  onSettingsUpdated: (settings: LabSettings) => void;
}

export function ManagerPanel({
  employees,
  settings,
  adminSetupRequired,
  adminToken,
  onAdminAuthenticated,
  onAdminSignedOut,
  onEmployeeAdded,
  onEmployeeUpdated,
  onSettingsUpdated,
}: ManagerPanelProps) {
  // Auth form states
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Add employee form states
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('');
  const [department, setDepartment] = useState('');
  const [code, setCode] = useState('');
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('15:00');
  const [empMessage, setEmpMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [empSubmitting, setEmpSubmitting] = useState(false);

  // Settings form states
  const [labNameInput, setLabNameInput] = useState(settings.labName);
  const [whatsappInput, setWhatsappInput] = useState(settings.managerWhatsapp);
  const [graceInput, setGraceInput] = useState(String(settings.graceMinutes));
  const [cooldownInput, setCooldownInput] = useState(
    String(settings.minActionCooldownSeconds)
  );
  const [settingsMsg, setSettingsMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [settingsSaving, setSettingsSaving] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (adminSetupRequired) {
      if (password.trim().length < 4) {
        setAuthError('يجب أن تتكون كلمة مرور المدير من 4 أحرف على الأقل.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('كلمتا المرور غير متطابقتين.');
        return;
      }
    } else if (!password.trim()) {
      setAuthError('يرجى إدخال كلمة مرور المدير.');
      return;
    }

    setAuthLoading(true);
    try {
      const res = adminSetupRequired
        ? await adminSetupPassword(password)
        : await adminLogin(password);
      setPassword('');
      setConfirmPassword('');
      onAdminAuthenticated(res.token);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'تعذر التحقق من كلمة المرور.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (adminToken) {
      try {
        await adminLogout(adminToken);
      } catch {
        // Ignore network errors on sign out
      }
    }
    onAdminSignedOut();
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setEmpMessage(null);
    setEmpSubmitting(true);
    try {
      const { employee } = await createEmployeeApi(adminToken, {
        fullName,
        role,
        department,
        shiftStart,
        shiftEnd,
        code: code.trim() || undefined,
      });
      onEmployeeAdded(employee);
      setFullName('');
      setRole('');
      setDepartment('');
      setCode('');
      setEmpMessage({
        type: 'ok',
        text: `تمت إضافة الموظف «${employee.fullName}» (${employee.code}) بنجاح.`,
      });
    } catch (err) {
      setEmpMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إضافة الموظف.',
      });
    } finally {
      setEmpSubmitting(false);
    }
  };

  const handleToggleActive = async (emp: Employee) => {
    if (!adminToken) return;
    try {
      const { employee } = await updateEmployeeApi(adminToken, emp.id, {
        active: !emp.active,
      });
      onEmployeeUpdated(employee);
    } catch (err) {
      setEmpMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تحديث حالة الموظف.',
      });
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setSettingsMsg(null);
    setSettingsSaving(true);
    try {
      const { settings: saved } = await updateSettingsApi(adminToken, {
        labName: labNameInput,
        managerWhatsapp: whatsappInput,
        graceMinutes: Number(graceInput),
        minActionCooldownSeconds: Number(cooldownInput),
      });
      onSettingsUpdated(saved);
      setWhatsappInput(saved.managerWhatsapp);
      setSettingsMsg({ type: 'ok', text: 'تم حفظ إعدادات المختبر وواتساب المدير بنجاح.' });
    } catch (err) {
      setSettingsMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر حفظ الإعدادات.',
      });
    } finally {
      setSettingsSaving(false);
    }
  };

  // Locked State (First-Run Setup or Login)
  if (!adminToken) {
    return (
      <section
        aria-labelledby="admin-auth-heading"
        className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5"
      >
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-teal-700 text-xs font-semibold">
            <Lock className="w-4 h-4" aria-hidden="true" />
            <span>حماية لوحة إدارة المختبر</span>
          </div>
          <h1 id="admin-auth-heading" className="text-xl font-bold text-slate-900">
            {adminSetupRequired
              ? 'إعداد كلمة مرور المدير لأول مرة'
              : 'تسجيل دخول مدير المختبر'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            {adminSetupRequired
              ? 'أنشئ كلمة مرور خاصة بالمدير لحماية قائمة الموظفين وإعدادات رقم واتساب الإرسال. تُحفظ مشفّرة على الخادم.'
              : 'أدخل كلمة مرور المدير للوصول إلى إدارة الموظفين وإعدادات الدوام.'}
          </p>
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="manager-password"
              className="block text-xs font-semibold text-slate-700"
            >
              كلمة مرور المدير
            </label>
            <input
              id="manager-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={adminSetupRequired ? 'new-password' : 'current-password'}
              required
              minLength={4}
              placeholder="أدخل كلمة المرور..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          {adminSetupRequired && (
            <div className="space-y-1.5">
              <label
                htmlFor="manager-password-confirm"
                className="block text-xs font-semibold text-slate-700"
              >
                تأكيد كلمة مرور المدير
              </label>
              <input
                id="manager-password-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
                minLength={4}
                placeholder="أعد إدخال كلمة المرور..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
              />
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800"
            >
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {authLoading
                ? 'جاري التحقق...'
                : adminSetupRequired
                  ? 'حفظ كلمة المرور وفتح الإدارة'
                  : 'دخول إلى لوحة الإدارة'}
            </span>
          </button>
        </form>
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            إدارة كادر وإعدادات المختبر
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            إضافة الموظفين، ضبط أوقات الدوام الرسمي، وتحديث رقم واتساب المدير
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors self-start sm:self-auto cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>قفل لوحة الإدارة</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Add New Employee Form (7 cols) */}
        <section
          aria-labelledby="add-emp-heading"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <h2 id="add-emp-heading" className="text-base font-bold text-slate-900">
            إضافة موظف جديد إلى مختبر الأسرة
          </h2>

          <form onSubmit={handleAddEmployee} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="emp-name" className="block text-xs font-semibold text-slate-700">
                الاسم الكامل للموظف
              </label>
              <input
                id="emp-name"
                type="text"
                required
                minLength={3}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثال: د. سارة محمد الكاظمي"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="emp-role" className="block text-xs font-semibold text-slate-700">
                الصفة الوظيفية
              </label>
              <input
                id="emp-role"
                type="text"
                required
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="مثال: محلل مختبري"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="emp-dept" className="block text-xs font-semibold text-slate-700">
                القسم / الشعبة
              </label>
              <input
                id="emp-dept"
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="مثال: الكيمياء السريرية"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="emp-start" className="block text-xs font-semibold text-slate-700">
                بداية الدوام (بغداد)
              </label>
              <input
                id="emp-start"
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="emp-end" className="block text-xs font-semibold text-slate-700">
                نهاية الدوام (بغداد)
              </label>
              <input
                id="emp-end"
                type="time"
                value={shiftEnd}
                onChange={(e) => setShiftEnd(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="emp-code" className="block text-xs font-semibold text-slate-700">
                الرقم الوظيفي (اختياري — يُولّد تلقائياً)
              </label>
              <input
                id="emp-code"
                type="text"
                dir="ltr"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="LAB-107"
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 text-right"
              />
            </div>

            {empMessage && (
              <div
                role="status"
                className={`sm:col-span-2 p-3 rounded-lg text-xs border ${
                  empMessage.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {empMessage.text}
              </div>
            )}

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={empSubmitting}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{empSubmitting ? 'جاري الحفظ...' : 'إضافة الموظف'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* Lab & Manager WhatsApp Settings (5 cols) */}
        <section
          aria-labelledby="lab-settings-heading"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
        >
          <h2 id="lab-settings-heading" className="text-base font-bold text-slate-900">
            إعدادات المختبر وواتساب المدير
          </h2>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="setting-lab-name" className="block text-xs font-semibold text-slate-700">
                اسم المختبر الرسمي
              </label>
              <input
                id="setting-lab-name"
                type="text"
                required
                value={labNameInput}
                onChange={(e) => setLabNameInput(e.target.value)}
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="setting-whatsapp" className="block text-xs font-semibold text-slate-700">
                رقم واتساب المدير لاستلام صور السيلفي
              </label>
              <input
                id="setting-whatsapp"
                type="tel"
                dir="ltr"
                required
                value={whatsappInput}
                onChange={(e) => setWhatsappInput(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 text-right"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="setting-grace" className="block text-xs font-semibold text-slate-700">
                  سماحية التأخير (دقيقة)
                </label>
                <input
                  id="setting-grace"
                  type="number"
                  min={0}
                  max={120}
                  value={graceInput}
                  onChange={(e) => setGraceInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="setting-cooldown" className="block text-xs font-semibold text-slate-700">
                  منع التكرار (ثانية)
                </label>
                <input
                  id="setting-cooldown"
                  type="number"
                  min={10}
                  max={600}
                  value={cooldownInput}
                  onChange={(e) => setCooldownInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            {settingsMsg && (
              <div
                role="status"
                className={`p-3 rounded-lg text-xs border ${
                  settingsMsg.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {settingsMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={settingsSaving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{settingsSaving ? 'جاري الحفظ...' : 'حفظ الإعدادات'}</span>
            </button>
          </form>
        </section>
      </div>

      {/* Existing Staff Table */}
      <section aria-labelledby="manage-staff-table" className="space-y-3">
        <h2 id="manage-staff-table" className="text-base font-bold text-slate-900">
          قائمة الموظفين المسجلين ({employees.length})
        </h2>
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">الرقم الوظيفي</th>
                  <th className="py-3 px-4 whitespace-nowrap">الاسم الكامل</th>
                  <th className="py-3 px-4 whitespace-nowrap">الصفة والقسم</th>
                  <th className="py-3 px-4 whitespace-nowrap">الدوام الرسمي</th>
                  <th className="py-3 px-4 whitespace-nowrap">الحالة</th>
                  <th className="py-3 px-4 whitespace-nowrap">الإجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {employees.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/80">
                    <td dir="ltr" className="py-3 px-4 font-mono text-xs text-slate-700 text-right">
                      {emp.code}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {emp.fullName}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {emp.role} · {emp.department}
                    </td>
                    <td dir="ltr" className="py-3 px-4 font-mono text-xs text-slate-700 text-right whitespace-nowrap">
                      {emp.shiftStart} – {emp.shiftEnd}
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          emp.active ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {emp.active ? '● مفعّل' : '○ متوقف'}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(emp)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                      >
                        {emp.active ? (
                          <>
                            <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>إيقاف</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تفعيل</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
