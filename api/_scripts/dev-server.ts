/**
 * Local server that mirrors production routing: the Express API under /api and the built
 * Angular app as static files with an SPA fallback. Used by `npm run serve:prod` and Cypress.
 *   PORT=4300 npm run serve:prod
 * During development use `npm run dev` instead (ng serve + API with a proxy).
 */
import compression from 'compression';
import express from 'express';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createApp } from '../_src/app';

const port = Number(process.env['PORT'] ?? 3000);
const staticOnlyApi = process.argv.includes('--api-only');
const dist = resolve(__dirname, '../../dist/taskflow/browser');

const app = createApp();
if (!staticOnlyApi) {
  if (!existsSync(dist)) {
    console.error(`No build found at ${dist}. Run "npm run build" first, or start with --api-only.`);
    process.exit(1);
  }
  const server = express();
  // Vercel's edge compresses static files; do the same locally so measurements are comparable.
  server.use(compression());
  server.use(app);
  server.use(
    express.static(dist, {
      index: false,
      setHeaders: (res, path) => {
        if (/[\\/](main|chunk|polyfills|styles)-[^\\/]+\.(js|css)$/.test(path)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    }),
  );
  server.get(/^(?!\/api\/).*/, (_req, res) => res.sendFile(join(dist, 'index.html')));
  server.listen(port, () => console.log(`TaskFlow on http://localhost:${port}`));
} else {
  app.listen(port, () => console.log(`TaskFlow API on http://localhost:${port}/api`));
}
