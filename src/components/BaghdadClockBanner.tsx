import { AlertTriangle, ShieldCheck } from 'lucide-react';
import type { BaghdadClockState } from '../hooks/useBaghdadClock';
import { formatDriftArabic } from '../utils/baghdadTime';
import { formatPhoneDisplay } from '../utils/whatsapp';

interface BaghdadClockBannerProps {
  clock: BaghdadClockState;
  presentCount: number;
  totalActiveStaff: number;
  todayRecordsCount: number;
  managerWhatsapp: string;
}

export function BaghdadClockBanner({
  clock,
  presentCount,
  totalActiveStaff,
  todayRecordsCount,
  managerWhatsapp,
}: BaghdadClockBannerProps) {
  return (
    <section
      aria-label="الساعة العالمية لمدينة بغداد"
      className="bg-slate-900 text-slate-50 rounded-xl border border-slate-800 overflow-hidden"
    >
      <div className="p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        {/* Authoritative Clock Readout */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-teal-300 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>التوقيت العالمي المعتمد لمدينة بغداد (UTC+3)</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{clock.source}</span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p
              data-testid="baghdad-clock-time"
              dir="ltr"
              className="text-4xl sm:text-5xl font-mono font-bold tracking-tight text-white tabular-nums"
            >
              {clock.ready ? clock.parts.baghdadTime24 : '--:--:--'}
            </p>
            <span className="text-lg sm:text-xl font-semibold text-teal-300 tabular-nums">
              {clock.ready ? clock.parts.baghdadTime12 : ''}
            </span>
          </div>

          <p className="text-sm sm:text-base text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-white">
              {clock.ready ? clock.parts.baghdadArabicDate : 'جاري تحميل التاريخ...'}
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span dir="ltr" className="font-mono text-xs sm:text-sm text-slate-400 tabular-nums">
              {clock.ready ? clock.parts.baghdadDate : '----/--/--'}
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="text-xs text-slate-400">
              لا يعتمد على ساعة جهاز الموظف
            </span>
          </p>
        </div>

        {/* Concise Operational Summary (flat hairline-divided strip, no nested cards) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-r border-slate-800 lg:pr-7 shrink-0">
          <div>
            <p className="text-xs text-slate-400">المتواجدون حالياً</p>
            <p className="mt-1 text-2xl font-mono font-bold text-white tabular-nums">
              {presentCount}
              <span className="text-sm font-normal text-slate-400 mr-1">
                / {totalActiveStaff}
              </span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">حركات اليوم</p>
            <p className="mt-1 text-2xl font-mono font-bold text-white tabular-nums">
              {todayRecordsCount}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800/80">
            <p className="text-xs text-slate-400">واتساب المدير</p>
            <p className="mt-1 sm:mt-1.5 text-sm font-mono font-semibold text-teal-300 tabular-nums whitespace-nowrap">
              <bdi dir="ltr">{formatPhoneDisplay(managerWhatsapp)}</bdi>
            </p>
          </div>
        </div>
      </div>

      {/* Device Clock Tampering / Drift Integrity Alert */}
      {clock.deviceTampered && (
        <div
          role="alert"
          className="px-5 sm:px-7 py-3 bg-amber-950/70 border-t border-amber-800/60 flex items-start sm:items-center gap-2.5 text-xs sm:text-sm text-amber-100"
        >
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
          <p>
            <strong className="font-semibold text-white">تنبيه سلامة التوقيت: </strong>
            ساعة هذا الجهاز {formatDriftArabic(clock.deviceDriftSeconds)} عن توقيت بغداد العالمي.
            يتجاهل النظام وقت الجهاز ويعتمد التوقيت العالمي لمدينة بغداد حصراً.
          </p>
        </div>
      )}

      {clock.syncError && (
        <div
          role="alert"
          className="px-5 sm:px-7 py-2.5 bg-rose-950/70 border-t border-rose-800/60 text-xs text-rose-100"
        >
          {clock.syncError}
        </div>
      )}
    </section>
  );
}
