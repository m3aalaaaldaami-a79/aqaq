import { useMemo, useState } from 'react';
import {
  Camera,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceType,
  Employee,
  EmployeeLiveStatus,
  LabSettings,
} from '../types/attendance';
import type { BaghdadClockState } from '../hooks/useBaghdadClock';
import { computeEmployeeLiveStatus } from '../utils/attendanceRules';
import { formatDurationArabic } from '../utils/baghdadTime';
import { buildWhatsappDirectUrl } from '../utils/whatsapp';
import { BaghdadClockBanner } from './BaghdadClockBanner';

interface AttendanceKioskProps {
  clock: BaghdadClockState;
  employees: Employee[];
  records: AttendanceRecord[];
  settings: LabSettings;
  onStartSelfieFlow: (employee: Employee, type: AttendanceType) => void;
  onInspectRecord: (record: AttendanceRecord) => void;
}

type StatusFilter = 'all' | 'checked_in' | 'not_checked_in';

export function AttendanceKiosk({
  clock,
  employees,
  records,
  settings,
  onStartSelfieFlow,
  onInspectRecord,
}: AttendanceKioskProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.active),
    [employees]
  );

  const liveStatuses: EmployeeLiveStatus[] = useMemo(
    () =>
      activeEmployees.map((emp) =>
        computeEmployeeLiveStatus(
          emp,
          records,
          clock.parts.epochMs,
          settings.minActionCooldownSeconds
        )
      ),
    [activeEmployees, records, clock.parts.epochMs, settings.minActionCooldownSeconds]
  );

  const filteredStatuses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveStatuses.filter((item) => {
      if (statusFilter === 'checked_in' && item.status !== 'checked_in') return false;
      if (statusFilter === 'not_checked_in' && item.status === 'checked_in') return false;
      if (!q) return true;
      return (
        item.employee.fullName.toLowerCase().includes(q) ||
        item.employee.department.toLowerCase().includes(q) ||
        item.employee.role.toLowerCase().includes(q) ||
        item.employee.code.toLowerCase().includes(q)
      );
    });
  }, [liveStatuses, searchQuery, statusFilter]);

  // Default to first active employee if none chosen yet
  const selectedStatus = useMemo(() => {
    if (selectedEmployeeId) {
      const found = liveStatuses.find((s) => s.employee.id === selectedEmployeeId);
      if (found) return found;
    }
    return filteredStatuses[0] ?? liveStatuses[0] ?? null;
  }, [selectedEmployeeId, liveStatuses, filteredStatuses]);

  const presentCount = useMemo(
    () => liveStatuses.filter((s) => s.status === 'checked_in').length,
    [liveStatuses]
  );

  const todayRecords = useMemo(
    () => records.filter((r) => r.baghdadDate === clock.parts.baghdadDate),
    [records, clock.parts.baghdadDate]
  );

  const nextActionIsCheckIn = selectedStatus?.allowedNextAction === 'check_in';

  return (
    <div className="space-y-8">
      {/* Authoritative Baghdad Universal Clock Banner */}
      <BaghdadClockBanner
        clock={clock}
        presentCount={presentCount}
        totalActiveStaff={activeEmployees.length}
        todayRecordsCount={todayRecords.length}
        managerWhatsapp={settings.managerWhatsapp}
      />

      {/* Main 2-Column Operational Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Right Column (7 cols): Employee Selection List */}
        <section
          aria-labelledby="staff-directory-heading"
          className="lg:col-span-7 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1
                id="staff-directory-heading"
                className="text-lg sm:text-xl font-bold text-slate-900"
              >
                كادر مختبر الأسرة
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                اختر اسم الموظف ثم اضغط على زر التسجيل لفتح الكاميرا الأمامية مباشرة
              </p>
            </div>

            {/* Interactive Segmented Filter */}
            <div
              role="group"
              aria-label="تصفية حالة الموظفين"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto"
            >
              {(
                [
                  { id: 'all', label: `الكل (${liveStatuses.length})` },
                  { id: 'checked_in', label: `داخل الدوام (${presentCount})` },
                  {
                    id: 'not_checked_in',
                    label: `خارج الدوام (${liveStatuses.length - presentCount})`,
                  },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search Input */}
          <div className="relative">
            <label htmlFor="employee-search" className="sr-only">
              البحث باسم الموظف أو القسم أو الرقم الوظيفي
            </label>
            <Search
              className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="employee-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث باسم الموظف، القسم، أو الرقم الوظيفي..."
              className="w-full pr-10 pl-4 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          {/* Employee Rows */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-200">
            {filteredStatuses.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">
                  لا يوجد موظفون مطابقون لمعايير البحث الحالية.
                </p>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setStatusFilter('all');
                    }}
                    className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
                  >
                    إعادة عرض جميع الموظفين
                  </button>
                )}
              </div>
            ) : (
              filteredStatuses.map((item) => {
                const isSelected = selectedStatus?.employee.id === item.employee.id;
                const isOnShift = item.status === 'checked_in';
                return (
                  <button
                    key={item.employee.id}
                    type="button"
                    onClick={() => setSelectedEmployeeId(item.employee.id)}
                    aria-pressed={isSelected}
                    className={`w-full text-right px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-teal-700 ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm sm:text-base font-semibold truncate ${
                            isSelected ? 'text-teal-950' : 'text-slate-900'
                          }`}
                        >
                          {item.employee.fullName}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>{item.employee.role}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.employee.department}</span>
                        <span aria-hidden="true">·</span>
                        <span dir="ltr" className="font-mono tabular-nums text-slate-600">
                          {item.employee.code}
                        </span>
                      </p>
                    </div>

                    <div className="text-left shrink-0 space-y-1">
                      {isOnShift ? (
                        <>
                          <p className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
                            ● داخل الدوام
                          </p>
                          {item.activeCheckIn && (
                            <p
                              dir="ltr"
                              className="text-[11px] font-mono text-slate-500 tabular-nums"
                            >
                              {item.activeCheckIn.baghdadTime12}
                            </p>
                          )}
                        </>
                      ) : item.status === 'checked_out' ? (
                        <>
                          <p className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                            ✓ أتم الدوام اليوم
                          </p>
                          {item.lastRecord && (
                            <p
                              dir="ltr"
                              className="text-[11px] font-mono text-slate-500 tabular-nums"
                            >
                              انصراف {item.lastRecord.baghdadTime12}
                            </p>
                          )}
                        </>
                      ) : (
                        <>
                          <p className="text-xs font-medium text-slate-500 whitespace-nowrap">
                            ○ لم يسجل حضور
                          </p>
                          <p
                            dir="ltr"
                            className="text-[11px] font-mono text-slate-400 tabular-nums"
                          >
                            {item.employee.shiftStart} – {item.employee.shiftEnd}
                          </p>
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Left Column (5 cols): Active Employee Action Stage + Recent Today Feed */}
        <div className="lg:col-span-5 space-y-8">
          {/* Action Stage */}
          <section
            aria-labelledby="selected-action-heading"
            className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
          >
            {selectedStatus ? (
              <>
                <div className="space-y-1">
                  <p className="text-xs font-medium text-teal-700">
                    بوابة التوثيق المباشر بالكاميرا الأمامية
                  </p>
                  <h2
                    id="selected-action-heading"
                    className="text-xl font-bold text-slate-900"
                  >
                    {selectedStatus.employee.fullName}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    {selectedStatus.employee.role} · {selectedStatus.employee.department}
                  </p>
                </div>

                <dl className="divide-y divide-slate-100 text-xs sm:text-sm border-y border-slate-100">
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-500">الرقم الوظيفي</dt>
                    <dd dir="ltr" className="font-mono font-semibold text-slate-900 tabular-nums">
                      {selectedStatus.employee.code}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-500">الدوام الرسمي (بغداد)</dt>
                    <dd dir="ltr" className="font-mono text-slate-900 tabular-nums">
                      {selectedStatus.employee.shiftStart} – {selectedStatus.employee.shiftEnd}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <dt className="text-slate-500">الحالة الحالية</dt>
                    <dd
                      className={`font-semibold ${
                        selectedStatus.status === 'checked_in'
                          ? 'text-emerald-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {selectedStatus.status === 'checked_in' && selectedStatus.activeCheckIn
                        ? `● داخل الدوام منذ ${selectedStatus.activeCheckIn.baghdadTime12}`
                        : selectedStatus.status === 'checked_out'
                          ? '✓ مسجل انصرافه لهذا اليوم'
                          : '○ بانتظار تسجيل الحضور'}
                    </dd>
                  </div>
                </dl>

                {selectedStatus.cooldownRemainingSeconds > 0 ? (
                  <div
                    role="status"
                    className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-center gap-2.5"
                  >
                    <Clock className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                    <p>
                      حماية منع التكرار مفعّلة: يمكن تسجيل الحركة التالية بعد{' '}
                      <strong className="font-mono tabular-nums">
                        {selectedStatus.cooldownRemainingSeconds}
                      </strong>{' '}
                      ثانية.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <button
                      type="button"
                      data-testid="primary-attendance-btn"
                      onClick={() =>
                        onStartSelfieFlow(
                          selectedStatus.employee,
                          selectedStatus.allowedNextAction
                        )
                      }
                      className={`w-full inline-flex items-center justify-center gap-2.5 px-5 py-4 text-sm sm:text-base font-bold text-white rounded-lg transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
                        nextActionIsCheckIn
                          ? 'bg-teal-700 hover:bg-teal-800 focus-visible:outline-teal-700'
                          : 'bg-amber-600 hover:bg-amber-700 focus-visible:outline-amber-600'
                      }`}
                    >
                      {nextActionIsCheckIn ? (
                        <LogIn className="w-5 h-5 shrink-0" aria-hidden="true" />
                      ) : (
                        <LogOut className="w-5 h-5 shrink-0" aria-hidden="true" />
                      )}
                      <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
                      <span>
                        {nextActionIsCheckIn
                          ? 'تسجيل حضور بكاميرا السيلفي'
                          : 'تسجيل انصراف بكاميرا السيلفي'}
                      </span>
                    </button>

                    <p className="text-xs text-slate-500 flex items-start gap-2 leading-relaxed">
                      <ShieldCheck
                        className="w-4 h-4 text-teal-700 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        عند الضغط تُفتح الكاميرا الأمامية فوراً لالتقاط صورة سيلفي، ويُثبّت عليها
                        التوقيت العالمي لبغداد والتاريخ تلقائياً ثم تُجهّز للإرسال إلى واتساب المدير.
                      </span>
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-500 text-center py-6">
                لا يوجد موظفون مفعّلون حالياً. يمكنك إضافة موظفين من تبويب إدارة المختبر.
              </p>
            )}
          </section>

          {/* Today's Verified Feed */}
          <section aria-labelledby="today-feed-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 id="today-feed-heading" className="text-sm font-bold text-slate-900">
                آخر الحركات الموثّقة اليوم
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {todayRecords.length} حركة
              </span>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
              {todayRecords.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs sm:text-sm text-slate-500">
                  لم تُسجل أي حركة حضور أو انصراف لهذا اليوم بعد.
                </div>
              ) : (
                todayRecords.slice(0, 6).map((rec) => {
                  const isIn = rec.type === 'check_in';
                  const absPhoto = rec.photoUrl
                    ? `${window.location.origin}${rec.photoUrl}`
                    : null;
                  const waUrl = buildWhatsappDirectUrl({
                    managerPhone: settings.managerWhatsapp,
                    record: rec,
                    labName: settings.labName,
                    absolutePhotoUrl: absPhoto,
                  });

                  return (
                    <div
                      key={rec.id}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {rec.employeeName}
                        </p>
                        <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2">
                          <span
                            className={`font-semibold ${
                              isIn ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {isIn ? 'حضور' : 'انصراف'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span dir="ltr" className="font-mono tabular-nums text-slate-700">
                            {rec.baghdadTime12}
                          </span>
                          {rec.lateMinutes > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-rose-700">
                                تأخير {formatDurationArabic(rec.lateMinutes)}
                              </span>
                            </>
                          )}
                          {rec.workDurationMinutes != null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{formatDurationArabic(rec.workDurationMinutes)}</span>
                            </>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {rec.photoUrl && (
                          <button
                            type="button"
                            onClick={() => onInspectRecord(rec)}
                            aria-label={`عرض صورة السيلفي للموظف ${rec.employeeName}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>السيلفي</span>
                          </button>
                        )}
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`إرسال تقرير ${rec.employeeName} إلى واتساب المدير`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>واتساب</span>
                        </a>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
