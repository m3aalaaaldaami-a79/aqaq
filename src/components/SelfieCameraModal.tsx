import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload, X, AlertCircle, ShieldCheck } from 'lucide-react';
import type { AttendanceRecord, AttendanceType, Employee } from '../types/attendance';
import type { BaghdadClockState } from '../hooks/useBaghdadClock';
import { createAttendanceRecord, uploadAttendancePhoto } from '../utils/api';
import { loadImageFile, renderWatermarkedSelfie } from '../utils/watermark';

interface SelfieCameraModalProps {
  employee: Employee;
  attendanceType: AttendanceType;
  labName: string;
  clock: BaghdadClockState;
  onClose: () => void;
  onCompleted: (result: {
    record: AttendanceRecord;
    watermarkedDataUrl: string;
    watermarkedFile: File;
  }) => void;
}

export function SelfieCameraModal({
  employee,
  attendanceType,
  labName,
  clock,
  onClose,
  onCompleted,
}: SelfieCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraState, setCameraState] = useState<'initializing' | 'ready' | 'unavailable'>(
    'initializing'
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isCheckIn = attendanceType === 'check_in';
  const actionTitle = isCheckIn ? 'تسجيل حضور (دخول)' : 'تسجيل انصراف (خروج)';

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  const startFrontCamera = useCallback(async () => {
    stopCamera();
    setCameraState('initializing');
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('unavailable');
      setCameraError(
        'المتصفح لا يدعم فتح الكاميرا المباشرة هنا. يمكنك استخدام زر كاميرا الجهاز أدناه لالتقاط صورة السيلفي.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'user' },
          width: { ideal: 1080 },
          height: { ideal: 1440 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState('ready');
    } catch (err) {
      setCameraState('unavailable');
      const domName = err instanceof DOMException ? err.name : '';
      if (domName === 'NotAllowedError' || domName === 'PermissionDeniedError') {
        setCameraError(
          'تم رفض صلاحية الكاميرا الأمامية. يرجى السماح بالكاميرا من إعدادات المتصفح أو استخدام زر التقاط الصورة أدناه.'
        );
      } else {
        setCameraError(
          'تعذر العثور على كاميرا أمامية متصلة بهذا الجهاز. يمكنك التقاط أو إرفاق صورة السيلفي عبر الزر أدناه.'
        );
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    void startFrontCamera();
    return () => stopCamera();
  }, [startFrontCamera, stopCamera]);

  // Close on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, stopCamera, submitting]);

  const finalizeWithImageSource = async (
    source: HTMLVideoElement | HTMLImageElement,
    mirrorHorizontally: boolean
  ) => {
    setSubmitting(true);
    setSubmitError(null);

    try {
      // Step 1: Record authoritative Baghdad timestamp & cryptographic code on server
      const { record, time } = await createAttendanceRecord({
        employeeId: employee.id,
        type: attendanceType,
        clientReportedEpochMs: Date.now(),
      });
      clock.anchorFromServer(time, 0);

      // Step 2: Permanently burn exact server Baghdad time, date, & verification code onto selfie
      const watermarked = await renderWatermarkedSelfie({
        source,
        mirrorHorizontally,
        record,
        labName,
      });

      // Step 3: Persist the watermarked JPEG to server storage
      const { record: sealedRecord } = await uploadAttendancePhoto(
        record.id,
        watermarked.dataUrl
      );

      stopCamera();
      onCompleted({
        record: sealedRecord,
        watermarkedDataUrl: watermarked.dataUrl,
        watermarkedFile: watermarked.file,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'تعذر إتمام تسجيل الحركة. يرجى المحاولة مجدداً.'
      );
      setSubmitting(false);
    }
  };

  const handleLiveCapture = async () => {
    if (!videoRef.current || cameraState !== 'ready' || submitting) return;
    await finalizeWithImageSource(videoRef.current, true);
  };

  const handleFileCapture = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || submitting) return;
    try {
      const img = await loadImageFile(file);
      await finalizeWithImageSource(img, false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="selfie-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xl my-auto">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="selfie-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 truncate"
            >
              {actionTitle} — {employee.fullName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {employee.role} · {employee.department} · {employee.code}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            disabled={submitting}
            aria-label="إغلاق الكاميرا"
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera Viewport */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="relative w-full aspect-[4/5] max-h-[56vh] bg-slate-900 rounded-lg overflow-hidden border border-slate-800">
            {/* Live Front Video Stream */}
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover scale-x-[-1] ${
                cameraState === 'ready' ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Framing Reticle Corners */}
            {cameraState === 'ready' && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-6 border border-white/25 rounded-lg"
              />
            )}

            {/* Initializing Overlay */}
            {cameraState === 'initializing' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-200 gap-3 p-6 text-center">
                <Camera className="w-10 h-10 text-teal-400" aria-hidden="true" />
                <p className="text-sm font-medium">جاري فتح الكاميرا الأمامية...</p>
                <p className="text-xs text-slate-400">
                  يرجى السماح بالوصول إلى الكاميرا لالتقاط صورة السيلفي الموثّقة
                </p>
              </div>
            )}

            {/* Unavailable Camera State with Native Mobile Camera Input */}
            {cameraState === 'unavailable' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-100 gap-4 p-6 text-center bg-slate-900">
                <AlertCircle className="w-10 h-10 text-amber-400" aria-hidden="true" />
                <div className="space-y-1.5 max-w-sm">
                  <p className="text-sm font-semibold text-white">
                    تعذر التشغيل التلقائي للكاميرا الأمامية
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void startFrontCamera()}
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    <span>إعادة محاولة فتح الكاميرا</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live Authoritative Baghdad Watermark Preview Scrim */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent px-4 pt-10 pb-3.5 text-white">
              <div className="flex items-end justify-between gap-3">
                <div className="text-right">
                  <p className="text-xs text-teal-300 font-medium flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>سيُثبت توقيت بغداد العالمي على الصورة</span>
                  </p>
                  <p className="text-xs text-slate-200 mt-0.5">{clock.parts.baghdadArabicDate}</p>
                </div>
                <div dir="ltr" className="text-left shrink-0">
                  <p className="text-xl font-mono font-bold tabular-nums leading-none">
                    {clock.parts.baghdadTime24}
                  </p>
                  <p className="text-[11px] font-mono text-slate-300 mt-1 tabular-nums">
                    UTC+3 · {clock.parts.baghdadTime12}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Hidden native front-camera capture input (also accessible on mobile webviews & automated tests) */}
          <input
            ref={fileInputRef}
            data-testid="selfie-file-input"
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleFileCapture}
            className="hidden"
          />

          {submitError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-800"
            >
              {submitError}
            </div>
          )}

          {/* Primary Capture CTA */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {cameraState === 'ready' ? (
              <button
                type="button"
                onClick={() => void handleLiveCapture()}
                disabled={submitting}
                className={`flex-1 inline-flex items-center justify-center gap-2.5 px-5 py-3.5 text-sm font-bold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${
                  isCheckIn
                    ? 'bg-teal-700 hover:bg-teal-800'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                <Camera className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'جاري التثبيت بتوقيت بغداد...'
                    : isCheckIn
                      ? 'التقاط السيلفي وتأكيد الحضور'
                      : 'التقاط السيلفي وتأكيد الانصراف'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={submitting}
                className={`flex-1 inline-flex items-center justify-center gap-2.5 px-5 py-3.5 text-sm font-bold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-60 ${
                  isCheckIn
                    ? 'bg-teal-700 hover:bg-teal-800'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                <Upload className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span>
                  {submitting
                    ? 'جاري التثبيت بتوقيت بغداد...'
                    : 'اختيار / التقاط صورة السيلفي وتأكيد التسجيل'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              disabled={submitting}
              className="px-4 py-3.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              إلغاء
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
