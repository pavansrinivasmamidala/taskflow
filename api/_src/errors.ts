import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';

export type ErrorCode =
  'VALIDATION_ERROR' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'CONFIG_ERROR' | 'INTERNAL';

export interface ErrorDetail {
  path: string;
  message: string;
}

/** Every error response has this shape: `{ error: { code, message, details? } }`. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string; details?: ErrorDetail[] };
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: ErrorDetail[]) =>
  new HttpError(400, 'VALIDATION_ERROR', message, details);
export const unauthenticated = (message = 'Sign in to continue.') => new HttpError(401, 'UNAUTHENTICATED', message);
export const forbidden = (message = 'You do not have permission to do that.') =>
  new HttpError(403, 'FORBIDDEN', message);
export const notFound = (what: string) => new HttpError(404, 'NOT_FOUND', `${what} not found.`);
export const conflict = (message: string, details?: ErrorDetail[]) => new HttpError(409, 'CONFLICT', message, details);

export function zodDetails(err: ZodError): ErrorDetail[] {
  return err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new HttpError(404, 'NOT_FOUND', `No route for ${req.method} ${req.path}.`));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  let httpErr: HttpError;
  if (err instanceof HttpError) {
    httpErr = err;
  } else if (err instanceof ZodError) {
    httpErr = badRequest('The request is invalid.', zodDetails(err));
  } else if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
    httpErr = badRequest('The request body is not valid JSON.');
  } else if (err && typeof err === 'object' && 'code' in err && err.code === '23505') {
    // Postgres unique violation that slipped past the service-level checks.
    httpErr = conflict('That value is already in use.');
  } else {
    console.error('[api] unhandled error', err);
    httpErr = new HttpError(500, 'INTERNAL', 'Something went wrong on our side. Please try again.');
  }
  const body: ErrorBody = {
    error: {
      code: httpErr.code,
      message: httpErr.message,
      ...(httpErr.details?.length ? { details: httpErr.details } : {}),
    },
  };
  res.status(httpErr.status).json(body);
};
