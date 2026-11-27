import { Download, ExternalLink, X } from 'lucide-react';
import type { AttendanceRecord } from '../types/attendance';
import { buildWhatsappDirectUrl, formatPhoneDisplay } from '../utils/whatsapp';
import { formatDurationArabic } from '../utils/baghdadTime';

interface PhotoPreviewModalProps {
  record: AttendanceRecord;
  labName: string;
  managerWhatsapp: string;
  onClose: () => void;
}

export function PhotoPreviewModal({
  record,
  labName,
  managerWhatsapp,
  onClose,
}: PhotoPreviewModalProps) {
  const absolutePhotoUrl = record.photoUrl
    ? record.photoUrl.startsWith('http')
      ? record.photoUrl
      : `${window.location.origin}${record.photoUrl}`
    : null;

  const waUrl = buildWhatsappDirectUrl({
    managerPhone: managerWhatsapp,
    record,
    labName,
    absolutePhotoUrl,
  });

  const isCheckIn = record.type === 'check_in';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-preview-title"
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xl my-auto">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="photo-preview-title"
              className="text-base font-bold text-slate-900 truncate"
            >
              توثيق {isCheckIn ? 'الحضور' : 'الانصراف'} — {record.employeeName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {record.baghdadArabicDate} · {record.baghdadTime12} · {record.verificationCode}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق معاينة الصورة"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {record.photoUrl ? (
            <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-900 max-h-[58vh] flex items-center justify-center">
              <img
                src={record.photoUrl}
                alt={`صورة السيلفي الموثقة للموظف ${record.employeeName}`}
                referrerPolicy="no-referrer"
                className="w-full h-full max-h-[58vh] object-contain"
              />
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-slate-50 py-12 px-6 text-center text-sm text-slate-500">
              هذا السجل لا يحتوي على صورة سيلفي مرفقة.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1">
            <span>
              المصدر: <strong className="text-slate-900">{record.timeSource}</strong>
            </span>
            {record.workDurationMinutes != null && (
              <span>
                مدة الدوام:{' '}
                <strong className="text-slate-900">
                  {formatDurationArabic(record.workDurationMinutes)}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
            >
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>إعادة الإرسال لواتساب المدير</span>
              <bdi dir="ltr" className="font-mono text-xs tabular-nums">
                ({formatPhoneDisplay(managerWhatsapp)})
              </bdi>
            </a>

            {record.photoUrl && (
              <a
                href={record.photoUrl}
                download={`AlUsra_${record.employeeCode}_${record.baghdadDate}.jpg`}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>تحميل</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
