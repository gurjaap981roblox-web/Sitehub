/**
 * Vercel Function entry: serves /api/*, /s/:slug and /health with the SiteHub Express app.
 * The Vite frontend in dist/ is served by Vercel's CDN (see vercel.json).
 */

import { createApp } from '../server/app.js';

export default createApp();
