import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  ChevronDown,
  CreditCard,
  FileText,
  Globe,
  Inbox,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Stethoscope,
  Sun,
  Ticket,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  SPECIALTIES,
  type AuthUser,
  type Clinic,
  type NavSectionId,
  type Permission,
  type SpecialtyId,
} from '../types/clinic';
import {
  LANGUAGE_LABELS,
  UI_TRANSLATIONS,
  type AppLanguage,
} from '../lib/indiaSupport';

interface AppShellProps {
  clinic: Clinic;
  user: AuthUser;
  activeSection: NavSectionId;
  onNavigate: (section: NavSectionId) => void;
  onChangeSpecialty: (specialty: SpecialtyId) => void;
  onOpenCommandPalette: () => void;
  onSignOut: () => void;
  apiOnline: boolean | null;
  language: AppLanguage;
  onLanguageChange: (lang: AppLanguage) => void;
  isOnline: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  children: React.ReactNode;
}

const NAV_GROUPS: Array<{
  group: string;
  items: Array<{
    id: NavSectionId;
    label: string;
    requiredPermission?: Permission;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}> = [
  {
    group: 'Clinical',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'doctor_portal', label: 'Doctor Portal', requiredPermission: 'clinical:write', icon: Stethoscope },
      { id: 'reception_desk', label: 'Reception Desk', requiredPermission: 'appointments:read', icon: UserCheck },
      { id: 'schedule', label: 'Appointments', requiredPermission: 'appointments:read', icon: Calendar },
      { id: 'calendar', label: 'Calendar', requiredPermission: 'appointments:read', icon: Calendar },
      { id: 'walkin_queue', label: 'Walk-In Queue', requiredPermission: 'appointments:read', icon: Ticket },
      { id: 'patients', label: 'Patients', requiredPermission: 'patients:read', icon: Users },
      { id: 'prescriptions', label: 'Prescriptions', requiredPermission: 'clinical:write', icon: FileText },
      { id: 'billing', label: 'Billing & GST', requiredPermission: 'billing:read', icon: CreditCard },
    ],
  },
  {
    group: 'Communication',
    items: [
      { id: 'enquiries', label: 'Enquiries', requiredPermission: 'patients:read', icon: Inbox },
      { id: 'automations', label: 'WhatsApp', requiredPermission: 'patients:read', icon: MessageSquare },
      { id: 'sms', label: 'SMS', requiredPermission: 'patients:read', icon: Smartphone },
      { id: 'email', label: 'Email', requiredPermission: 'patients:read', icon: Mail },
      { id: 'crm_automation', label: 'Auto Workflows', requiredPermission: 'clinical:write', icon: Zap },
    ],
  },
  {
    group: 'Practice',
    items: [
      { id: 'admin_console', label: 'Admin Console', requiredPermission: 'clinic:manage', icon: ShieldCheck },
      { id: 'doctor_profile', label: 'Doctor Profile', icon: Stethoscope },
      { id: 'reports', label: 'Reports', requiredPermission: 'patients:read', icon: BarChart3 },
      { id: 'india_abdm', label: 'India / ABDM', icon: Globe },
      { id: 'future_labs', label: 'AI & Telehealth', icon: Sparkles },
      { id: 'security', label: 'Security & Roles', icon: Settings },
    ],
  },
];

