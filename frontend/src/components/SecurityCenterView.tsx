import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Cloud,
  Database,
  History,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  ActivityLogEntry,
  AuthUser,
  LoginHistoryEntry,
  SessionInfo,
  UserRole,
} from '../types/clinic';

interface SecurityCenterViewProps {
  user: AuthUser;
  token: string;
  onUserUpdated: (user: AuthUser) => void;
  sessionTimeoutMinutes?: number;
  onTimeoutChange?: (minutes: 15 | 30 | 60 | 120) => void;
}

type TabId = 'compliance' | 'sessions' | 'roles' | 'login_history' | 'activity_logs';

export const SecurityCenterView: React.FC<SecurityCenterViewProps> = ({
  user,
  token,
  onUserUpdated,
  sessionTimeoutMinutes = 30,
  onTimeoutChange,
}) => {
  const [activeTab, setActiveTab] = useState<TabId>('compliance');
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);
  const [roleMatrix, setRoleMatrix] = useState<
    Record<UserRole, { label: string; description: string; permissions: string[] }> | null
  >(null);
  const [toggling2FA, setToggling2FA] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Phase 21 Compliance & Encryption State
  const [policy, setPolicy] = useState<{
    sessionTimeoutMinutes: 15 | 30 | 60 | 120;
    e2eEncryption: string;
    databaseEncryption: string;
    fileEncryption: string;
    dailyBackupEnabled: boolean;
    cloudBackupEnabled: boolean;
    cloudBackupRegion: string;
    gdprDpoEmail: string;
    dpdpGrievanceOfficer: string;
  } | null>(null);
  const [cloudBackups, setCloudBackups] = useState<
    Array<{ id: string; type: string; target: string; sizeMb: number; status: string; createdAt: string }>
  >([]);
  const [complianceRequests, setComplianceRequests] = useState<
    Array<{
      id: string;
      framework: 'GDPR' | 'DPDP';
      requestType: string;
      subjectName: string;
      subjectEmail: string;
      status: string;
      createdAt: string;
    }>
  >([]);
  const [encryptInput, setEncryptInput] = useState('Patient Blood Report: HbA1c 5.4%');
  const [encryptResult, setEncryptResult] = useState<{
    iv: string;
    ciphertext: string;
    algorithm: string;
    decryptedVerified: boolean;
  } | null>(null);
  const [compFramework, setCompFramework] = useState<'GDPR' | 'DPDP'>('DPDP');
  const [compType, setCompType] = useState<'data_export' | 'erasure' | 'consent_withdrawal' | 'grievance'>('data_export');
  const [compName, setCompName] = useState('');
  const [compEmail, setCompEmail] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [sessRes, histRes, actRes, secRes] = await Promise.all([
        apiFetch<{ sessions: SessionInfo[] }>('/auth/sessions', { token }),
        apiFetch<{ history: LoginHistoryEntry[] }>('/auth/login-history', { token }),
        apiFetch<{ logs: ActivityLogEntry[] }>('/auth/activity-logs', { token }),
        apiFetch<{
          policy: NonNullable<typeof policy>;
          cloudBackups: typeof cloudBackups;
          complianceRequests: typeof complianceRequests;
        }>('/security/status', { token }),
      ]);
      setSessions(sessRes.sessions);
      setLoginHistory(histRes.history);
      setActivityLogs(actRes.logs);
      setPolicy(secRes.policy);
      setCloudBackups(secRes.cloudBackups);
      setComplianceRequests(secRes.complianceRequests);

      if (user.permissions.includes('roles:view')) {
        const rolesRes = await apiFetch<{
          roles: Record<UserRole, { label: string; description: string; permissions: string[] }>;
        }>('/auth/roles', { token });
        setRoleMatrix(rolesRes.roles);
      }
    } catch {
      // Handled gracefully
    }
  }, [token, user.permissions]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggle2FA = async () => {
    setToggling2FA(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/auth/2fa', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ enabled: !user.twoFactorEnabled }),
      });
      onUserUpdated(res.user);
      setStatusMsg(
        `Two-factor authentication ${res.user.twoFactorEnabled ? 'enabled' : 'disabled'}.`
      );
      loadData();
    } finally {
      setToggling2FA(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    await apiFetch(`/auth/sessions/${id}`, { method: 'DELETE', token });
    setStatusMsg('Session revoked.');
    loadData();
  };

  const handleRevokeOthers = async () => {
    const res = await apiFetch<{ revokedCount: number }>('/auth/sessions/revoke-others', {
      method: 'POST',
      token,
    });
    setStatusMsg(`Revoked ${res.revokedCount} other active session(s).`);
    loadData();
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-medium mb-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Role: {user.role.toUpperCase()}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Security, Sessions &amp; Access Control
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage optional 2FA, active sessions, role permissions, login history, and activity logs.
          </p>
        </div>

        {/* Optional 2FA Quick Card */}
        <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 flex items-center gap-4 shadow-2xs">
          <div>
            <div className="text-xs font-semibold text-slate-900">
              Two-Factor Auth (Optional)
            </div>
            <div className="text-[11px] text-slate-500">
              {user.twoFactorEnabled ? '6-digit OTP required at login' : 'Currently disabled'}
            </div>
          </div>
          <button
            type="button"
            disabled={toggling2FA}
            onClick={handleToggle2FA}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
              user.twoFactorEnabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {user.twoFactorEnabled ? 'Enabled' : 'Enable 2FA'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200/80 pb-2">
        {[
          { id: 'compliance', label: 'Encryption, Backups & GDPR/DPDP', icon: Lock },
          { id: 'sessions', label: 'Device & Session Tracking', icon: Laptop },
          { id: 'roles', label: 'Role-Based Access', icon: Shield },
          { id: 'login_history', label: 'Login History', icon: History },
          { id: 'activity_logs', label: 'Audit Logs', icon: Activity },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as TabId)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 0: Encryption, Session Timeout, Daily/Cloud Backups, GDPR & DPDP */}
      {activeTab === 'compliance' && policy && (
        <div className="space-y-6">
          {/* Encryption & Compliance Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-emerald-600" /> End-to-End Encryption
              </div>
              <div className="text-sm font-semibold text-slate-900">{policy.e2eEncryption}</div>
              <div className="text-[11px] text-emerald-700">Active on all API &amp; Portal traffic</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5 text-sky-600" /> Encrypted Database
              </div>
              <div className="text-sm font-semibold text-slate-900">{policy.databaseEncryption}</div>
              <div className="text-[11px] text-emerald-700">Row-Level Security Enforced</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-violet-600" /> File Encryption
              </div>
              <div className="text-sm font-semibold text-slate-900">{policy.fileEncryption}</div>
              <div className="text-[11px] text-slate-500">Medical reports &amp; scans encrypted</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-1 shadow-2xs">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> GDPR &amp; DPDP Ready
              </div>
              <div className="text-sm font-semibold text-slate-900">Compliant</div>
              <div className="text-[11px] text-slate-500">DPO: {policy.gdprDpoEmail}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Session Timeout & Backup Policy */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Session Timeout &amp; Cloud Backup Policy
                </h2>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch<{
                      cloudBackups: typeof cloudBackups;
                      message: string;
                    }>('/security/backup-now', { method: 'POST', token });
                    setCloudBackups(res.cloudBackups);
                    setStatusMsg(res.message);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                >
                  <Cloud className="h-3.5 w-3.5" /> Backup Now
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Idle Session Timeout (Active: {sessionTimeoutMinutes} min)
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {([15, 30, 60, 120] as const).map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={async () => {
                          onTimeoutChange?.(mins);
                          const res = await apiFetch<{ policy: NonNullable<typeof policy>; message: string }>(
                            '/security/policy',
                            {
                              method: 'PATCH',
                              token,
                              body: JSON.stringify({
                                sessionTimeoutMinutes: mins,
                                dailyBackupEnabled: policy.dailyBackupEnabled,
                                cloudBackupEnabled: policy.cloudBackupEnabled,
                              }),
                            }
                          );
                          setPolicy(res.policy);
                          setStatusMsg(res.message);
                        }}
                        className={`py-2 rounded-xl border font-medium cursor-pointer ${
                          policy.sessionTimeoutMinutes === mins
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {mins} min
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-slate-100 pt-2">
                  {cloudBackups.map((bk) => (
                    <div key={bk.id} className="py-2 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-slate-900">{bk.type}</div>
                        <div className="text-[11px] text-slate-500">
                          {bk.target} · {bk.sizeMb} MB
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                        {bk.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* AES-256-GCM Encryption Verifier & GDPR/DPDP Requests */}
            <div className="lg:col-span-6 space-y-5">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
                <h2 className="text-sm font-semibold text-slate-900">
                  Live AES-256-GCM File &amp; Payload Encryption Test
                </h2>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={encryptInput}
                    onChange={(e) => setEncryptInput(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await apiFetch<{
                        encrypted: { iv: string; ciphertext: string; algorithm: string };
                        decryptedVerified: boolean;
                      }>('/security/encrypt-test', {
                        method: 'POST',
                        token,
                        body: JSON.stringify({ sampleText: encryptInput }),
                      });
                      setEncryptResult({
                        ...res.encrypted,
                        decryptedVerified: res.decryptedVerified,
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                  >
                    Encrypt
                  </button>
                </div>
                {encryptResult && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] font-mono-code space-y-1 break-all">
                    <div className="text-emerald-700 font-semibold">
                      {encryptResult.algorithm} · Decryption Verified: {String(encryptResult.decryptedVerified)}
                    </div>
                    <div className="text-slate-500">IV: {encryptResult.iv}</div>
                    <div className="text-slate-700">Ciphertext: {encryptResult.ciphertext}</div>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs">
                <h2 className="text-sm font-semibold text-slate-900">
                  GDPR &amp; DPDP Data Subject Rights
                </h2>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiFetch<{
                      complianceRequests: typeof complianceRequests;
                      message: string;
                    }>('/security/compliance-request', {
                      method: 'POST',
                      token,
                      body: JSON.stringify({
                        framework: compFramework,
                        requestType: compType,
                        subjectName: compName,
                        subjectEmail: compEmail,
                      }),
                    });
                    setComplianceRequests(res.complianceRequests);
                    setCompName('');
                    setCompEmail('');
                    setStatusMsg(res.message);
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
                >
                  <select
                    value={compFramework}
                    onChange={(e) => setCompFramework(e.target.value as 'GDPR' | 'DPDP')}
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="DPDP">DPDP (India)</option>
                    <option value="GDPR">GDPR (EU)</option>
                  </select>
                  <select
                    value={compType}
                    onChange={(e) =>
                      setCompType(
                        e.target.value as
                          | 'data_export'
                          | 'erasure'
                          | 'consent_withdrawal'
                          | 'grievance'
                      )
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  >
                    <option value="data_export">Right to Access / Export</option>
                    <option value="erasure">Right to Erasure</option>
                    <option value="consent_withdrawal">Consent Withdrawal</option>
                    <option value="grievance">DPDP Grievance</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={compName}
                    onChange={(e) => setCompName(e.target.value)}
                    placeholder="Patient / Subject Name"
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  />
                  <input
                    type="email"
                    required
                    value={compEmail}
                    onChange={(e) => setCompEmail(e.target.value)}
                    placeholder="Subject Email"
                    className="rounded-xl border border-slate-200 px-3 py-2"
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 py-2 rounded-xl bg-emerald-600 text-white font-medium cursor-pointer"
                  >
                    Log Compliance Request
                  </button>
                </form>

                <div className="divide-y divide-slate-100 text-xs">
                  {complianceRequests.slice(0, 3).map((cr) => (
                    <div key={cr.id} className="py-2 flex items-center justify-between">
                      <span>
                        <strong>{cr.framework}</strong> · {cr.requestType.replace('_', ' ')} —{' '}
                        {cr.subjectName}
                      </span>
                      <span className="text-emerald-700 font-medium">{cr.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 1: Active Sessions */}
      {activeTab === 'sessions' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Active Sessions</h2>
              <p className="text-xs text-slate-500">
                Sessions with &ldquo;Remember Me&rdquo; stay active for 30 days; standard sessions expire in 24h.
              </p>
            </div>
            {sessions.length > 1 && (
              <button
                type="button"
                onClick={handleRevokeOthers}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 text-xs font-medium cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Revoke All Others</span>
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {sessions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No active sessions found.</div>
            ) : (
              sessions.map((s) => (
                <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="p-2 rounded-xl bg-slate-100 text-slate-600 shrink-0">
                      {s.deviceLabel.includes('iOS') || s.deviceLabel.includes('Android') ? (
                        <Smartphone className="h-4 w-4" />
                      ) : (
                        <Laptop className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {s.deviceLabel}
                        </span>
                        {s.isCurrent && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Current Session
                          </span>
                        )}
                        {s.rememberMe && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            30d Remember Me
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 font-mono-code">
                        IP: {s.ipAddress} · Last active {new Date(s.lastActiveAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  {!s.isCurrent && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(s.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      title="Revoke session"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Role & Permissions */}
      {activeTab === 'roles' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs">
            <h2 className="text-sm font-semibold text-slate-900 mb-1">
              Your Assigned Permissions ({user.role})
            </h2>
            <p className="text-xs text-slate-500 mb-3">
              Enforced on every Express API endpoint and UI module.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {user.permissions.map((perm) => (
                <span
                  key={perm}
                  className="font-mono-code text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/70"
                >
                  {perm}
                </span>
              ))}
            </div>
          </div>

          {roleMatrix && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(Object.keys(roleMatrix) as UserRole[]).map((roleKey) => {
                const def = roleMatrix[roleKey];
                return (
                  <div
                    key={roleKey}
                    className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900">{def.label}</span>
                      <span className="font-mono-code text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {def.permissions.length} perms
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{def.description}</p>
                    <div className="flex flex-wrap gap-1">
                      {def.permissions.map((p) => (
                        <span
                          key={p}
                          className="font-mono-code text-[10px] px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200/60"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Login History */}
      {activeTab === 'login_history' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Login History</h2>
            <p className="text-xs text-slate-500">
              {user.role === 'admin'
                ? 'Showing clinic-wide authentication attempts.'
                : 'Showing your recent sign-in attempts.'}
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {loginHistory.map((item) => (
              <div
                key={item.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-center gap-3">
                  {item.status === 'success' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : item.status === 'otp_required' ? (
                    <Clock className="h-4 w-4 text-amber-500 shrink-0" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-rose-500 shrink-0" />
                  )}
                  <div>
                    <div className="text-xs font-medium text-slate-900">
                      {item.email}{' '}
                      <span className="text-slate-400 font-normal">· {item.deviceLabel}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono-code">
                      IP: {item.ipAddress} · Method: {item.method}
                      {item.failureReason ? ` · ${item.failureReason}` : ''}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 font-mono-code">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Activity Logs */}
      {activeTab === 'activity_logs' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Activity &amp; Security Audit Logs</h2>
            <p className="text-xs text-slate-500">
              Immutable trail of authentication, role, and session events.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {activityLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-code text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {log.action}
                    </span>
                    <span className="text-xs font-medium text-slate-900">
                      {log.actorName} ({log.actorRole})
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{log.details}</p>
                </div>
                <span className="text-[11px] text-slate-400 font-mono-code shrink-0">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
