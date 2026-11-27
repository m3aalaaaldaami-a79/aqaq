import { useMemo, useState } from 'react';
import { Download, ExternalLink, Image as ImageIcon, Search } from 'lucide-react';
import type { AttendanceRecord, AttendanceType, LabSettings } from '../types/attendance';
import { formatDurationArabic } from '../utils/baghdadTime';
import { buildWhatsappDirectUrl } from '../utils/whatsapp';

interface AttendanceLedgerProps {
  records: AttendanceRecord[];
  todayBaghdadDate: string;
  settings: LabSettings;
  onInspectRecord: (record: AttendanceRecord) => void;
}

export function AttendanceLedger({
  records,
  todayBaghdadDate,
  settings,
  onInspectRecord,
}: AttendanceLedgerProps) {
  const [dateFilter, setDateFilter] = useState<string>(todayBaghdadDate);
  const [typeFilter, setTypeFilter] = useState<'all' | AttendanceType>('all');
  const [query, setQuery] = useState('');

  const availableDates = useMemo(() => {
    const set = new Set<string>([todayBaghdadDate]);
    for (const r of records) {
      set.add(r.baghdadDate);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [records, todayBaghdadDate]);

  const filteredRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (dateFilter !== 'all' && r.baghdadDate !== dateFilter) return false;
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (!q) return true;
      return (
        r.employeeName.toLowerCase().includes(q) ||
        r.employeeCode.toLowerCase().includes(q) ||
        r.employeeDepartment.toLowerCase().includes(q) ||
        r.verificationCode.toLowerCase().includes(q)
      );
    });
  }, [records, dateFilter, typeFilter, query]);

  const handleExportCsv = () => {
    const headers = [
      'التاريخ (بغداد)',
      'الوقت (24 ساعة)',
      'الوقت (12 ساعة)',
      'النوع',
      'الرقم الوظيفي',
      'اسم الموظف',
      'القسم',
      'التأخير (دقيقة)',
      'مدة الدوام (دقيقة)',
      'رمز التحقق',
      'مصدر التوقيت',
    ];
    const escapeCell = (val: string | number | null | undefined) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = filteredRecords.map((r) =>
      [
        r.baghdadDate,
        r.baghdadTime24,
        r.baghdadTime12,
        r.type === 'check_in' ? 'حضور' : 'انصراف',
        r.employeeCode,
        r.employeeName,
        r.employeeDepartment,
        r.lateMinutes,
        r.workDurationMinutes ?? '',
        r.verificationCode,
        r.timeSource,
      ]
        .map(escapeCell)
        .join(',')
    );

    // UTF-8 BOM for proper Arabic display in Microsoft Excel
    const csvContent = `\uFEFF${headers.map(escapeCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AlUsra_Attendance_${dateFilter}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="ledger-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 id="ledger-heading" className="text-xl sm:text-2xl font-bold text-slate-900">
            سجل الحضور والانصراف الموثّق
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            جميع التوقيتات مختومة من خادم التوقيت العالمي لمدينة بغداد (UTC+3) ومقترنة برمز تحقق فريد
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={filteredRecords.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>تصدير التقرير</span>
          <bdi dir="ltr" className="font-mono text-xs text-slate-500">
            CSV ({filteredRecords.length})
          </bdi>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <label htmlFor="ledger-search" className="sr-only">
            بحث في سجل الدوام
          </label>
          <Search
            className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="ledger-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="بحث بالاسم، القسم، الرقم الوظيفي، أو رمز التحقق..."
            className="w-full pr-10 pl-4 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="ledger-date" className="sr-only">
            تصفية حسب التاريخ
          </label>
          <select
            id="ledger-date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="pr-3.5 pl-8 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-teal-700"
          >
            <option value="all">جميع التواريخ</option>
            {availableDates.map((d) => (
              <option key={d} value={d}>
                {d === todayBaghdadDate ? `اليوم (${d})` : d}
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="تصفية حسب نوع الحركة"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'check_in', label: 'حضور' },
                { id: 'check_out', label: 'انصراف' },
              ] as { id: 'all' | AttendanceType; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  typeFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* High-Density Clinical Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredRecords.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              لا توجد سجلات دوام مطابقة للتصفية الحالية.
            </p>
            <p className="text-xs text-slate-500">
              جرّب اختيار «جميع التواريخ» أو تسجيل أول حركة حضور من بوابة التسجيل.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">الموظف</th>
                  <th className="py-3 px-4 whitespace-nowrap">الحركة</th>
                  <th className="py-3 px-4 whitespace-nowrap">توقيت بغداد</th>
                  <th className="py-3 px-4 whitespace-nowrap">التاريخ</th>
                  <th className="py-3 px-4 whitespace-nowrap">الملاحظة / المدة</th>
                  <th className="py-3 px-4 whitespace-nowrap">رمز التحقق</th>
                  <th className="py-3 px-4 whitespace-nowrap">التوثيق والإرسال</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRecords.map((rec) => {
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
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 whitespace-nowrap">
                          {rec.employeeName}
                        </p>
                        <p className="text-xs text-slate-500 whitespace-nowrap">
                          {rec.employeeDepartment} · {rec.employeeCode}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-bold ${
                            isIn ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isIn ? 'حضور' : 'انصراف'}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p dir="ltr" className="font-mono font-semibold text-slate-900 tabular-nums text-right">
                          {rec.baghdadTime12}
                        </p>
                        <p dir="ltr" className="font-mono text-[11px] text-slate-500 tabular-nums text-right">
                          {rec.baghdadTime24}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-700">
                        <span dir="ltr" className="font-mono tabular-nums">
                          {rec.baghdadDate}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs">
                        {isIn ? (
                          rec.lateMinutes > 0 ? (
                            <span className="text-rose-700 font-medium">
                              تأخير {formatDurationArabic(rec.lateMinutes)}
                            </span>
                          ) : (
                            <span className="text-emerald-700">منتظم في الوقت</span>
                          )
                        ) : (
                          <span className="text-slate-700 font-medium">
                            {rec.workDurationMinutes != null
                              ? `دوام ${formatDurationArabic(rec.workDurationMinutes)}`
                              : '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          dir="ltr"
                          className="font-mono text-xs text-slate-700 tabular-nums"
                        >
                          {rec.verificationCode}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {rec.photoUrl ? (
                            <button
                              type="button"
                              onClick={() => onInspectRecord(rec)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                            >
                              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>عرض السيلفي</span>
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">بدون صورة</span>
                          )}
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>واتساب</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
