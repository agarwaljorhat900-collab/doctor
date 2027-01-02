import { Suspense, lazy, useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { CommandPalette } from './components/CommandPalette';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardSkeleton } from './components/UiPrimitives';
import { apiFetch, checkApiHealth } from './lib/api';
import { supabase } from './lib/supabase';
import type { AppLanguage } from './lib/indiaSupport';
import type { AuthUser, Clinic, NavSectionId } from './types/clinic';

// Route-level code splitting for fast initial load across mobile & desktop
const LandingPage = lazy(() =>
  import('./components/landing/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const AuthOnboarding = lazy(() =>
  import('./components/AuthOnboarding').then((m) => ({ default: m.AuthOnboarding }))
);
const PatientPortalView = lazy(() =>
  import('./components/PatientPortalView').then((m) => ({ default: m.PatientPortalView }))
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView }))
);
const DoctorPortalView = lazy(() =>
  import('./components/DoctorPortalView').then((m) => ({ default: m.DoctorPortalView }))
);
const ReceptionistDashboardView = lazy(() =>
  import('./components/ReceptionistDashboardView').then((m) => ({
    default: m.ReceptionistDashboardView,
  }))
);
const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const DoctorProfileView = lazy(() =>
  import('./components/DoctorProfileView').then((m) => ({ default: m.DoctorProfileView }))
);
const PatientsView = lazy(() =>
  import('./components/PatientsView').then((m) => ({ default: m.PatientsView }))
);
const AppointmentsView = lazy(() =>
  import('./components/AppointmentsView').then((m) => ({ default: m.AppointmentsView }))
);
const CalendarView = lazy(() =>
  import('./components/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const WalkInQueueView = lazy(() =>
  import('./components/WalkInQueueView').then((m) => ({ default: m.WalkInQueueView }))
);
const EnquiriesView = lazy(() =>
  import('./components/EnquiriesView').then((m) => ({ default: m.EnquiriesView }))
);
const PrescriptionsView = lazy(() =>
  import('./components/PrescriptionsView').then((m) => ({ default: m.PrescriptionsView }))
);
const PharmacyView = lazy(() =>
  import('./components/PharmacyView').then((m) => ({ default: m.PharmacyView }))
);
const LaboratoryView = lazy(() =>
  import('./components/LaboratoryView').then((m) => ({ default: m.LaboratoryView }))
);
const BillingView = lazy(() =>
  import('./components/BillingView').then((m) => ({ default: m.BillingView }))
);
const RecycleBinView = lazy(() =>
  import('./components/RecycleBinView').then((m) => ({ default: m.RecycleBinView }))
);
const ReportsView = lazy(() =>
  import('./components/ReportsView').then((m) => ({ default: m.ReportsView }))
);
const WhatsAppAutomationView = lazy(() =>
  import('./components/WhatsAppAutomationView').then((m) => ({
    default: m.WhatsAppAutomationView,
  }))
);
const SmsAutomationView = lazy(() =>
  import('./components/SmsAutomationView').then((m) => ({ default: m.SmsAutomationView }))
);
const EmailAutomationView = lazy(() =>
  import('./components/EmailAutomationView').then((m) => ({ default: m.EmailAutomationView }))
);
const CrmAutomationView = lazy(() =>
  import('./components/CrmAutomationView').then((m) => ({ default: m.CrmAutomationView }))
);
const IndiaComplianceView = lazy(() =>
  import('./components/IndiaComplianceView').then((m) => ({ default: m.IndiaComplianceView }))
);
const FutureLabsView = lazy(() =>
  import('./components/FutureLabsView').then((m) => ({ default: m.FutureLabsView }))
);
const SecurityCenterView = lazy(() =>
  import('./components/SecurityCenterView').then((m) => ({ default: m.SecurityCenterView }))
);

interface SessionState {
  user: AuthUser;
  clinic: Clinic;
  token: string;
}

const ViewLoader = () => <DashboardSkeleton />;

export function App() {
  const [session, setSession] = useState<SessionState | null>(null);
  const [showStaffAuth, setShowStaffAuth] = useState(() => {
    const h = window.location.hash;
    return h.includes('type=recovery') || h.includes('type=invite') || h.includes('access_token=');
  });
  const [showPatientPortal, setShowPatientPortal] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [commandOpen, setCommandOpen] = useState(false);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState<15 | 30 | 60 | 120>(30);
  const [language, setLanguage] = useState<AppLanguage>('en');
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [darkMode, setDarkMode] = useState<boolean>(
    () => localStorage.getItem('curaos_theme') === 'dark'
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('curaos_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setShowStaffAuth(true);
      }
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;

    checkApiHealth().then((res) => {
      if (active) setApiOnline(Boolean(res?.status === 'ok'));
    });

    const savedToken =
      localStorage.getItem('curaos_session_token') ||
      sessionStorage.getItem('curaos_session_token');

    if (!savedToken) {
      setRestoring(false);
      return;
    }

    apiFetch<{ user: AuthUser }>('/auth/me', { token: savedToken })
      .then((res) => {
        if (!active) return;
        setSession({
          user: res.user,
          token: savedToken,
          clinic: {
            id: '11111111-1111-1111-1111-111111111111',
            name: 'Aurelia Dental Studio',
            slug: 'aurelia-dental',
            specialty: 'dentist',
            city: 'Bengaluru',
            timezone: 'Asia/Kolkata',
            currency: 'INR',
            role: res.user.role,
          },
        });
      })
      .catch(() => {
        localStorage.removeItem('curaos_session_token');
        sessionStorage.removeItem('curaos_session_token');
      })
      .finally(() => {
        if (active) setRestoring(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Enforce configurable idle Session Timeout when authenticated
  useEffect(() => {
    if (!session) return;
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        localStorage.removeItem('curaos_session_token');
        sessionStorage.removeItem('curaos_session_token');
        setSession(null);
        setShowStaffAuth(true);
      }, sessionTimeoutMinutes * 60_000);
    };

    const events = ['mousemove', 'keydown', 'click', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, resetTimer));
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [session, sessionTimeoutMinutes]);

  if (restoring) {
    return (
      <div className="min-h-screen bg-[#FAFAFB] flex items-center justify-center text-xs text-slate-500">
        Loading Aurelia Dental Studio...
      </div>
    );
  }

  if (!session) {
    if (showPatientPortal) {
      return (
        <ErrorBoundary>
          <Suspense fallback={<ViewLoader />}>
            <PatientPortalView onBackToWebsite={() => setShowPatientPortal(false)} />
          </Suspense>
        </ErrorBoundary>
      );
    }
    if (showStaffAuth) {
      return (
        <ErrorBoundary>
          <Suspense fallback={<ViewLoader />}>
            <AuthOnboarding
              onAuthenticated={(auth) => {
                setSession(auth);
                setShowStaffAuth(false);
                if (auth.user.role === 'receptionist') setActiveSection('reception_desk');
                else if (auth.user.role === 'admin') setActiveSection('admin_console');
                else if (auth.user.role === 'doctor') setActiveSection('overview');
                else if (auth.user.role === 'assistant') setActiveSection('schedule');
                else setActiveSection('overview');
              }}
              onBackToWebsite={() => setShowStaffAuth(false)}
            />
          </Suspense>
        </ErrorBoundary>
      );
    }
    return (
      <Suspense fallback={<ViewLoader />}>
        <LandingPage
          onOpenStaffPortal={() => setShowStaffAuth(true)}
          onOpenPatientPortal={() => setShowPatientPortal(true)}
        />
      </Suspense>
    );
  }

  const handleSignOut = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', token: session.token });
    } catch {
      // Ignore if offline
    }
    localStorage.removeItem('curaos_session_token');
    sessionStorage.removeItem('curaos_session_token');
    setSession(null);
    setShowStaffAuth(false);
    setActiveSection('overview');
  };

  return (
    <>
      <AppShell
        clinic={session.clinic}
        user={session.user}
        activeSection={activeSection}
        onNavigate={setActiveSection}
        onOpenCommandPalette={() => setCommandOpen(true)}
        onSignOut={handleSignOut}
        apiOnline={apiOnline}
        language={language}
        onLanguageChange={setLanguage}
        isOnline={isOnline}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      >
        <ErrorBoundary>
          <Suspense fallback={<ViewLoader />}>
          {activeSection === 'overview' ? (
            <DashboardView
              clinic={session.clinic}
              user={session.user}
              token={session.token}
              onNavigate={setActiveSection}
            />
          ) : activeSection === 'doctor_portal' ? (
            <DoctorPortalView
              user={session.user}
              token={session.token}
              onNavigate={setActiveSection}
            />
          ) : activeSection === 'reception_desk' ? (
            <ReceptionistDashboardView token={session.token} onNavigate={setActiveSection} />
          ) : activeSection === 'admin_console' ? (
            <AdminDashboardView token={session.token} />
          ) : activeSection === 'doctor_profile' ? (
            <DoctorProfileView user={session.user} token={session.token} />
          ) : activeSection === 'patients' ? (
            <PatientsView
              user={session.user}
              token={session.token}
              specialty={session.clinic.specialty}
            />
          ) : activeSection === 'schedule' ? (
            <AppointmentsView user={session.user} token={session.token} />
          ) : activeSection === 'calendar' ? (
            <CalendarView user={session.user} token={session.token} />
          ) : activeSection === 'walkin_queue' ? (
            <WalkInQueueView user={session.user} token={session.token} />
          ) : activeSection === 'enquiries' ? (
            <EnquiriesView token={session.token} />
          ) : activeSection === 'prescriptions' ? (
            <PrescriptionsView
              user={session.user}
              token={session.token}
              specialty={session.clinic.specialty}
            />
          ) : activeSection === 'pharmacy' ? (
            <PharmacyView token={session.token} />
          ) : activeSection === 'laboratory' ? (
            <LaboratoryView token={session.token} />
          ) : activeSection === 'billing' ? (
            <BillingView user={session.user} token={session.token} />
          ) : activeSection === 'recycle_bin' ? (
            <RecycleBinView user={session.user} token={session.token} />
          ) : activeSection === 'reports' ? (
            <ReportsView token={session.token} />
          ) : activeSection === 'automations' ? (
            <WhatsAppAutomationView user={session.user} token={session.token} />
          ) : activeSection === 'sms' ? (
            <SmsAutomationView user={session.user} token={session.token} />
          ) : activeSection === 'email' ? (
            <EmailAutomationView user={session.user} token={session.token} />
          ) : activeSection === 'crm_automation' ? (
            <CrmAutomationView user={session.user} token={session.token} />
          ) : activeSection === 'india_abdm' ? (
            <IndiaComplianceView
              token={session.token}
              language={language}
              onLanguageChange={setLanguage}
            />
          ) : activeSection === 'future_labs' ? (
            <FutureLabsView token={session.token} />
          ) : (
            <SecurityCenterView
              user={session.user}
              token={session.token}
              onUserUpdated={(updatedUser) =>
                setSession((prev) => (prev ? { ...prev, user: updatedUser } : prev))
              }
              sessionTimeoutMinutes={sessionTimeoutMinutes}
              onTimeoutChange={setSessionTimeoutMinutes}
            />
          )}
          </Suspense>
        </ErrorBoundary>
      </AppShell>

      <CommandPalette
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={setActiveSection}
      />
    </>
  );
}

export default App;
