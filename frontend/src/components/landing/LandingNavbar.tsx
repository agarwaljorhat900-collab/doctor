import React, { useState } from 'react';
import { Activity, Calendar, Lock, Menu, Moon, Phone, ShieldAlert, Sun, User, X } from 'lucide-react';
import { CLINIC_INFO } from '../../data/landingData';

interface LandingNavbarProps {
  onOpenStaffPortal: () => void;
  onOpenPatientPortal: () => void;
  onJumpToBooking: () => void;
}

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'About', href: '#about' },
  { label: 'Services', href: '#services' },
  { label: 'Gallery', href: '#gallery' },
  { label: 'Blogs', href: '#blogs' },
  { label: 'FAQs', href: '#faqs' },
  { label: 'Contact', href: '#contact' },
];

export const LandingNavbar: React.FC<LandingNavbarProps> = ({
  onOpenStaffPortal,
  onOpenPatientPortal,
  onJumpToBooking,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(
    () => document.documentElement.classList.contains('dark')
  );

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('curaos_theme', next ? 'dark' : 'light');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-200/70">
      {/* Top Emergency & Timings Strip */}
      <div className="bg-slate-900 text-white text-[11px] py-1.5 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 truncate">
            <ShieldAlert className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span className="truncate">
              24/7 Emergency:{' '}
              <a
                href={CLINIC_INFO.emergencyPhoneHref}
                className="font-semibold underline underline-offset-2 hover:text-emerald-300"
              >
                {CLINIC_INFO.emergencyPhoneDisplay}
              </a>
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-slate-300 shrink-0">
            <span>Mon–Sat: 09:30 AM – 08:30 PM</span>
            <span className="text-emerald-400 font-medium">● Doctor Available Today</span>
          </div>
        </div>
      </div>

      {/* Main Nav */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <a href="#home" className="flex items-center gap-2.5 shrink-0">
          <div className="h-8 w-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-xs">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <div className="font-display font-semibold text-sm tracking-tight text-slate-900 leading-none">
              Aurelia Health
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">Multi-Specialty Clinic</div>
          </div>
        </a>

        {/* Desktop Links */}
        <nav className="hidden lg:flex items-center gap-6 text-xs font-medium text-slate-600">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="hover:text-slate-900 transition"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <a
            href={CLINIC_INFO.phoneHref}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Phone className="h-3.5 w-3.5 text-emerald-600" />
            <span>Call Now</span>
          </a>

          <button
            type="button"
            onClick={onJumpToBooking}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition shadow-xs cursor-pointer"
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>Book Appointment</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-slate-900 cursor-pointer"
            aria-label="Toggle Light/Dark Mode"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenPatientPortal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition cursor-pointer"
          >
            <User className="h-3.5 w-3.5 text-emerald-600" />
            <span className="hidden sm:inline">Patient Portal</span>
          </button>

          <button
            type="button"
            onClick={onOpenStaffPortal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-xs font-medium hover:bg-emerald-100 transition cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Staff Login</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-100 bg-white px-4 py-4 space-y-2 animate-fade-up">
          <div className="grid grid-cols-2 gap-2">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-xl text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100"
              >
                {link.label}
              </a>
            ))}
          </div>
          <div className="pt-2 flex gap-2">
            <a
              href={CLINIC_INFO.phoneHref}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-800"
            >
              <Phone className="h-3.5 w-3.5 text-emerald-600" />
              Call Clinic
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onJumpToBooking();
              }}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium"
            >
              <Calendar className="h-3.5 w-3.5" />
              Book Now
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
