import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Share2,
  X,
} from 'lucide-react';
import type { AttendanceRecord } from '../types/attendance';
import {
  buildWhatsappDirectUrl,
  buildWhatsappReportText,
  formatPhoneDisplay,
} from '../utils/whatsapp';
import { formatDurationArabic } from '../utils/baghdadTime';

interface WhatsAppDispatchModalProps {
  record: AttendanceRecord;
  watermarkedDataUrl: string;
  watermarkedFile: File;
  labName: string;
  managerWhatsapp: string;
  onClose: () => void;
}

export function WhatsAppDispatchModal({
  record,
  watermarkedDataUrl,
  watermarkedFile,
  labName,
  managerWhatsapp,
  onClose,
}: WhatsAppDispatchModalProps) {
  const [copied, setCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const absolutePhotoUrl = useMemo(() => {
    if (!record.photoUrl) return null;
    if (record.photoUrl.startsWith('http')) return record.photoUrl;
    return `${window.location.origin}${record.photoUrl}`;
  }, [record.photoUrl]);

  const reportText = useMemo(
    () =>
      buildWhatsappReportText({
        record,
        labName,
        absolutePhotoUrl,
      }),
    [record, labName, absolutePhotoUrl]
  );

  const whatsappDirectUrl = useMemo(
    () =>
      buildWhatsappDirectUrl({
        managerPhone: managerWhatsapp,
        record,
        labName,
        absolutePhotoUrl,
      }),
    [managerWhatsapp, record, labName, absolutePhotoUrl]
  );

  const canShareFile = useMemo(() => {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      return navigator.canShare({ files: [watermarkedFile] });
    } catch {
      return false;
    }
  }, [watermarkedFile]);

  const handleNativeShareWithPhoto = async () => {
    setShareFeedback(null);
    try {
      await navigator.share({
        title: `${labName} — ${record.employeeName}`,
        text: reportText,
        files: [watermarkedFile],
      });
      setShareFeedback('تمت مشاركة الصورة والتقرير بنجاح.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setShareFeedback(
        'يمكنك إرسال التقرير مباشرة عبر زر واتساب المدير أدناه وإرفاق الصورة المحمّلة.'
      );
    }
  };

  const handleDownloadPhoto = () => {
    const link = document.createElement('a');
    link.href = watermarkedDataUrl;
    link.download = watermarkedFile.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setShareFeedback('تعذر النسخ التلقائي. استخدم زر الإرسال المباشر إلى واتساب.');
    }
  };

  const isCheckIn = record.type === 'check_in';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dispatch-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xl my-auto">
        {/* Top Confirmation Bar */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="dispatch-modal-title"
                className="text-base sm:text-lg font-bold text-slate-900 truncate"
              >
                {isCheckIn ? 'تم تثبيت الحضور بنجاح' : 'تم تثبيت الانصراف بنجاح'}
              </h2>
              <p className="text-xs text-slate-500">
                تم ختم صورة السيلفي بتوقيت بغداد العالمي وحفظها في سجل المختبر
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الإرسال"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Split: Watermarked Photo + Verified Report & WhatsApp Action */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Stamped Selfie Preview */}
          <div className="md:col-span-5 space-y-2.5">
            <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-900 aspect-[4/5]">
              <img
                src={watermarkedDataUrl}
                alt={`صورة سيلفي موثقة للموظف ${record.employeeName} بتوقيت بغداد ${record.baghdadTime12}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <button
              type="button"
              onClick={handleDownloadPhoto}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>تحميل الصورة المختومة (JPEG)</span>
            </button>
          </div>

          {/* Verified Metadata & WhatsApp Dispatch Controls */}
          <div className="md:col-span-7 flex flex-col justify-between space-y-5">
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">الموظف</dt>
                <dd className="font-semibold text-slate-900">{record.employeeName}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">نوع الحركة</dt>
                <dd
                  className={`font-semibold ${
                    isCheckIn ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {isCheckIn ? '● تسجيل حضور' : '● تسجيل انصراف'}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">توقيت بغداد</dt>
                <dd className="flex items-center gap-2 text-slate-900">
                  <span className="font-semibold tabular-nums">{record.baghdadTime12}</span>
                  <span className="text-xs text-slate-400">·</span>
                  <bdi dir="ltr" className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                    {record.baghdadTime24}
                  </bdi>
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">التاريخ</dt>
                <dd className="font-medium text-slate-900">{record.baghdadArabicDate}</dd>
              </div>
              {record.workDurationMinutes != null && (
                <div className="py-2.5 flex items-center justify-between gap-4">
                  <dt className="text-slate-500">مدة الدوام</dt>
                  <dd className="font-semibold text-slate-900">
                    {formatDurationArabic(record.workDurationMinutes)}
                  </dd>
                </div>
              )}
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">رمز التحقق</dt>
                <dd className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                  <bdi dir="ltr">{record.verificationCode}</bdi>
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-slate-500">واتساب المدير</dt>
                <dd className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                  <bdi dir="ltr">{formatPhoneDisplay(managerWhatsapp)}</bdi>
                </dd>
              </div>
            </dl>

            {shareFeedback && (
              <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                {shareFeedback}
              </p>
            )}

            <div className="space-y-2.5 pt-1">
              {canShareFile && (
                <button
                  type="button"
                  onClick={() => void handleNativeShareWithPhoto()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>مشاركة الصورة المختومة مباشرة إلى واتساب</span>
                </button>
              )}

              <a
                data-testid="whatsapp-direct-link"
                href={whatsappDirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold rounded-lg transition-colors ${
                  canShareFile
                    ? 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                    : 'text-white bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>إرسال إلى واتساب المدير</span>
                <bdi dir="ltr" className="font-mono text-xs sm:text-sm tabular-nums">
                  ({formatPhoneDisplay(managerWhatsapp)})
                </bdi>
              </a>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleCopyReport()}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{copied ? 'تم نسخ نص التقرير' : 'نسخ نص التقرير'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 text-xs font-semibold text-slate-700 hover:text-slate-900 border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                >
                  تم
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
