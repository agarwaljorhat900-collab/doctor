import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CalendarOff,
  CheckCircle2,
  ChevronDown,
  Clock,
  Facebook,
  FileBadge2,
  Globe,
  HeartPulse,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  PhoneCall,
  Play,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Stethoscope,
  Twitter,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import type { DoctorProfile } from '../../types/clinic';
import {
  BLOGS,
  CLINIC_INFO,
  CLINIC_TIMINGS,
  DOCTOR_AVAILABILITY,
  FAQS,
  GALLERY_ITEMS,
  SERVICES,
  SPECIALIZATIONS,
  TESTIMONIALS,
  TIME_SLOTS,
} from '../../data/landingData';
import { apiFetch } from '../../lib/api';
import { LandingNavbar } from './LandingNavbar';

interface LandingPageProps {
  onOpenStaffPortal: () => void;
  onOpenPatientPortal: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onOpenStaffPortal,
  onOpenPatientPortal,
}) => {
  // Booking form state
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [specialty, setSpecialty] = useState(SPECIALIZATIONS[0].title);
  const [preferredDate, setPreferredDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [preferredSlot, setPreferredSlot] = useState('10:00');
  const [liveSlots, setLiveSlots] = useState<
    Array<{ startTime: string; endTime: string; label: string }>
  >([]);
  const [slotsOpen, setSlotsOpen] = useState(true);
  const [slotsMessage, setSlotsMessage] = useState<string | null>(null);
  const [slotDuration, setSlotDuration] = useState<number>(20);
  const [visitType, setVisitType] = useState<'in_person' | 'video'>('in_person');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingResult, setBookingResult] = useState<{
    ref: string;
    message: string;
  } | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);

  // Gallery filter & modals
  const [galleryFilter, setGalleryFilter] = useState<string>('All');
  const [selectedBlog, setSelectedBlog] = useState<(typeof BLOGS)[number] | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [videoOpen, setVideoOpen] = useState(false);
  const [liveProfile, setLiveProfile] = useState<DoctorProfile | null>(null);

  useEffect(() => {
    apiFetch<{ profile: DoctorProfile }>('/doctor-profile')
      .then((res) => setLiveProfile(res.profile))
      .catch(() => {
        // Fallback to static data if backend is offline
      });
  }, []);

  useEffect(() => {
    if (!preferredDate) return;
    apiFetch<{
      isOpen: boolean;
      durationMinutes: number;
      slots: Array<{ startTime: string; endTime: string; label: string }>;
      reason?: string;
    }>(`/appointments/slots?date=${preferredDate}`)
      .then((res) => {
        setSlotsOpen(res.isOpen);
        setSlotDuration(res.durationMinutes);
        setLiveSlots(res.slots);
        setSlotsMessage(res.reason ?? null);
        if (res.slots[0]) {
          setPreferredSlot(res.slots[0].startTime);
        } else {
          setPreferredSlot('');
        }
      })
      .catch(() => {
        setSlotsOpen(true);
        setLiveSlots(
          TIME_SLOTS.map((t) => ({ startTime: t, endTime: t, label: t }))
        );
      });
  }, [preferredDate]);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactLoading, setContactLoading] = useState(false);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  const whatsappUrl = `https://wa.me/${CLINIC_INFO.whatsappNumber}?text=${encodeURIComponent(
    CLINIC_INFO.whatsappText
  )}`;

  const jumpToBooking = () => {
    document.getElementById('book-appointment')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError(null);
    setBookingResult(null);
    setBookingLoading(true);

    try {
      const res = await apiFetch<{
        appointment: { bookingId: string; status: string };
        message: string;
      }>('/appointments/book', {
        method: 'POST',
        body: JSON.stringify({
          patientName,
          patientPhone: phone,
          patientEmail: email,
          specialty,
          appointmentDate: preferredDate,
          startTime: preferredSlot,
          visitType,
          notes: bookingNotes,
        }),
      });
      setBookingResult({ ref: res.appointment.bookingId, message: res.message });
      setPatientName('');
      setPhone('');
      setEmail('');
      setBookingNotes('');
      // Refresh available slots immediately so booked slot disappears
      const refreshed = await apiFetch<{
        isOpen: boolean;
        slots: Array<{ startTime: string; endTime: string; label: string }>;
      }>(`/appointments/slots?date=${preferredDate}`);
      setLiveSlots(refreshed.slots);
      setPreferredSlot(refreshed.slots[0]?.startTime ?? '');
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'Unable to submit appointment. Please call us.'
      );
    } finally {
      setBookingLoading(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(null);
    setContactLoading(true);

    try {
      const res = await apiFetch<{ message: string; ticketId: string }>('/public/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          phone: contactPhone,
          subject: contactSubject,
          message: contactMessage,
        }),
      });
      setContactSuccess(`${res.message} (Ref: ${res.ticketId})`);
      setContactName('');
      setContactPhone('');
      setContactSubject('');
      setContactMessage('');
    } catch (err) {
      setContactError(
        err instanceof Error ? err.message : 'Unable to send message right now.'
      );
    } finally {
      setContactLoading(false);
    }
  };

  const galleryCategories = ['All', ...new Set(GALLERY_ITEMS.map((g) => g.category))];
  const visibleGallery =
    galleryFilter === 'All'
      ? GALLERY_ITEMS
      : GALLERY_ITEMS.filter((g) => g.category === galleryFilter);

  return (
    <div className="min-h-screen bg-[#FAFAFB] text-slate-900 pb-20 sm:pb-0">
      <LandingNavbar
        onOpenStaffPortal={onOpenStaffPortal}
        onOpenPatientPortal={onOpenPatientPortal}
        onJumpToBooking={jumpToBooking}
      />

      {/* 1. HOME / HERO */}
      <section id="home" className="relative overflow-hidden border-b border-slate-200/70 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 text-xs font-medium text-emerald-800">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Accepting In-Person &amp; Video Consultations Today</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight text-slate-900 leading-[1.12]">
              Modern, unhurried medical care built around your family.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
              Led by <strong>{CLINIC_INFO.doctorName}</strong>, Aurelia Health brings together
              Internal Medicine, Dentistry, Physiotherapy, Dermatology, Pediatrics, and
              Psychology under one calm, paperless roof.
            </p>

            {/* Primary CTAs: Book, WhatsApp, Call Now */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={jumpToBooking}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition shadow-sm cursor-pointer"
              >
                <Calendar className="h-4 w-4" />
                <span>Book Appointment</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition shadow-sm"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp Clinic</span>
              </a>

              <a
                href={CLINIC_INFO.phoneHref}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white border border-slate-200 text-slate-800 text-sm font-medium hover:bg-slate-50 transition"
              >
                <PhoneCall className="h-4 w-4 text-emerald-600" />
                <span>Call Now</span>
              </a>
            </div>

            {/* Trust Stats */}
            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100 max-w-lg">
              <div>
                <div className="text-xl sm:text-2xl font-semibold text-slate-900">15+ Yrs</div>
                <div className="text-xs text-slate-500">Clinical Excellence</div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-semibold text-slate-900">18,000+</div>
                <div className="text-xs text-slate-500">Patients Treated</div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-semibold text-slate-900">4.9 ★</div>
                <div className="text-xs text-slate-500">Verified Rating</div>
              </div>
            </div>
          </div>

          {/* Right Hero Card: Doctor Availability & Quick Emergency */}
          <div className="lg:col-span-5 space-y-4 animate-scale-in">
            <div className="rounded-3xl bg-[#FAFAFB] border border-slate-200/80 p-6 shadow-[0_12px_40px_rgb(0,0,0,0.04)] space-y-5">
              <div className="flex items-center gap-4">
                {liveProfile?.profilePictureUrl ? (
                  <img
                    src={liveProfile.profilePictureUrl}
                    alt={liveProfile.doctorName}
                    className="h-16 w-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Stethoscope className="h-8 w-8 text-emerald-400" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                    Chief Physician · {liveProfile?.experienceYears ?? 15}+ Yrs Exp
                  </span>
                  <h2 className="text-lg font-semibold text-slate-900 truncate">
                    {liveProfile?.doctorName ?? CLINIC_INFO.doctorName}
                  </h2>
                  <p className="text-xs text-slate-500 line-clamp-2">
                    {liveProfile?.qualification ?? CLINIC_INFO.credentials}
                  </p>
                </div>
              </div>

              {/* Fee, Languages & Video Intro Quick Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-medium text-slate-800">
                    Fee: {liveProfile?.currency ?? 'INR'} {liveProfile?.consultationFee ?? 800}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600">
                    {(liveProfile?.languagesSpoken ?? ['English', 'Hindi', 'Kannada'])
                      .slice(0, 3)
                      .join(', ')}
                  </span>
                </div>
                {liveProfile?.videoIntroUrl && (
                  <button
                    type="button"
                    onClick={() => setVideoOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition cursor-pointer"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>Video Intro</span>
                  </button>
                )}
              </div>

              <div className="rounded-2xl bg-white border border-slate-200/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-emerald-600" />
                    Today&apos;s Doctor Availability
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium">
                    Open Now
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['09:30 AM', '11:00 AM', '04:30 PM', '06:30 PM'].map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => {
                        setPreferredSlot(slot);
                        jumpToBooking();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-900 hover:text-white border border-slate-200 text-xs font-medium text-slate-700 transition cursor-pointer"
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-rose-50/80 border border-rose-200/80 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-rose-900">
                      24/7 Emergency Contact
                    </div>
                    <div className="text-xs text-rose-700">
                      {CLINIC_INFO.emergencyPhoneDisplay}
                    </div>
                  </div>
                </div>
                <a
                  href={CLINIC_INFO.emergencyPhoneHref}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 transition shrink-0"
                >
                  Emergency Call
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ABOUT DOCTOR & DOCTOR AVAILABILITY */}
      <section id="about" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-6 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
              <Award className="h-3.5 w-3.5 text-emerald-600" /> About the Doctor
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Evidence-based medicine with a deeply human touch.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              {CLINIC_INFO.doctorName} ({CLINIC_INFO.registrationNo}) completed his MD in
              Internal Medicine with advanced training in Preventive &amp; Metabolic Care. Before
              founding Aurelia Health, he led outpatient clinical teams across premier tertiary
              hospitals.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {[
                '20-minute unhurried consultations',
                'Digital Rx & lab tracking on WhatsApp',
                'Multi-specialty care coordination',
                'Transparent, itemized fee structure',
              ].map((point) => (
                <div
                  key={point}
                  className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200/70"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{point}</span>
                </div>
              ))}
            </div>

            {/* Live Certificates, Awards & Languages */}
            {liveProfile && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3">
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <FileBadge2 className="h-4 w-4 text-emerald-600" />
                    Board Certificates
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600">
                    {liveProfile.certificates.map((c) => (
                      <li key={c.id}>
                        <span className="font-medium text-slate-800">{c.title}</span> · {c.issuer} ({c.year})
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-amber-500" />
                    Awards &amp; Languages
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600">
                    {liveProfile.awards.map((a) => (
                      <li key={a.id}>
                        <span className="font-medium text-slate-800">{a.title}</span> ({a.year})
                      </li>
                    ))}
                  </ul>
                  <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Globe className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>Speaks: {liveProfile.languagesSpoken.join(', ')}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Weekly Doctor Availability Matrix */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Doctor Availability Schedule
                </h3>
                <p className="text-xs text-slate-500">
                  Tap any slot to pre-fill your appointment request
                </p>
              </div>
              <HeartPulse className="h-5 w-5 text-emerald-600" />
            </div>

            <div className="divide-y divide-slate-100">
              {DOCTOR_AVAILABILITY.map((row) => (
                <div
                  key={row.day}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <span className="text-xs font-semibold text-slate-800 w-16">{row.day}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {row.slots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        disabled={!row.available}
                        onClick={() => {
                          setPreferredSlot(slot);
                          jumpToBooking();
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition ${
                          row.available
                            ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-600 hover:text-white cursor-pointer'
                            : 'bg-slate-100 text-slate-500 cursor-default'
                        }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. SPECIALIZATION & SERVICES */}
      <section id="services" className="bg-white border-y border-slate-200/70 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Specializations */}
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Multi-Specialty Care
                </span>
                <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
                  Clinical Specializations
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md">
                Integrated departments working together so your diagnostics, therapy, and
                follow-ups stay seamless.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {SPECIALIZATIONS.map((spec) => (
                <div
                  key={spec.id}
                  className="rounded-2xl border border-slate-200/80 bg-[#FAFAFB] p-5 hover:bg-white hover:border-slate-300 transition space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                      {spec.highlight}
                    </span>
                    <Sparkles className="h-4 w-4 text-slate-400" />
                  </div>
                  <h3 className="text-base font-semibold text-slate-900">{spec.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{spec.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Services & Transparent Fees */}
          <div className="space-y-6">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Treatments &amp; Procedures
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
                Core Clinical Services
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {SERVICES.map((svc) => (
                <div
                  key={svc.title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 flex flex-col justify-between space-y-4 shadow-2xs"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{svc.title}</h3>
                      <span className="font-mono-code text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg">
                        {svc.fee}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{svc.desc}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                    <span>Duration: {svc.duration}</span>
                    <button
                      type="button"
                      onClick={jumpToBooking}
                      className="font-medium text-slate-900 hover:text-emerald-700 cursor-pointer"
                    >
                      Book →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. BOOK APPOINTMENT */}
      <section
        id="book-appointment"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16"
      >
        <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-10 lg:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-xl">
          <div className="lg:col-span-5 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-xs font-medium">
              <Calendar className="h-3.5 w-3.5" /> Instant Slot Confirmation
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
              Book your appointment in under 30 seconds.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Choose an in-clinic consultation or an encrypted HD video visit. Receive instant
              confirmation and WhatsApp directions.
            </p>
            <div className="space-y-2 pt-2 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>Zero prepayment required for standard OPD slots</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>Free rescheduling up to 2 hours prior</span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleBookAppointment}
            className="lg:col-span-7 bg-white text-slate-900 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            {bookingError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                {bookingError}
              </div>
            )}
            {bookingResult && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs text-amber-900 space-y-1">
                <div className="font-semibold">
                  Pending Doctor Approval · Booking ID: {bookingResult.ref}
                </div>
                <div>{bookingResult.message}</div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVisitType('in_person')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  visitType === 'in_person'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                <Stethoscope className="h-3.5 w-3.5" />
                In-Clinic Visit
              </button>
              <button
                type="button"
                onClick={() => setVisitType('video')}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium border transition cursor-pointer ${
                  visitType === 'video'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                Video Consult
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="Patient Full Name"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mobile / WhatsApp Number"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs focus:bg-white focus:border-emerald-500 focus:outline-none"
              >
                {SPECIALIZATIONS.map((s) => (
                  <option key={s.id} value={s.title}>
                    {s.title}
                  </option>
                ))}
              </select>
              <input
                type="date"
                required
                min={new Date().toISOString().split('T')[0]}
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Available Working-Hour Slots ({slotDuration} min each)</span>
                {!slotsOpen && <span className="text-rose-600 font-medium">Closed</span>}
              </div>
              {!slotsOpen || liveSlots.length === 0 ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 text-xs text-rose-600">
                  {slotsMessage || 'No available slots on this date. Please select another working day.'}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-36 overflow-y-auto p-0.5">
                  {liveSlots.map((slot) => (
                    <button
                      key={slot.startTime}
                      type="button"
                      onClick={() => setPreferredSlot(slot.startTime)}
                      className={`px-2 py-2 rounded-xl text-[11px] font-medium border transition cursor-pointer ${
                        preferredSlot === slot.startTime
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email for Confirmation (optional)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
              <input
                type="text"
                value={bookingNotes}
                onChange={(e) => setBookingNotes(e.target.value)}
                placeholder="Reason for visit or symptoms (optional)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={bookingLoading || !slotsOpen || !preferredSlot}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm py-3 px-4 transition cursor-pointer disabled:opacity-60"
            >
              <span>{bookingLoading ? 'Submitting Request...' : 'Request Appointment (Pending Approval)'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </section>

      {/* 5. GALLERY */}
      <section id="gallery" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Inside Our Clinic
            </span>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
              Facility &amp; Equipment Gallery
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {galleryCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setGalleryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  galleryFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(liveProfile?.clinicImages ?? visibleGallery.map((g) => ({ ...g, url: '' }))).map((item) => {
            const fallback = visibleGallery.find((g) => g.category === item.category) ?? visibleGallery[0];
            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs group"
              >
                {item.url ? (
                  <img
                    src={item.url}
                    alt={item.title}
                    className="h-40 w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                ) : (
                  <div
                    className={`h-40 bg-gradient-to-br ${fallback?.accent ?? 'from-slate-100 to-zinc-50'} flex items-center justify-center p-4`}
                  >
                    <span className="inline-block text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/80 text-slate-700">
                      {item.category}
                    </span>
                  </div>
                )}
                <div className="p-4 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                    {item.category}
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. TESTIMONIALS */}
      <section className="bg-white border-y border-slate-200/70 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Patient Stories
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Trusted by thousands of families
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {TESTIMONIALS.map((t) => (
              <div
                key={t.name}
                className="rounded-2xl border border-slate-200/80 bg-[#FAFAFB] p-6 space-y-4"
              >
                <div className="flex items-center gap-0.5 text-amber-500">
                  {Array.from({ length: t.rating }).map((_, idx) => (
                    <Star key={idx} className="h-4 w-4 fill-current" />
                  ))}
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  &ldquo;{t.quote}&rdquo;
                </p>
                <div className="pt-2 border-t border-slate-200/70">
                  <div className="text-xs font-semibold text-slate-900">{t.name}</div>
                  <div className="text-[11px] text-slate-500">{t.treatment}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. BLOGS & HEALTH GUIDES */}
      <section id="blogs" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
            Patient Education
          </span>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            Latest Health &amp; Wellness Blogs
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {BLOGS.map((post) => (
            <article
              key={post.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col justify-between space-y-4 shadow-2xs hover:border-slate-300 transition"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">
                    {post.category}
                  </span>
                  <span>{post.readTime}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 leading-snug">
                  {post.title}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">{post.excerpt}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBlog(post)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-900 hover:text-emerald-700 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Read Article</span>
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* 8. FAQs */}
      <section id="faqs" className="bg-white border-y border-slate-200/70 py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-6">
          <div className="text-center space-y-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Common Questions
            </span>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="space-y-2.5">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={faq.q}
                  className="rounded-2xl border border-slate-200/80 bg-[#FAFAFB] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between text-left text-sm font-medium text-slate-900 cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 9. CONTACT, GOOGLE MAP, CLINIC TIMINGS & EMERGENCY CONTACT */}
      <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left: Timings, Emergency, Address & Google Map */}
          <div className="lg:col-span-6 space-y-5">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                Visit or Reach Out
              </span>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
                Location, Timings &amp; Emergency Care
              </h2>
            </div>

            {/* Clinic Timings & Holiday Schedule */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                <Clock className="h-4 w-4 text-emerald-600" />
                Working Hours &amp; Holiday Schedule
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {(liveProfile?.workingHours ?? CLINIC_TIMINGS.map((t) => ({ ...t, isOpen: true }))).map((row) => (
                  <div key={row.day} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">{row.day}</span>
                    <span className="text-slate-500">
                      {row.morning} · {row.evening}
                    </span>
                  </div>
                ))}
              </div>
              {liveProfile && liveProfile.holidaySchedule.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1.5">
                  <div className="text-[11px] font-semibold text-rose-700 flex items-center gap-1.5">
                    <CalendarOff className="h-3.5 w-3.5" /> Upcoming Clinic Holidays
                  </div>
                  {liveProfile.holidaySchedule.map((h) => (
                    <div key={h.id} className="text-[11px] text-slate-600 flex justify-between gap-2">
                      <span className="font-medium text-slate-800">{h.date} · {h.title}</span>
                      <span className="text-slate-500 truncate">{h.note}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Direct Contact Grid: Phone, WhatsApp, Emergency, Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href={`tel:${(liveProfile?.contactPhone ?? CLINIC_INFO.phoneDisplay).replace(/\s+/g, '')}`}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3 hover:border-slate-300 transition shadow-2xs"
              >
                <span className="p-2.5 rounded-xl bg-slate-100 text-slate-700">
                  <Phone className="h-4 w-4 text-emerald-600" />
                </span>
                <div>
                  <div className="text-[11px] text-slate-500">Phone</div>
                  <div className="text-xs font-semibold text-slate-900">
                    {liveProfile?.contactPhone ?? CLINIC_INFO.phoneDisplay}
                  </div>
                </div>
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3 hover:border-emerald-300 transition shadow-2xs"
              >
                <span className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
                  <MessageCircle className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[11px] text-slate-500">WhatsApp</div>
                  <div className="text-xs font-semibold text-slate-900">
                    {liveProfile?.whatsappNumber ?? CLINIC_INFO.emergencyPhoneDisplay}
                  </div>
                </div>
              </a>

              <a
                href={`mailto:${liveProfile?.contactEmail ?? CLINIC_INFO.email}`}
                className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3 hover:border-slate-300 transition shadow-2xs"
              >
                <span className="p-2.5 rounded-xl bg-violet-50 text-violet-600">
                  <Mail className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">Email</div>
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {liveProfile?.contactEmail ?? CLINIC_INFO.email}
                  </div>
                </div>
              </a>

              <a
                href={liveProfile?.googleMapsUrl ?? CLINIC_INFO.mapsQueryUrl}
                target="_blank"
                rel="noreferrer"
                className="bg-white rounded-2xl border border-slate-200/80 p-4 flex items-center gap-3 hover:border-slate-300 transition shadow-2xs"
              >
                <span className="p-2.5 rounded-xl bg-sky-50 text-sky-600">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-[11px] text-slate-500">Get Directions</div>
                  <div className="text-xs font-semibold text-emerald-700">
                    Open Google Maps →
                  </div>
                </div>
              </a>
            </div>

            {/* Parking Information */}
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
              <div className="text-xs font-semibold text-slate-900">
                Parking &amp; Accessibility Information
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {liveProfile?.parkingInfo ??
                  'Complimentary basement patient parking (15 bays), wheelchair ramp, and direct elevator access to all consultation suites.'}
              </p>
            </div>

            {/* Address & Embedded Google Map */}
            <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
              <div className="p-4 flex items-start justify-between gap-3 border-b border-slate-100">
                <div className="flex items-start gap-2.5">
                  <MapPin className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <div className="text-xs text-slate-700">
                    {liveProfile?.clinicAddress ?? CLINIC_INFO.address}
                  </div>
                </div>
                <a
                  href={liveProfile?.googleMapsUrl ?? CLINIC_INFO.mapsQueryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-emerald-700 hover:underline shrink-0"
                >
                  Directions →
                </a>
              </div>
              <iframe
                title="Clinic Google Map"
                src={liveProfile?.googleMapsEmbedUrl ?? CLINIC_INFO.mapsEmbedUrl}
                className="w-full h-56 border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>

          {/* Right: Contact Form & Emergency Card */}
          <div className="lg:col-span-6 space-y-5">
            <div className="rounded-2xl bg-rose-50 border border-rose-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 text-rose-600 mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-rose-900">
                    24/7 Emergency Helpline
                  </h3>
                  <p className="text-xs text-rose-700 mt-0.5">
                    Immediate triage &amp; ambulance coordination: {CLINIC_INFO.emergencyPhoneDisplay}
                  </p>
                </div>
              </div>
              <a
                href={CLINIC_INFO.emergencyPhoneHref}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 transition shrink-0"
              >
                <Phone className="h-3.5 w-3.5" />
                Call Emergency
              </a>
            </div>

            <form
              onSubmit={handleContactSubmit}
              className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4 shadow-2xs"
            >
              <h3 className="text-base font-semibold text-slate-900">Send Us a Message</h3>

              {contactError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {contactError}
                </div>
              )}
              {contactSuccess && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                  {contactSuccess}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <input
                type="text"
                required
                value={contactSubject}
                onChange={(e) => setContactSubject(e.target.value)}
                placeholder="Subject (e.g., Health Check Package, Lab Report)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />

              <textarea
                rows={4}
                required
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="How can our medical team help you?"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />

              <button
                type="submit"
                disabled={contactLoading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm py-3 px-4 transition cursor-pointer disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                <span>{contactLoading ? 'Sending...' : 'Send Inquiry'}</span>
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* FOOTER + SOCIAL MEDIA */}
      <footer className="bg-white border-t border-slate-200/80 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-500 text-center sm:text-left">
            © {new Date().getFullYear()} {CLINIC_INFO.name} · Powered by{' '}
            <button
              type="button"
              onClick={onOpenStaffPortal}
              className="font-semibold text-slate-800 hover:underline cursor-pointer"
            >
              CuraOS Clinical CRM
            </button>
          </div>

          <div className="flex items-center gap-2">
            {[
              { label: 'Instagram', icon: Instagram, href: 'https://instagram.com' },
              { label: 'LinkedIn', icon: Linkedin, href: 'https://linkedin.com' },
              { label: 'YouTube', icon: Youtube, href: 'https://youtube.com' },
              { label: 'Twitter', icon: Twitter, href: 'https://x.com' },
              { label: 'Facebook', icon: Facebook, href: 'https://facebook.com' },
              { label: 'Email', icon: Mail, href: `mailto:${CLINIC_INFO.email}` },
            ].map((soc) => {
              const Icon = soc.icon;
              return (
                <a
                  key={soc.label}
                  href={soc.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={soc.label}
                  className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition"
                >
                  <Icon className="h-4 w-4" />
                </a>
              );
            })}
          </div>
        </div>
      </footer>

      {/* VIDEO INTRODUCTION MODAL */}
      {videoOpen && liveProfile?.videoIntroUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[2px]"
          onClick={() => setVideoOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-4 sm:p-5 space-y-3 shadow-2xl animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold text-slate-900">
                Video Introduction — {liveProfile.doctorName}
              </div>
              <button
                type="button"
                onClick={() => setVideoOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video rounded-xl overflow-hidden bg-slate-100">
              <iframe
                title="Doctor Video Introduction"
                src={liveProfile.videoIntroUrl}
                className="w-full h-full border-0"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}

      {/* BLOG READER MODAL */}
      {selectedBlog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]"
          onClick={() => setSelectedBlog(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                {selectedBlog.category}
              </span>
              <button
                type="button"
                onClick={() => setSelectedBlog(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="text-lg font-semibold text-slate-900">{selectedBlog.title}</h3>
            <p className="text-xs text-slate-500">
              {selectedBlog.date} · {selectedBlog.readTime}
            </p>
            <p className="text-sm text-slate-700 leading-relaxed">{selectedBlog.body}</p>
          </div>
        </div>
      )}

      {/* FLOATING WHATSAPP BUTTON */}
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed right-4 bottom-20 sm:bottom-6 z-40 h-12 w-12 sm:h-13 sm:w-13 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center justify-center transition-transform hover:scale-105"
      >
        <MessageCircle className="h-6 w-6" />
      </a>

      {/* STICKY MOBILE APPOINTMENT & CALL BAR */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2 flex items-center gap-2">
        <a
          href={CLINIC_INFO.phoneHref}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
        >
          <Phone className="h-3.5 w-3.5 text-emerald-600" />
          <span>Call Now</span>
        </a>
        <button
          type="button"
          onClick={jumpToBooking}
          className="flex-[1.5] inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-xs"
        >
          <Calendar className="h-3.5 w-3.5" />
          <span>Book Appointment</span>
        </button>
      </div>
    </div>
  );
};
