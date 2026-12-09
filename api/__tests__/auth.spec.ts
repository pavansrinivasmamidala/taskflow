import request from 'supertest';
import { parseCookies, signToken } from '../_src/auth';
import { createApp } from '../_src/app';
import { loadConfig } from '../_src/config';
import { MemoryStore } from '../_src/store/memory-store';
import { login, makeApp, testConfig } from './helpers';

describe('auth helpers and config', () => {
  it('parses cookies', () => {
    expect(parseCookies('a=1; tf_sbx=abc%20d; bad')).toEqual({ a: '1', tf_sbx: 'abc d' });
  });

  it('requires JWT_SECRET in production', () => {
    const cfg = loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv);
    expect(cfg.jwtSecret).toBeUndefined();
    expect(loadConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv).jwtSecret).toBeDefined();
  });

  it('answers with CONFIG_ERROR when the secret is missing', async () => {
    const app = createApp({
      config: { ...testConfig, jwtSecret: undefined, production: true },
      store: new MemoryStore(),
    });
    const res = await request(app).post('/api/auth/demo').send({ role: 'admin' }).expect(500);
    expect(res.body.error.code).toBe('CONFIG_ERROR');
    const health = await request(app).get('/api/health').expect(200);
    expect(health.body).toMatchObject({ jwtConfigured: false, persistent: false, production: true });
  });

  it('rejects expired tokens', async () => {
    const app = makeApp(new MemoryStore());
    const s = await login(app, 'member');
    const expired = signToken(
      testConfig,
      { sub: s.user.id, sbx: s.sandbox.id, role: 'member' },
      new Date(Date.now() - 1000),
    );
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${expired}`).expect(401);
    expect(res.body.error.message).toMatch(/expired/);
  });

  it('re-seeds a sandbox that the in-memory store lost', async () => {
    const first = new MemoryStore();
    const s = await login(makeApp(first), 'admin');
    const fresh = makeApp(new MemoryStore()); // a new serverless instance
    const res = await request(fresh).get('/api/projects').set('Authorization', `Bearer ${s.token}`).expect(200);
    expect(res.body).toHaveLength(3);
  });

  it('issues a fresh sandbox when the old one has expired', async () => {
    const store = new MemoryStore();
    let now = new Date('2026-12-01T00:00:00Z');
    const app = createApp({ config: testConfig, store, now: () => now });
    const s = await login(app, 'admin');
    now = new Date('2026-12-09T00:00:00Z');
    const again = await login(app, 'admin', s.cookie);
    expect(again.sandbox.id).not.toBe(s.sandbox.id);
  });
});
