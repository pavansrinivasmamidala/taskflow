import express, { type Express, type Router } from 'express';
import { auth, readSandboxCookie, requireAdmin, requireAuth, signToken, writeSandboxCookie } from './auth';
import { loadConfig, type ApiConfig } from './config';
import { errorHandler, notFoundHandler } from './errors';
import { TaskflowService } from './service';
import { createStore } from './store';
import type { Store } from './store/store';
import type { Role } from './types';
import {
  columnCreateSchema,
  columnUpdateSchema,
  commentCreateSchema,
  dashboardQuerySchema,
  demoLoginSchema,
  memberCreateSchema,
  memberUpdateSchema,
  projectCreateSchema,
  projectUpdateSchema,
  searchQuerySchema,
  taskCreateSchema,
  taskListQuerySchema,
  taskMoveSchema,
  taskUpdateSchema,
  validate,
} from './validation';

export interface AppOptions {
  config?: ApiConfig;
  store?: Store;
  now?: () => Date;
}

const param = (value: string | string[] | undefined): string => (Array.isArray(value) ? value[0]! : (value ?? ''));

export function createApp(options: AppOptions = {}): Express {
  const config = options.config ?? loadConfig();
  const store = options.store ?? createStore(config);
  const service = new TaskflowService(store, config.sandboxTtlMs, options.now);
  let ready: Promise<void> | null = null;

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // Lazily run migrations once per instance.
  app.use(async (_req, _res, next) => {
    ready ??= store.init().catch((err) => {
      ready = null;
      throw err;
    });
    await ready;
    next();
  });

  const api: Router = express.Router();

  api.get('/health', (_req, res) => {
    res.json({
      ok: true,
      storage: store.kind,
      persistent: store.kind === 'postgres',
      production: config.production,
      jwtConfigured: !!config.jwtSecret,
    });
  });

  // Auth -----------------------------------------------------------------------------------
  api.post('/auth/demo', validate(demoLoginSchema), async (req, res) => {
    const role = req.body.role as Role;
    const { sandbox } = await service.ensureSandbox(readSandboxCookie(config, req));
    const member = await service.getMember(sandbox.id, service.demoIdentity(role));
    const token = signToken(
      config,
      { sub: member.id, sbx: sandbox.id, role: member.role },
      new Date(sandbox.expiresAt),
    );
    writeSandboxCookie(config, res, sandbox);
    res.status(201).json({ token, user: member, sandbox });
  });

  const authed = requireAuth(config, service);

  api.get('/auth/me', authed, (_req, res) => {
    const { member, sandbox } = auth(res);
    res.json({ user: member, sandbox });
  });

  api.post('/sandbox/reset', authed, async (_req, res) => {
    const sandbox = await service.resetSandbox(auth(res).sandbox);
    res.json({ sandbox });
  });

  // Members --------------------------------------------------------------------------------
  api.get('/members', authed, async (_req, res) => {
    res.json(await service.listMembers(auth(res).sandbox.id));
  });
  api.post('/members', authed, requireAdmin, validate(memberCreateSchema), async (req, res) => {
    res.status(201).json(await service.createMember(auth(res).sandbox.id, req.body));
  });
  api.patch('/members/:id', authed, requireAdmin, validate(memberUpdateSchema), async (req, res) => {
    const { sandbox, member } = auth(res);
    res.json(await service.updateMember(sandbox.id, member, param(req.params['id']), req.body));
  });
  api.delete('/members/:id', authed, requireAdmin, async (req, res) => {
    const { sandbox, member } = auth(res);
    await service.deleteMember(sandbox.id, member, param(req.params['id']));
    res.status(204).end();
  });

  // Projects, boards and columns -----------------------------------------------------------
  api.get('/projects', authed, async (_req, res) => {
    res.json(await service.listProjects(auth(res).sandbox.id));
  });
  api.post('/projects', authed, validate(projectCreateSchema), async (req, res) => {
    res.status(201).json(await service.createProject(auth(res).sandbox.id, req.body));
  });
  api.get('/projects/:id', authed, async (req, res) => {
    res.json(await service.getProject(auth(res).sandbox.id, param(req.params['id'])));
  });
  api.patch('/projects/:id', authed, validate(projectUpdateSchema), async (req, res) => {
    res.json(await service.updateProject(auth(res).sandbox.id, param(req.params['id']), req.body));
  });
  api.delete('/projects/:id', authed, requireAdmin, async (req, res) => {
    const { sandbox, member } = auth(res);
    await service.deleteProject(sandbox.id, member, param(req.params['id']));
    res.status(204).end();
  });
  api.get('/projects/:id/board', authed, async (req, res) => {
    res.json(await service.getBoard(auth(res).sandbox.id, param(req.params['id'])));
  });
  api.get('/projects/:id/columns', authed, async (req, res) => {
    res.json(await service.listColumns(auth(res).sandbox.id, param(req.params['id'])));
  });
  api.post('/projects/:id/columns', authed, validate(columnCreateSchema), async (req, res) => {
    res.status(201).json(await service.createColumn(auth(res).sandbox.id, param(req.params['id']), req.body));
  });
  api.get('/columns', authed, async (_req, res) => {
    res.json(await service.store.listAllColumns(auth(res).sandbox.id));
  });
  api.patch('/columns/:id', authed, validate(columnUpdateSchema), async (req, res) => {
    res.json(await service.updateColumn(auth(res).sandbox.id, param(req.params['id']), req.body));
  });
  api.delete('/columns/:id', authed, requireAdmin, async (req, res) => {
    const { sandbox, member } = auth(res);
    await service.deleteColumn(sandbox.id, member, param(req.params['id']));
    res.status(204).end();
  });

  // Tasks ----------------------------------------------------------------------------------
  api.get('/tasks', authed, validate(taskListQuerySchema, 'query'), async (_req, res) => {
    res.json(await service.listTasks(auth(res).sandbox.id, res.locals['query']));
  });
  api.post('/tasks', authed, validate(taskCreateSchema), async (req, res) => {
    const { sandbox, member } = auth(res);
    res.status(201).json(await service.createTask(sandbox.id, member, req.body));
  });
  api.get('/tasks/:id', authed, async (req, res) => {
    res.json(await service.getTask(auth(res).sandbox.id, param(req.params['id'])));
  });
  api.patch('/tasks/:id', authed, validate(taskUpdateSchema), async (req, res) => {
    res.json(await service.updateTask(auth(res).sandbox.id, param(req.params['id']), req.body));
  });
  api.delete('/tasks/:id', authed, async (req, res) => {
    await service.deleteTask(auth(res).sandbox.id, param(req.params['id']));
    res.status(204).end();
  });
  api.post('/tasks/:id/move', authed, validate(taskMoveSchema), async (req, res) => {
    const { columnId, position } = req.body as { columnId: string; position: number };
    res.json(await service.moveTask(auth(res).sandbox.id, param(req.params['id']), columnId, position));
  });

  // Comments -------------------------------------------------------------------------------
  api.get('/tasks/:id/comments', authed, async (req, res) => {
    res.json(await service.listComments(auth(res).sandbox.id, param(req.params['id'])));
  });
  api.post('/tasks/:id/comments', authed, validate(commentCreateSchema), async (req, res) => {
    const { sandbox, member } = auth(res);
    res.status(201).json(await service.addComment(sandbox.id, member, param(req.params['id']), req.body.body));
  });
  api.delete('/comments/:id', authed, async (req, res) => {
    const { sandbox, member } = auth(res);
    await service.deleteComment(sandbox.id, member, param(req.params['id']));
    res.status(204).end();
  });

  // Search and dashboard -------------------------------------------------------------------
  api.get('/search', authed, validate(searchQuerySchema, 'query'), async (_req, res) => {
    const { q, limit } = res.locals['query'] as { q: string; limit: number };
    res.json(await service.search(auth(res).sandbox.id, q, limit));
  });
  api.get('/dashboard', authed, validate(dashboardQuerySchema, 'query'), async (_req, res) => {
    const { today, projectId } = res.locals['query'] as { today?: string; projectId?: string };
    res.json(await service.dashboard(auth(res).sandbox.id, today, projectId));
  });

  app.use('/api', api);
  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}
