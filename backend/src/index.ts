import express from 'express';
import morgan from 'morgan';
import { env } from './config/env.js';
import { apiRateLimiter, authRateLimiter, corsMiddleware, securityHelmet } from './middleware/security.js';
import { appointmentsRouter } from './routes/appointments.js';
import { authRouter } from './routes/auth.js';
import { billingRouter } from './routes/billing.js';
import { clinicsRouter } from './routes/clinics.js';
import { crmAutomationRouter } from './routes/crmAutomation.js';
import { doctorPortalRouter } from './routes/doctorPortal.js';
import { doctorProfileRouter } from './routes/doctorProfile.js';
import { emailRouter } from './routes/email.js';
import { enquiriesRouter } from './routes/enquiries.js';
import { futureLabsRouter } from './routes/futureLabs.js';
import { healthRouter } from './routes/health.js';
import { indiaRouter } from './routes/india.js';
import { laboratoryRouter } from './routes/laboratory.js';
import { patientPortalRouter } from './routes/patientPortal.js';
import { patientsRouter } from './routes/patients.js';
import { pharmacyRouter } from './routes/pharmacy.js';
import { prescriptionsRouter } from './routes/prescriptions.js';
import { publicRouter } from './routes/public.js';
import { reportsRouter } from './routes/reports.js';
import { securityComplianceRouter } from './routes/securityCompliance.js';
import { smsRouter } from './routes/sms.js';
import { walkinQueueRouter } from './routes/walkinQueue.js';
import { whatsappRouter } from './routes/whatsapp.js';

const app = express();

app.set('trust proxy', 1);

app.use(corsMiddleware);
app.options("*", corsMiddleware);

app.use(securityHelmet);

app.use(express.json({ limit: '10mb' }));
app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/api', apiRateLimiter);

app.use('/api/v1/health', healthRouter);
app.use('/api/v1/public', publicRouter);
app.use('/api/v1/doctor-profile', doctorProfileRouter);
app.use('/api/v1/doctor-portal', doctorPortalRouter);
app.use('/api/v1/appointments', appointmentsRouter);
app.use('/api/v1/patients', patientsRouter);
app.use('/api/v1/walkin-queue', walkinQueueRouter);
app.use('/api/v1/whatsapp', whatsappRouter);
app.use('/api/v1/sms', smsRouter);
app.use('/api/v1/email', emailRouter);
app.use('/api/v1/prescriptions', prescriptionsRouter);
app.use('/api/v1/pharmacy', pharmacyRouter);
app.use('/api/v1/laboratory', laboratoryRouter);
app.use('/api/v1/billing', billingRouter);
app.use('/api/v1/reports', reportsRouter);
app.use('/api/v1/patient-portal', patientPortalRouter);
app.use('/api/v1/enquiries', enquiriesRouter);
app.use('/api/v1/crm-automation', crmAutomationRouter);
app.use('/api/v1/security', securityComplianceRouter);
app.use('/api/v1/india', indiaRouter);
app.use('/api/v1/future-labs', futureLabsRouter);
app.use('/api/v1/auth/login', authRateLimiter);
app.use('/api/v1/auth/request-otp', authRateLimiter);
app.use('/api/v1/auth/verify-otp', authRateLimiter);
app.use('/api/v1/auth/forgot-password', authRateLimiter);
app.use('/api/v1/auth/reset-password', authRateLimiter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/clinics', clinicsRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('[API Error]', err);
    res.status(500).json({
      error: env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
    });
  }
);

app.listen(env.PORT, () => {
  console.log(
    `[CuraOS API] running on http://localhost:${env.PORT} (${env.NODE_ENV}, supabase=${env.isSupabaseConfigured ? 'connected' : 'demo-fallback'})`
  );
});
