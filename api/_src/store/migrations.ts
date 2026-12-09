/**
 * Ordered SQL migrations. They are embedded in code (rather than read from .sql files)
 * so the serverless bundle always contains them. Each runs once, inside a transaction,
 * and is recorded in `schema_migrations`. Never edit a migration that has shipped:
 * add a new one.
 */
export interface Migration {
  id: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    id: '001_init',
    sql: `
create table sandboxes (
  id uuid primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sandboxes_expires_at_idx on sandboxes (expires_at);

create table members (
  sandbox_id uuid not null references sandboxes (id) on delete cascade,
  id text not null,
  name text not null,
  email text not null,
  role text not null check (role in ('admin', 'member')),
  title text not null default '',
  color text not null,
  created_at timestamptz not null default now(),
  primary key (sandbox_id, id)
);
create unique index members_email_per_sandbox on members (sandbox_id, lower(email));

create table projects (
  sandbox_id uuid not null references sandboxes (id) on delete cascade,
  id text not null,
  name text not null,
  key text not null,
  description text not null default '',
  color text not null,
  created_at timestamptz not null default now(),
  primary key (sandbox_id, id)
);

create table board_columns (
  sandbox_id uuid not null,
  id text not null,
  project_id text not null,
  name text not null,
  category text not null check (category in ('todo', 'in_progress', 'review', 'done')),
  position integer not null,
  primary key (sandbox_id, id),
  foreign key (sandbox_id, project_id) references projects (sandbox_id, id) on delete cascade
);

create table tasks (
  sandbox_id uuid not null,
  id text not null,
  project_id text not null,
  column_id text not null,
  position integer not null,
  title text not null,
  description text not null default '',
  assignee_id text,
  priority text not null check (priority in ('low', 'medium', 'high', 'urgent')),
  labels jsonb not null default '[]'::jsonb,
  start_date date,
  due_date date,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (sandbox_id, id),
  foreign key (sandbox_id, project_id) references projects (sandbox_id, id) on delete cascade,
  foreign key (sandbox_id, column_id) references board_columns (sandbox_id, id) on delete cascade,
  constraint tasks_start_before_due check (start_date is null or due_date is null or start_date <= due_date)
);
create unique index tasks_title_per_board on tasks (sandbox_id, project_id, lower(title));
create index tasks_column_position_idx on tasks (sandbox_id, column_id, position);

create table comments (
  sandbox_id uuid not null,
  id text not null,
  task_id text not null,
  author_id text not null,
  body text not null,
  created_at timestamptz not null default now(),
  primary key (sandbox_id, id),
  foreign key (sandbox_id, task_id) references tasks (sandbox_id, id) on delete cascade
);
create index comments_task_idx on comments (sandbox_id, task_id);
`,
  },
];