const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export const AppShell: React.FC<AppShellProps> = ({
  clinic,
  user,
  activeSection,
  onNavigate,
  onChangeSpecialty,
  onOpenCommandPalette,
  onSignOut,
  apiOnline,
  language,
  onLanguageChange,
  isOnline,
  darkMode,
  onToggleDarkMode,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [specialtyMenuOpen, setSpecialtyMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const specialtyConfig = SPECIALTIES[clinic.specialty];
  const t = UI_TRANSLATIONS[language];

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-slate-900 flex">
      {/* Desktop & Tablet Sidebar */}
      <aside className="hidden md:flex md:w-60 lg:w-64 flex-col fixed inset-y-0 left-0 bg-white border-r border-slate-200/80 z-30">
        {/* Brand & Clinic Switcher */}
        <div className="p-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5 px-1 mb-3">
            <div className="h-7 w-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-xs">
              <Activity className="h-4 w-4" />
            </div>
            <span className="font-display font-semibold text-sm tracking-tight text-slate-900">
              CuraOS
            </span>
            <span className="ml-auto text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
              v1.0
            </span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setSpecialtyMenuOpen((v) => !v)}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100/80 border border-slate-200/70 text-left transition cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {clinic.name}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {specialtyConfig.shortLabel}
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </button>

            {specialtyMenuOpen && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl border border-slate-200 shadow-lg p-1.5 z-50 animate-scale-in">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Switch Specialty Mode
                </div>
                {(Object.keys(SPECIALTIES) as SpecialtyId[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      onChangeSpecialty(key);
                      setSpecialtyMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      clinic.specialty === key
                        ? 'bg-slate-900 text-white font-medium'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {SPECIALTIES[key].shortLabel}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Grouped Navigation Links (Clean, no P1/P2 clutter) */}
        <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
          {NAV_GROUPS.map((grp) => {
            const assistantAllowed: NavSectionId[] = ['calendar', 'schedule', 'walkin_queue'];
            const visible = grp.items.filter((item) => {
              if (user.role === 'assistant') {
                return assistantAllowed.includes(item.id);
              }
              return (
                !item.requiredPermission ||
                user.permissions.includes(item.requiredPermission)
              );
            });
            if (visible.length === 0) return null;
            return (
              <div key={grp.group} className="space-y-1">
                <div className="px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {grp.group}
                </div>
                {visible.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white font-medium shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-100">
          <div className="flex items-center gap-2.5 px-2 py-2 rounded-xl bg-slate-50/70">
            <div className="h-8 w-8 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-semibold shrink-0">
              {user.fullName
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.fullName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">{clinic.role}</div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-60 lg:pl-64 flex flex-col min-w-0 pb-20 md:pb-0">
        {/* Sticky Top Bar */}
        <header className="sticky top-0 z-20 bg-[#FAFAFB]/85 backdrop-blur-md border-b border-slate-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 -ml-2 rounded-xl text-slate-600 hover:bg-slate-200/60 cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200/90 text-xs text-slate-500 hover:border-slate-300 hover:text-slate-700 transition shadow-2xs w-44 sm:w-64 lg:w-80 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{t.searchPlaceholder}</span>
                <kbd className="hidden sm:inline-block ml-auto text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                  ⌘K
                </kbd>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200/80 text-[11px] text-slate-700">
                <Globe className="h-3 w-3 text-emerald-600" />
                <select
                  value={language}
                  onChange={(e) => onLanguageChange(e.target.value as AppLanguage)}
                  className="bg-transparent focus:outline-none cursor-pointer"
                  aria-label="Select Language"
                >
                  {(Object.keys(LANGUAGE_LABELS) as AppLanguage[]).map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_LABELS[code]}
                    </option>
                  ))}
                </select>
              </div>

              <div
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-slate-200/80 text-[11px] text-slate-600"
                title="Express API & Network connectivity"
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    !isOnline
                      ? 'bg-rose-500'
                      : apiOnline === true
                      ? 'bg-emerald-500'
                      : apiOnline === false
                      ? 'bg-amber-500'
                      : 'bg-slate-300'
                  }`}
                />
                <span>{!isOnline ? t.offlineMode : apiOnline ? t.apiConnected : 'Local Preview'}</span>
              </div>

              <button
                type="button"
                onClick={onToggleDarkMode}
                className="p-2 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:text-slate-900 hover:border-slate-300 transition cursor-pointer"
                aria-label="Toggle Dark Mode"
                title={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="p-2 rounded-xl bg-white border border-slate-200/80 text-slate-600 hover:text-slate-900 hover:border-slate-300 transition cursor-pointer relative"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl border border-slate-200 shadow-xl p-3 space-y-2 z-50 animate-scale-in text-xs">
                    <div className="font-semibold text-slate-900 px-1">Quick Shortcuts</div>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('schedule');
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-900 transition cursor-pointer"
                    >
                      <div className="font-semibold">Appointments &amp; Approvals</div>
                      <div className="text-[11px] text-slate-500">Review bookings &amp; send WhatsApp/Gmail/SMS</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('walkin_queue');
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-emerald-50/80 hover:bg-emerald-100/80 text-emerald-900 transition cursor-pointer"
                    >
                      <div className="font-semibold">Live Walk-In Queue</div>
                      <div className="text-[11px] opacity-80">View waiting room tokens &amp; collect bills</div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl flex flex-col p-4 z-10">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                  <Activity className="h-4 w-4" />
                </div>
                <span className="font-display font-semibold text-sm">CuraOS</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="py-3 space-y-1 flex-1 overflow-y-auto">
              {NAV_ITEMS.filter(
                (item) =>
                  !item.requiredPermission ||
                  user.permissions.includes(item.requiredPermission)
              ).map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm ${
                      active ? 'bg-slate-900 text-white font-medium' : 'text-slate-700'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/80 px-2 py-1.5 flex items-center justify-around">
        {NAV_ITEMS.filter(
          (item) =>
            !item.requiredPermission ||
            user.permissions.includes(item.requiredPermission)
        )
          .slice(0, 5)
          .map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-medium transition ${
                active ? 'text-slate-900' : 'text-slate-400'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-emerald-600' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
