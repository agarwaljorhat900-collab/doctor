import { Router } from 'express';
import { env } from '../config/env.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'curaos-api',
    version: '1.0.0',
    phase: 1,
    supabaseConfigured: env.isSupabaseConfigured,
    timestamp: new Date().toISOString(),
  });
});
