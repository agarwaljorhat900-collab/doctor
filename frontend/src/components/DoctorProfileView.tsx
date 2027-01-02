import React, { useEffect, useState } from 'react';
import {
  Award,
  CalendarOff,
  CheckCircle2,
  Clock,
  FileBadge2,
  Globe,
  Image as ImageIcon,
  MapPin,
  Phone,
  Plus,
  QrCode,
  Save,
  Stethoscope,
  Trash2,
  Video,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { apiFetch } from '../lib/api';
import type { AuthUser, DoctorProfile } from '../types/clinic';

interface DoctorProfileViewProps {
  user: AuthUser;
  token: string;
}

export const DoctorProfileView: React.FC<DoctorProfileViewProps> = ({ user, token }) => {
  const [profile, setProfile] = useState<DoctorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [newLanguage, setNewLanguage] = useState('');
  const [newSpec, setNewSpec] = useState('');

  const canEdit =
    user.permissions.includes('clinical:write') ||
    user.permissions.includes('clinic:manage');

  useEffect(() => {
    apiFetch<{ profile: DoctorProfile }>('/doctor-profile', { token })
      .then((res) => setProfile(res.profile))
      .catch(() => setErrorMsg('Could not load doctor profile.'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !canEdit) return;
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);

    try {
      const res = await apiFetch<{ profile: DoctorProfile; message: string }>(
        '/doctor-profile',
        {
          method: 'PUT',
          token,
          body: JSON.stringify(profile),
        }
      );
      setProfile(res.profile);
      setStatusMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !profile) {
    return (
      <div className="py-12 text-center text-xs text-slate-500">
        Loading Doctor Profile...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <Stethoscope className="h-3.5 w-3.5" /> Phase 3 · Public &amp; CRM Profile
          </span>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Doctor Profile &amp; Clinic Showcase
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Changes published here sync directly to the public clinic website.
          </p>
        </div>

        {canEdit && (
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition shadow-xs cursor-pointer disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Publishing...' : 'Save & Publish Profile'}</span>
          </button>
        )}
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Identity, Photo & Video Intro */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900">Identity &amp; Fees</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Doctor Name
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={profile.doctorName}
                onChange={(e) => setProfile({ ...profile, doctorName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Experience (Years)
              </label>
              <input
                type="number"
                min={0}
                required
                disabled={!canEdit}
                value={profile.experienceYears}
                onChange={(e) =>
                  setProfile({ ...profile, experienceYears: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Qualification
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={profile.qualification}
                onChange={(e) => setProfile({ ...profile, qualification: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Consultation Fee ({profile.currency})
              </label>
              <input
                type="number"
                min={0}
                required
                disabled={!canEdit}
                value={profile.consultationFee}
                onChange={(e) =>
                  setProfile({ ...profile, consultationFee: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Follow-Up Fee ({profile.currency})
              </label>
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={profile.followUpFee ?? 300}
                onChange={(e) =>
                  setProfile({ ...profile, followUpFee: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Emergency Fee ({profile.currency})
              </label>
              <input
                type="number"
                min={0}
                disabled={!canEdit}
                value={profile.emergencyFee ?? 1200}
                onChange={(e) =>
                  setProfile({ ...profile, emergencyFee: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Fees Structure & Payment QR (UPI) */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <QrCode className="h-4 w-4 text-emerald-600" />
              <span>Payment QR (UPI) &amp; Fees Structure</span>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Fees Structure Summary
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={profile.procedureFeeNote ?? ''}
                onChange={(e) =>
                  setProfile({ ...profile, procedureFeeNote: e.target.value })
                }
                placeholder="e.g., Root Canal from ₹3,500 · Scaling ₹1,200"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
              <div className="sm:col-span-8 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Clinic UPI ID (for QR)
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={profile.upiId ?? ''}
                      onChange={(e) => setProfile({ ...profile, upiId: e.target.value })}
                      placeholder="e.g. clinic@okaxis"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono-code focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      UPI Payee Name
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={profile.upiPayeeName ?? ''}
                      onChange={(e) =>
                        setProfile({ ...profile, upiPayeeName: e.target.value })
                      }
                      placeholder="e.g. Dr. Mehta Clinic"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                      <span>Upload Custom QR Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setProfile((prev) =>
                                prev ? { ...prev, upiQrImageUrl: reader.result as string } : prev
                              );
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    {profile.upiQrImageUrl && (
                      <button
                        type="button"
                        onClick={() => setProfile({ ...profile, upiQrImageUrl: '' })}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-medium cursor-pointer"
                      >
                        Remove QR Image
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="sm:col-span-4 flex flex-col items-center p-2 bg-white rounded-xl border border-slate-200">
                {profile.upiQrImageUrl ? (
                  <img
                    src={profile.upiQrImageUrl}
                    alt="Clinic UPI QR"
                    className="h-20 w-20 object-contain rounded"
                  />
                ) : profile.upiId ? (
                  <QRCodeSVG
                    value={`upi://pay?pa=${encodeURIComponent(
                      profile.upiId
                    )}&pn=${encodeURIComponent(
                      profile.upiPayeeName || profile.doctorName
                    )}&am=${profile.consultationFee}&cu=INR`}
                    size={76}
                  />
                ) : (
                  <div className="h-[76px] w-[76px] flex items-center justify-center text-center text-[10px] text-slate-400">
                    Set UPI ID or upload QR
                  </div>
                )}
                <span className="text-[10px] text-slate-500 mt-1">
                  {profile.upiQrImageUrl ? 'Custom QR Image' : 'Live Payment QR'}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Clinical Bio
            </label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={profile.bio}
              onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs leading-relaxed focus:bg-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {/* Languages & Specializations */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <Globe className="h-3.5 w-3.5 text-emerald-600" /> Languages Spoken
              </label>
              <div className="flex flex-wrap gap-1.5">
                {profile.languagesSpoken.map((lang) => (
                  <span
                    key={lang}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-xs text-slate-800"
                  >
                    {lang}
                    {canEdit && profile.languagesSpoken.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            languagesSpoken: profile.languagesSpoken.filter((l) => l !== lang),
                          })
                        }
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {canEdit && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newLanguage}
                    onChange={(e) => setNewLanguage(e.target.value)}
                    placeholder="Add language..."
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newLanguage.trim()) return;
                      setProfile({
                        ...profile,
                        languagesSpoken: [...profile.languagesSpoken, newLanguage.trim()],
                      });
                      setNewLanguage('');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <Stethoscope className="h-3.5 w-3.5 text-emerald-600" /> Specializations
              </label>
              <div className="flex flex-wrap gap-1.5">
                {profile.specializations.map((spec) => (
                  <span
                    key={spec}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-xs text-emerald-800"
                  >
                    {spec}
                    {canEdit && profile.specializations.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            specializations: profile.specializations.filter((s) => s !== spec),
                          })
                        }
                        className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {canEdit && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newSpec}
                    onChange={(e) => setNewSpec(e.target.value)}
                    placeholder="Add specialization..."
                    className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newSpec.trim()) return;
                      setProfile({
                        ...profile,
                        specializations: [...profile.specializations, newSpec.trim()],
                      });
                      setNewSpec('');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Profile Picture & Video Introduction */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Video className="h-4 w-4 text-emerald-600" /> Profile Picture &amp; Video Intro
          </h2>

          <div className="flex items-center gap-4">
            <img
              src={profile.profilePictureUrl}
              alt={profile.doctorName}
              className="h-20 w-20 rounded-2xl object-cover border border-slate-200 shrink-0"
            />
            <div className="flex-1 space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Profile Picture URL
              </label>
              <input
                type="url"
                required
                disabled={!canEdit}
                value={profile.profilePictureUrl}
                onChange={(e) =>
                  setProfile({ ...profile, profilePictureUrl: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <label className="block text-xs font-medium text-slate-700">
              Video Introduction Embed URL (YouTube / Vimeo)
            </label>
            <input
              type="url"
              required
              disabled={!canEdit}
              value={profile.videoIntroUrl}
              onChange={(e) => setProfile({ ...profile, videoIntroUrl: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs focus:bg-white focus:outline-none"
            />
            <div className="rounded-xl overflow-hidden border border-slate-200 aspect-video bg-slate-100">
              <iframe
                title="Doctor Video Introduction Preview"
                src={profile.videoIntroUrl}
                className="w-full h-full border-0"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      </div>

      {/* Certificates & Awards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <FileBadge2 className="h-4 w-4 text-emerald-600" /> Certificates
            </h2>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    certificates: [
                      ...profile.certificates,
                      {
                        id: crypto.randomUUID(),
                        title: 'New Medical Certification',
                        issuer: 'Issuing Board',
                        year: '2026',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {profile.certificates.map((cert, idx) => (
              <div
                key={cert.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
              >
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cert.title}
                  onChange={(e) => {
                    const next = [...profile.certificates];
                    next[idx] = { ...cert, title: e.target.value };
                    setProfile({ ...profile, certificates: next });
                  }}
                  className="sm:col-span-6 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cert.issuer}
                  onChange={(e) => {
                    const next = [...profile.certificates];
                    next[idx] = { ...cert, issuer: e.target.value };
                    setProfile({ ...profile, certificates: next });
                  }}
                  className="sm:col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="sm:col-span-2 flex items-center gap-1">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={cert.year}
                    onChange={(e) => {
                      const next = [...profile.certificates];
                      next[idx] = { ...cert, year: e.target.value };
                      setProfile({ ...profile, certificates: next });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          certificates: profile.certificates.filter((c) => c.id !== cert.id),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-500" /> Awards &amp; Honors
            </h2>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    awards: [
                      ...profile.awards,
                      {
                        id: crypto.randomUUID(),
                        title: 'Clinical Excellence Award',
                        organization: 'Medical Association',
                        year: '2026',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {profile.awards.map((award, idx) => (
              <div
                key={award.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
              >
                <input
                  type="text"
                  disabled={!canEdit}
                  value={award.title}
                  onChange={(e) => {
                    const next = [...profile.awards];
                    next[idx] = { ...award, title: e.target.value };
                    setProfile({ ...profile, awards: next });
                  }}
                  className="sm:col-span-6 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  value={award.organization}
                  onChange={(e) => {
                    const next = [...profile.awards];
                    next[idx] = { ...award, organization: e.target.value };
                    setProfile({ ...profile, awards: next });
                  }}
                  className="sm:col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="sm:col-span-2 flex items-center gap-1">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={award.year}
                    onChange={(e) => {
                      const next = [...profile.awards];
                      next[idx] = { ...award, year: e.target.value };
                      setProfile({ ...profile, awards: next });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          awards: profile.awards.filter((a) => a.id !== award.id),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Working Hours & Holiday Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Clock className="h-4 w-4 text-emerald-600" /> Working Hours
          </h2>
          <div className="divide-y divide-slate-100">
            {profile.workingHours.map((wh, idx) => (
              <div
                key={wh.day}
                className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
              >
                <div className="sm:col-span-3 flex items-center gap-2 font-medium text-slate-800">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={wh.isOpen}
                    onChange={(e) => {
                      const next = [...profile.workingHours];
                      next[idx] = { ...wh, isOpen: e.target.checked };
                      setProfile({ ...profile, workingHours: next });
                    }}
                  />
                  <span>{wh.day}</span>
                </div>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={wh.morning}
                  onChange={(e) => {
                    const next = [...profile.workingHours];
                    next[idx] = { ...wh, morning: e.target.value };
                    setProfile({ ...profile, workingHours: next });
                  }}
                  className="sm:col-span-4 rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  value={wh.evening}
                  onChange={(e) => {
                    const next = [...profile.workingHours];
                    next[idx] = { ...wh, evening: e.target.value };
                    setProfile({ ...profile, workingHours: next });
                  }}
                  className="sm:col-span-5 rounded-lg border border-slate-200 px-2.5 py-1.5"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <CalendarOff className="h-4 w-4 text-rose-500" /> Holiday Schedule
            </h2>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    holidaySchedule: [
                      ...profile.holidaySchedule,
                      {
                        id: crypto.randomUUID(),
                        date: '2027-08-15',
                        title: 'Public Holiday',
                        note: 'Emergency on-call only',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Holiday
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {profile.holidaySchedule.map((hol, idx) => (
              <div
                key={hol.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={hol.date}
                    onChange={(e) => {
                      const next = [...profile.holidaySchedule];
                      next[idx] = { ...hol, date: e.target.value };
                      setProfile({ ...profile, holidaySchedule: next });
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={hol.title}
                    onChange={(e) => {
                      const next = [...profile.holidaySchedule];
                      next[idx] = { ...hol, title: e.target.value };
                      setProfile({ ...profile, holidaySchedule: next });
                    }}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          holidaySchedule: profile.holidaySchedule.filter((h) => h.id !== hol.id),
                        })
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={hol.note}
                  onChange={(e) => {
                    const next = [...profile.holidaySchedule];
                    next[idx] = { ...hol, note: e.target.value };
                    setProfile({ ...profile, holidaySchedule: next });
                  }}
                  placeholder="Availability note..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Clinic Address, Google Maps, Emergency Number & Clinic Images */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-600" /> Address, Maps &amp; Emergency
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Clinic Address
            </label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={profile.clinicAddress}
              onChange={(e) => setProfile({ ...profile, clinicAddress: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Emergency Number
            </label>
            <div className="relative">
              <Phone className="h-3.5 w-3.5 text-rose-500 absolute left-3 top-2.5" />
              <input
                type="text"
                required
                disabled={!canEdit}
                value={profile.emergencyNumber}
                onChange={(e) => setProfile({ ...profile, emergencyNumber: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-8 pr-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Google Maps Directions URL
            </label>
            <input
              type="url"
              required
              disabled={!canEdit}
              value={profile.googleMapsUrl}
              onChange={(e) => setProfile({ ...profile, googleMapsUrl: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Clinic Phone
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={profile.contactPhone}
                onChange={(e) => setProfile({ ...profile, contactPhone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                WhatsApp Number
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={profile.whatsappNumber}
                onChange={(e) => setProfile({ ...profile, whatsappNumber: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Clinic Email
            </label>
            <input
              type="email"
              disabled={!canEdit}
              value={profile.contactEmail}
              onChange={(e) => setProfile({ ...profile, contactEmail: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Parking &amp; Accessibility Info
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={profile.parkingInfo}
              onChange={(e) => setProfile({ ...profile, parkingInfo: e.target.value })}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-emerald-600" /> Clinic Images
            </h2>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  setProfile({
                    ...profile,
                    clinicImages: [
                      ...profile.clinicImages,
                      {
                        id: crypto.randomUUID(),
                        title: 'Treatment Room',
                        category: 'Consultation',
                        url: 'https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?auto=format&fit=crop&w=800&q=80',
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add Image
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {profile.clinicImages.map((img, idx) => (
              <div
                key={img.id}
                className="rounded-xl border border-slate-200/80 overflow-hidden bg-slate-50"
              >
                <img src={img.url} alt={img.title} className="h-28 w-full object-cover" />
                <div className="p-2.5 space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={img.title}
                      onChange={(e) => {
                        const next = [...profile.clinicImages];
                        next[idx] = { ...img, title: e.target.value };
                        setProfile({ ...profile, clinicImages: next });
                      }}
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
                    />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            clinicImages: profile.clinicImages.filter((c) => c.id !== img.id),
                          })
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    disabled={!canEdit}
                    value={img.url}
                    onChange={(e) => {
                      const next = [...profile.clinicImages];
                      next[idx] = { ...img, url: e.target.value };
                      setProfile({ ...profile, clinicImages: next });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
};
