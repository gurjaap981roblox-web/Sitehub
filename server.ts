/**
 * SiteHub Full-Stack Server (local development, Render, or any long-running Node host).
 * On Vercel, api/index.ts serves the same app as a function and the CDN serves dist/.
 */

import express from 'express';
import path from 'path';
import { createApp } from './server/app.js';
import { getServerConfig } from './server/config.js';

async function startServer() {
  const app = createApp();
  const PORT = getServerConfig().port;

  if (process.env.NODE_ENV !== 'production') {
    // Vite dev middleware (imported lazily so production never loads Vite).
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/health') || req.path.startsWith('/s/')) {
        return next();
      }
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SiteHub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
