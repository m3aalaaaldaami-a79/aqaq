import { useCallback, useEffect, useState } from 'react';
import type {
  AttendanceRecord,
  AttendanceType,
  BaghdadTimePayload,
  Employee,
  LabSettings,
} from './types/attendance';
import { DEFAULT_MANAGER_WHATSAPP } from './utils/whatsapp';
import { fetchBootstrap } from './utils/api';
import { useBaghdadClock } from './hooks/useBaghdadClock';
import { TopBar, type AppTab } from './components/TopBar';
import { AttendanceKiosk } from './components/AttendanceKiosk';
import { AttendanceLedger } from './components/AttendanceLedger';
import { ManagerPanel } from './components/ManagerPanel';
import { SelfieCameraModal } from './components/SelfieCameraModal';
import { WhatsAppDispatchModal } from './components/WhatsAppDispatchModal';
import { PhotoPreviewModal } from './components/PhotoPreviewModal';

const DEFAULT_SETTINGS: LabSettings = {
  labName: 'مختبر الأسرة للتحليلات المرضية',
  managerWhatsapp: DEFAULT_MANAGER_WHATSAPP,
  graceMinutes: 10,
  minActionCooldownSeconds: 60,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('kiosk');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [initialTime, setInitialTime] = useState<BaghdadTimePayload | null>(null);
  const [settings, setSettings] = useState<LabSettings>(DEFAULT_SETTINGS);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [adminSetupRequired, setAdminSetupRequired] = useState<boolean>(false);
  // Kept strictly in React memory (never persisted to localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [cameraSession, setCameraSession] = useState<{
    employee: Employee;
    type: AttendanceType;
  } | null>(null);

  const [dispatchPayload, setDispatchPayload] = useState<{
    record: AttendanceRecord;
    watermarkedDataUrl: string;
    watermarkedFile: File;
  } | null>(null);

  const [inspectedRecord, setInspectedRecord] = useState<AttendanceRecord | null>(null);

  const clock = useBaghdadClock(initialTime);

  const loadAppData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchBootstrap();
      setInitialTime(data.time);
      clock.anchorFromServer(data.time, 0);
      setSettings(data.settings);
      setEmployees(data.employees);
      setRecords(data.records);
      setAdminSetupRequired(data.adminSetupRequired);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'تعذر تحميل بيانات مختبر الأسرة. يرجى التحقق من الاتصال وإعادة المحاولة.'
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void loadAppData();
  }, [loadAppData]);

  const handleSelfieCompleted = (result: {
    record: AttendanceRecord;
    watermarkedDataUrl: string;
    watermarkedFile: File;
  }) => {
    setCameraSession(null);
    setRecords((prev) => [result.record, ...prev.filter((r) => r.id !== result.record.id)]);
    setDispatchPayload(result);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        labName={settings.labName}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onSyncTime={() => void clock.resyncNow()}
        syncingTime={clock.syncing}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {loading ? (
          <div className="space-y-6" aria-busy="true" aria-label="جاري تحميل نظام المختبر">
            <div className="h-36 rounded-xl bg-slate-200/80 animate-pulse" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
              <div className="lg:col-span-5 h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />
            </div>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="max-w-lg mx-auto bg-white border border-rose-200 rounded-xl p-6 text-center space-y-4"
          >
            <p className="text-base font-bold text-slate-900">تعذر الاتصال بخادم المختبر</p>
            <p className="text-sm text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadAppData()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'kiosk' && (
              <AttendanceKiosk
                clock={clock}
                employees={employees}
                records={records}
                settings={settings}
                onStartSelfieFlow={(employee, type) => setCameraSession({ employee, type })}
                onInspectRecord={(rec) => setInspectedRecord(rec)}
              />
            )}

            {activeTab === 'ledger' && (
              <AttendanceLedger
                records={records}
                todayBaghdadDate={clock.parts.baghdadDate}
                settings={settings}
                onInspectRecord={(rec) => setInspectedRecord(rec)}
              />
            )}

            {activeTab === 'admin' && (
              <ManagerPanel
                employees={employees}
                settings={settings}
                adminSetupRequired={adminSetupRequired}
                adminToken={adminToken}
                onAdminAuthenticated={(token) => {
                  setAdminToken(token);
                  setAdminSetupRequired(false);
                }}
                onAdminSignedOut={() => setAdminToken(null)}
                onEmployeeAdded={(emp) => setEmployees((prev) => [...prev, emp])}
                onEmployeeUpdated={(emp) =>
                  setEmployees((prev) => prev.map((e) => (e.id === emp.id ? emp : e)))
                }
                onSettingsUpdated={(updated) => setSettings(updated)}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>{settings.labName} — نظام الحضور والانصراف بتوقيت بغداد العالمي</p>
          <p>التوقيت المعتمد: Asia/Baghdad (UTC+3)</p>
        </div>
      </footer>

      {/* Immediate Front-Camera Selfie Capture Modal */}
      {cameraSession && (
        <SelfieCameraModal
          employee={cameraSession.employee}
          attendanceType={cameraSession.type}
          labName={settings.labName}
          clock={clock}
          onClose={() => setCameraSession(null)}
          onCompleted={handleSelfieCompleted}
        />
      )}

      {/* Watermarked Selfie Confirmation & Manager WhatsApp Dispatch Modal */}
      {dispatchPayload && (
        <WhatsAppDispatchModal
          record={dispatchPayload.record}
          watermarkedDataUrl={dispatchPayload.watermarkedDataUrl}
          watermarkedFile={dispatchPayload.watermarkedFile}
          labName={settings.labName}
          managerWhatsapp={settings.managerWhatsapp}
          onClose={() => setDispatchPayload(null)}
        />
      )}

      {/* Historical Photo Inspection Modal */}
      {inspectedRecord && (
        <PhotoPreviewModal
          record={inspectedRecord}
          labName={settings.labName}
          managerWhatsapp={settings.managerWhatsapp}
          onClose={() => setInspectedRecord(null)}
        />
      )}
    </div>
  );
}
