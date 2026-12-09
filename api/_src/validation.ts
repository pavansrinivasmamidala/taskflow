import type { RequestHandler } from 'express';
import { z } from 'zod';
import { badRequest, zodDetails } from './errors';
import { COLUMN_CATEGORIES, PRIORITIES, ROLES } from './types';

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD.')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Enter a real date.');

const id = z.string().trim().min(1).max(64);
const title = z.string().trim().min(1, 'Title is required.').max(120, 'Keep the title under 120 characters.');
const label = z.string().trim().min(1).max(24);
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #0B6E63.');

export const demoLoginSchema = z.object({ role: z.enum(ROLES as [string, ...string[]]) });

export const projectCreateSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(60),
  description: z.string().trim().max(500).default(''),
  color: hexColor.optional(),
});
export const projectUpdateSchema = projectCreateSchema.partial().strict();

export const columnCreateSchema = z.object({
  name: z.string().trim().min(1, 'Column name is required.').max(40),
  category: z.enum(COLUMN_CATEGORIES as [string, ...string[]]).default('in_progress'),
});
export const columnUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    category: z.enum(COLUMN_CATEGORIES as [string, ...string[]]),
    position: z.number().int().min(0),
  })
  .partial()
  .strict();

const taskFields = {
  title,
  description: z.string().trim().max(4000).default(''),
  assigneeId: id.nullable().default(null),
  priority: z.enum(PRIORITIES as [string, ...string[]]).default('medium'),
  labels: z.array(label).max(8, 'Use at most 8 labels.').default([]),
  startDate: dateOnly.nullable().default(null),
  dueDate: dateOnly.nullable().default(null),
};

const startBeforeDue = (v: { startDate?: string | null; dueDate?: string | null }) =>
  !v.startDate || !v.dueDate || v.startDate <= v.dueDate;
const startBeforeDueIssue = { message: 'Start date must be on or before the due date.', path: ['startDate'] };

export const taskCreateSchema = z
  .object({ ...taskFields, projectId: id, columnId: id.optional() })
  .strict()
  .refine(startBeforeDue, startBeforeDueIssue);

export const taskUpdateSchema = z
  .object({
    title,
    description: z.string().trim().max(4000),
    assigneeId: id.nullable(),
    priority: z.enum(PRIORITIES as [string, ...string[]]),
    labels: z.array(label).max(8, 'Use at most 8 labels.'),
    startDate: dateOnly.nullable(),
    dueDate: dateOnly.nullable(),
  })
  .partial()
  .strict();

export const taskMoveSchema = z.object({ columnId: id, position: z.number().int().min(0) }).strict();

export const taskListQuerySchema = z.object({
  projectId: id.optional(),
  assigneeId: id.optional(),
  columnId: id.optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1, 'Enter something to search for.').max(100),
  limit: z.coerce.number().int().min(1).max(25).default(8),
});

export const dashboardQuerySchema = z.object({
  projectId: id.optional(),
  today: dateOnly.optional(),
});

export const commentCreateSchema = z.object({
  body: z.string().trim().min(1, 'Write a comment first.').max(2000),
});

export const memberCreateSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(120),
  role: z.enum(ROLES as [string, ...string[]]).default('member'),
  title: z.string().trim().max(60).default(''),
});
export const memberUpdateSchema = memberCreateSchema.partial().strict();

type Source = 'body' | 'query';

/** Validates and replaces req.body / req.query with the parsed value. */
export function validate(schema: z.ZodType, source: Source = 'body'): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(source === 'body' ? (req.body ?? {}) : req.query);
    if (!result.success) {
      next(badRequest('The request is invalid.', zodDetails(result.error)));
      return;
    }
    if (source === 'body') req.body = result.data;
    else res.locals['query'] = result.data;
    next();
  };
}
