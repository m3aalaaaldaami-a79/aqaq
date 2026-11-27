import { RefreshCw } from 'lucide-react';

export type AppTab = 'kiosk' | 'ledger' | 'admin';

interface TopBarProps {
  labName: string;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onSyncTime: () => void;
  syncingTime: boolean;
}

const NAV_ITEMS: { id: AppTab; label: string }[] = [
  { id: 'kiosk', label: 'بوابة التسجيل' },
  { id: 'ledger', label: 'سجل الدوام' },
  { id: 'admin', label: 'إدارة المختبر' },
];

export function TopBar({
  labName,
  activeTab,
  onSelectTab,
  onSyncTime,
  syncingTime,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('kiosk')}
          className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 hover:text-teal-700 transition-colors whitespace-nowrap shrink-0 truncate max-w-[245px] sm:max-w-none cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 rounded"
        >
          {labName}
        </button>

        {/* Zone 2: Clean Single-Line Text Navigation */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-700 ${
                  isActive
                    ? 'border-teal-700 text-teal-800 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onSyncTime}
            disabled={syncingTime}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 shrink-0 ${syncingTime ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span className="sm:hidden">{syncingTime ? 'مزامنة...' : 'مزامنة'}</span>
            <span className="hidden sm:inline">
              {syncingTime ? 'جاري المزامنة' : 'مزامنة بغداد'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Compact Navigation Bar (stays well within 15% sticky height budget) */}
      <nav
        aria-label="تنقل الجوال"
        className="flex md:hidden items-center justify-around border-t border-slate-100 px-2 bg-white"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex-1 py-2.5 text-xs font-medium text-center border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-teal-700 text-teal-800 font-semibold'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
