import type { Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { ApiConfig } from './config';
import { forbidden, HttpError, unauthenticated } from './errors';
import type { TaskflowService } from './service';
import type { Member, Role, SandboxInfo } from './types';

export const SANDBOX_COOKIE = 'tf_sbx';

export interface TokenPayload {
  sub: string;
  sbx: string;
  role: Role;
}

export interface AuthContext {
  sandbox: SandboxInfo;
  member: Member;
}

export function auth(res: Response): AuthContext {
  const ctx = res.locals['auth'] as AuthContext | undefined;
  if (!ctx) throw unauthenticated();
  return ctx;
}

export function requireSecret(config: ApiConfig): string {
  if (!config.jwtSecret) {
    throw new HttpError(500, 'CONFIG_ERROR', 'The server is missing JWT_SECRET. Set it in the hosting environment.');
  }
  return config.jwtSecret;
}

export function signToken(config: ApiConfig, payload: TokenPayload, expiresAt: Date): string {
  const expSeconds = Math.floor(expiresAt.getTime() / 1000);
  return jwt.sign({ ...payload, exp: expSeconds }, requireSecret(config), { algorithm: 'HS256' });
}

export function verifyToken(config: ApiConfig, token: string): TokenPayload {
  try {
    const decoded = jwt.verify(token, requireSecret(config), { algorithms: ['HS256'] });
    if (typeof decoded === 'string' || !decoded.sub || typeof decoded['sbx'] !== 'string')
      throw new Error('bad payload');
    return { sub: decoded.sub, sbx: decoded['sbx'] as string, role: decoded['role'] as Role };
  } catch (err) {
    if (err instanceof HttpError) throw err;
    const expired = err instanceof jwt.TokenExpiredError;
    throw unauthenticated(
      expired ? 'Your demo session expired. Sign in again for a fresh sandbox.' : 'Sign in to continue.',
    );
  }
}

/** The sandbox cookie keeps a visitor's sandbox across sign-outs and role switches. */
export function readSandboxCookie(config: ApiConfig, req: Request): string | undefined {
  const raw = parseCookies(req.headers.cookie)[SANDBOX_COOKIE];
  if (!raw) return undefined;
  try {
    const decoded = jwt.verify(raw, requireSecret(config), { algorithms: ['HS256'] });
    return typeof decoded === 'object' && typeof decoded['sbx'] === 'string' ? (decoded['sbx'] as string) : undefined;
  } catch {
    return undefined;
  }
}

export function writeSandboxCookie(config: ApiConfig, res: Response, sandbox: SandboxInfo): void {
  const expiresAt = new Date(sandbox.expiresAt);
  const value = jwt.sign({ sbx: sandbox.id, exp: Math.floor(expiresAt.getTime() / 1000) }, requireSecret(config), {
    algorithm: 'HS256',
  });
  res.cookie(SANDBOX_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.production,
    path: '/api',
    expires: expiresAt,
  });
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq < 1) continue;
    const key = part.slice(0, eq).trim();
    try {
      out[key] = decodeURIComponent(part.slice(eq + 1).trim());
    } catch {
      // ignore malformed cookie values
    }
  }
  return out;
}

export function requireAuth(config: ApiConfig, service: TaskflowService): RequestHandler {
  return async (req, res, next) => {
    const header = req.headers.authorization ?? '';
    const match = /^Bearer (.+)$/i.exec(header);
    if (!match) throw unauthenticated();
    const payload = verifyToken(config, match[1]!);
    let sandbox = await service.store.getSandbox(payload.sbx);
    if (!sandbox) {
      // The in-memory store loses sandboxes when a serverless instance is recycled.
      // Re-seed under the same id so the token keeps working (edits are lost, as the banner says).
      sandbox = await service.seedSandbox(payload.sbx);
    } else if (new Date(sandbox.expiresAt) <= new Date()) {
      throw unauthenticated('Your demo sandbox expired. Sign in again for a fresh one.');
    }
    const member = await service.store.getMember(sandbox.id, payload.sub);
    if (!member) throw unauthenticated('Your account is no longer part of this workspace.');
    res.locals['auth'] = { sandbox, member } satisfies AuthContext;
    next();
  };
}

export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (auth(res).member.role !== 'admin') throw forbidden('Only admins can do that.');
  next();
};
