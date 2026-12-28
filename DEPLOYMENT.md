# CuraOS — Production Deployment & Operations Guide

## 1. Production Folder Structure

```text
doctor/
├── package.json                          # Root workspace scripts (dev, build, typecheck)
├── README.md                             # Overview & local setup
├── DEPLOYMENT.md                         # Production checklists, backup, recovery & monitoring
├── backend/
│   ├── .env.example                      # Backend environment template
│   ├── package.json
│   ├── tsconfig.json
│   ├── dist/                             # Compiled Node.js production build
│   └── src/
│       ├── index.ts                      # Express entrypoint (Helmet, CORS, Rate Limiters, Routes)
│       ├── auth/                         # crypto.ts (scrypt + AES-256-GCM), rbac.ts, store.ts
│       ├── config/                       # env.ts (Zod), supabase.ts, db.ts
│       ├── middleware/                   # auth.ts (JWT/Session), security.ts (Helmet/CORS/Limits)
│       ├── routes/                       # 20 modular REST routers
│       └── services/                     # notifications.ts (WhatsApp Cloud API, SMS, Nodemailer SMTP)
├── frontend/
│   ├── .env.example                      # Frontend environment template
│   ├── index.html                        # SEO & Open Graph metadata
│   ├── vite.config.ts                    # Code-splitting & manualChunks config
│   ├── dist/                             # Static CDN-ready production bundle
│   └── src/
│       ├── App.tsx                       # React.lazy route-split shell, idle timeout, dark mode
│       ├── index.css                     # Tailwind v4 + Light/Dark theme tokens
│       ├── data/landingData.ts           # Public clinic website configuration
│       ├── lib/                          # api.ts, supabase.ts, indiaSupport.ts (i18n + Offline Sync)
│       ├── types/clinic.ts               # Shared TypeScript domain types
│       └── components/                   # Modular CRM, Portal & Landing components
└── supabase/
    └── migrations/                       # 0001 through 0024 SQL migrations (PostgreSQL + RLS)
```

---

## 2. Environment Variables

### Backend (`backend/.env`)
| Variable | Required | Description |
| :--- | :---: | :--- |
| `PORT` | Yes | API port (default `4000`) |
| `NODE_ENV` | Yes | `production` |
| `FRONTEND_URL` | Yes | Allowed CORS origin (e.g. `https://app.aureliadental.in`) |
| `SUPABASE_URL` | Yes | Supabase project URL (`ap-south-1` Mumbai recommended) |
| `SUPABASE_ANON_KEY` | Yes | Supabase anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key (server-side only) |
| `ENCRYPTION_MASTER_KEY` | Yes | 32+ character secret for AES-256-GCM file/payload encryption |
| `WHATSAPP_TOKEN` | Opt | Meta WhatsApp Cloud API permanent token |
| `WHATSAPP_PHONE_NUMBER_ID` | Opt | Meta WhatsApp Business phone number ID |
| `SMS_API_URL` / `SMS_API_KEY` | Opt | Fast2SMS / MSG91 / Twilio endpoint & key |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Opt | Nodemailer SMTP credentials (e.g. Gmail App Password) |

### Frontend (`frontend/.env`)
| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_API_URL` | Yes | Production API base URL (`https://api.aureliadental.in/api/v1`) |
| `VITE_SUPABASE_URL` | Yes | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Yes | Supabase anon public key |

---

## 3. Database Migration Checklist (Supabase PostgreSQL)
1. Create Supabase project in **Mumbai (`ap-south-1`)** for India healthcare data residency.
2. Apply SQL migrations in strict numerical order (`supabase/migrations/0001_phase1_core.sql` → `0024_final_relational_indexes.sql`).
3. Verify extensions `uuid-ossp` and `pgcrypto` are enabled.
4. Verify RLS is enabled on every tenant table (`clinics`, `clinic_members`, `patients`, `patient_profiles`, `crm_appointments`, `walkin_queue`, `prescriptions`, `invoices`, `enquiries`, `audit_logs`, `encrypted_medical_files`, `abdm_health_links`).
5. Confirm `idx_unique_active_appointment_slot` is active to prevent double-booking at the database layer.

---

## 4. Supabase Checklist
- [ ] Email/Password & OTP Auth enabled under Authentication → Providers.
- [ ] Site URL and Redirect URLs set to production domain.
- [ ] Storage bucket `patient-reports` created as **Private** (signed URLs only).
- [ ] Point-in-Time Recovery (PITR) enabled for production database.
- [ ] Service Role Key stored only in backend secrets, never exposed in `frontend/.env`.

---

## 5. Deployment Checklist
- [ ] Run `npm run typecheck && npm run build` with 0 errors.
- [ ] Deploy `backend/dist/index.js` on Node 20+ (Render / Railway / AWS ECS / Cloud Run) behind HTTPS/TLS 1.3.
- [ ] Deploy `frontend/dist/` to Vercel / Cloudflare Pages / Netlify with SPA fallback (`/* -> /index.html`).
- [ ] Verify `GET /api/v1/health` returns `status: "ok"` and `supabaseConfigured: true`.
- [ ] Test Login, OTP, Appointment Booking → Doctor Approval → WhatsApp/SMS/Email, Walk-in Bill, Rx PDF, and Patient Portal isolation.

---

## 6. Backup & Recovery Strategy
- **Daily Automated Backups:** PostgreSQL snapshots every 24h at 02:00 AM IST stored in `ap-south-1` with cross-region DR mirror in `ap-south-2` (Hyderabad).
- **Point-in-Time Recovery (PITR):** Continuous WAL archiving enabling 1-minute RPO recovery.
- **Recovery Drill:** Restore latest snapshot into a staging Supabase branch quarterly and verify `medical_records`, `prescriptions`, and `invoices` row counts.

---

## 7. Monitoring & Logging Recommendations
- **Uptime & Latency:** Monitor `GET /api/v1/health` every 60s (BetterStack / UptimeRobot).
- **Application Logs:** Stream `morgan('combined')` HTTP access logs and structured `[API Error]` logs to Datadog / Logtail / CloudWatch.
- **Security & Audit Trails:** Alert on spikes in `401`/`403` responses, rate-limit triggers (`429`), or failed `login_history` events.
