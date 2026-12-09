/**
 * Production build with build-time link overrides, so sibling URLs can be set per deployment
 * (for example in Vercel's environment variables) without hard-coding them in the source.
 *
 *   PORTFOLIO_URL=https://example.com npm run build
 *
 * Without PORTFOLIO_URL the default in src/environments/environment.ts is used.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { URL } from 'node:url';

const require = createRequire(import.meta.url);
const args = ['build', ...process.argv.slice(2)];

const portfolio = process.env.PORTFOLIO_URL?.trim();
if (portfolio) {
  const url = new URL(portfolio); // throws on a malformed value, failing the build loudly
  if (url.protocol !== 'https:') throw new Error(`PORTFOLIO_URL must use https: ${portfolio}`);
  const value = url.href.replace(/\/$/, '');
  console.log(`Portfolio link: ${value}`);
  args.push('--define', `TF_PORTFOLIO_URL=${JSON.stringify(value)}`);
}

const ng = require.resolve('@angular/cli/bin/ng.js');
const result = spawnSync(process.execPath, [ng, ...args], { stdio: 'inherit' });
process.exit(result.status ?? 1);
