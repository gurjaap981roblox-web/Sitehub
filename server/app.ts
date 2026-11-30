/**
 * SiteHub Express application (API, published sites, health).
 * Shared by the long-running server (server.ts) and the Vercel function (api/index.ts).
 */

import express, { Express } from 'express';
import cookieParser from 'cookie-parser';
import { apiRouter } from './apiRouter.js';
import { getServerConfig, validateEnvironmentAtStartup } from './config.js';

let startupChecked = false;

export function createApp(): Express {
  const app = express();
  const config = getServerConfig();

  if (!startupChecked) {
    startupChecked = true;
    const validation = validateEnvironmentAtStartup();
    if (!validation.valid) {
      console.warn(`[SiteHub Auth Notice] Missing GitHub credentials: ${validation.missing.join(', ')}.`);
      console.warn('[SiteHub Auth Notice] GitHub OAuth stays disabled until these are set on the host.');
    }
    validation.warnings.forEach(w => console.warn(`[SiteHub Notice] ${w}`));
  }

  // Behind Vercel/Render proxies: trust the first hop so req.ip and req.secure are correct.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(cookieParser(config.sessionSecret));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Canonical GitHub OAuth redirect alias (/api/authgithub/callback -> /api/github/callback)
  app.get('/api/authgithub/callback', (req, res) => {
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.redirect(302, `/api/github/callback${query}`);
  });

  // Published sites
  app.get('/s/:slug', (req, res, next) => {
    req.url = `/s/${req.params.slug}`;
    apiRouter(req, res, next);
  });

  app.use('/api', apiRouter);

  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      app: config.appName,
      mode: config.appMode,
      githubConfigured: config.isGitHubConfigured,
      time: new Date().toISOString(),
    });
  });

  return app;
}
