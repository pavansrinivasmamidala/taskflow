import type { BoardColumn, ColumnCategory, Comment, Member, Priority, Project, SeedData, Task } from './types';

/**
 * Deterministic demo data. Every sandbox is built from the same fixed seed, so all visitors
 * start from an identical workspace. Dates are offsets from the sandbox's creation day, so
 * "overdue" and "due this week" stay meaningful whenever the sandbox is created.
 * All people and content are synthetic.
 */
export const SEED = 20261209;

export const DEMO_ADMIN_ID = 'mem_admin';
export const DEMO_MEMBER_ID = 'mem_member';

/** mulberry32: tiny, fast, deterministic PRNG. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(dateOnly: string, days: number): string {
  const d = new Date(`${dateOnly}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return toDateOnly(d);
}

const MEMBERS: Array<Omit<Member, 'createdAt' | 'email'> & { handle: string }> = [
  {
    id: DEMO_ADMIN_ID,
    handle: 'avery',
    name: 'Avery Quinn',
    role: 'admin',
    title: 'Engineering Manager',
    color: '#0B6E63',
  },
  {
    id: DEMO_MEMBER_ID,
    handle: 'jordan',
    name: 'Jordan Ellis',
    role: 'member',
    title: 'Front-End Engineer',
    color: '#8A4FBF',
  },
  {
    id: 'mem_riley',
    handle: 'riley',
    name: 'Riley Morgan',
    role: 'member',
    title: 'Product Designer',
    color: '#B4441A',
  },
  { id: 'mem_sam', handle: 'sam', name: 'Sam Okafor', role: 'member', title: 'Back-End Engineer', color: '#2F5FA7' },
  { id: 'mem_taylor', handle: 'taylor', name: 'Taylor Brooks', role: 'member', title: 'QA Engineer', color: '#7A5C00' },
  { id: 'mem_casey', handle: 'casey', name: 'Casey Nguyen', role: 'admin', title: 'Product Manager', color: '#A3236B' },
  {
    id: 'mem_jamie',
    handle: 'jamie',
    name: 'Jamie Fischer',
    role: 'member',
    title: 'DevOps Engineer',
    color: '#3F6B2A',
  },
  { id: 'mem_noor', handle: 'noor', name: 'Noor Haddad', role: 'member', title: 'Data Analyst', color: '#5B4BA8' },
];

interface ProjectTemplate {
  id: string;
  key: string;
  name: string;
  description: string;
  color: string;
  tasks: Array<[title: string, labels: string[], description: string]>;
}

const PROJECTS: ProjectTemplate[] = [
  {
    id: 'prj_web',
    key: 'WEB',
    name: 'Website Relaunch',
    description: 'Rebuild the marketing site with a new design system and faster pages.',
    color: '#0B6E63',
    tasks: [
      ['Audit current page templates', ['research'], 'List every template in use and note which ones can be merged.'],
      ['Design new navigation', ['design', 'ux'], 'Explore two navigation patterns and test them with five people.'],
      [
        'Build responsive header',
        ['frontend'],
        'Header with skip link, logo and primary navigation that works at 320px.',
      ],
      [
        'Set up image CDN',
        ['infra', 'performance'],
        'Serve responsive images in modern formats with long cache lifetimes.',
      ],
      ['Write content style guide', ['content'], 'Voice, tone and formatting rules for page authors.'],
      ['Migrate blog posts', ['content', 'backend'], 'Move existing posts to the new CMS and keep their URLs.'],
      [
        'Accessibility review of templates',
        ['a11y', 'qa'],
        'Check every template with a screen reader and keyboard only.',
      ],
      [
        'Add analytics consent banner',
        ['frontend', 'privacy'],
        'Banner that defaults to declining non-essential cookies.',
      ],
      ['Improve Largest Contentful Paint', ['performance'], 'Preload the hero image and trim render-blocking scripts.'],
      ['Footer link cleanup', ['frontend'], 'Remove dead links and group the rest by topic.'],
      ['Redirect map for old URLs', ['backend', 'seo'], 'Create 301 redirects for every retired page.'],
      ['Launch checklist', ['release'], 'Final checks before switching DNS to the new site.'],
    ],
  },
  {
    id: 'prj_mob',
    key: 'MOB',
    name: 'Mobile App 2.0',
    description: 'Second major release of the companion app with offline support.',
    color: '#8A4FBF',
    tasks: [
      ['Offline sync strategy', ['architecture'], 'Decide how local changes merge with the server after reconnecting.'],
      ['Login screen redesign', ['design', 'ux'], 'Simplify the login screen and support password managers.'],
      ['Push notification settings', ['frontend'], 'Let people choose which notifications they receive.'],
      ['Crash reporting setup', ['infra'], 'Collect crash reports with no personal data attached.'],
      ['Dark mode polish', ['design', 'a11y'], 'Check contrast of every screen in dark mode.'],
      ['Reduce app start time', ['performance'], 'Defer non-critical work until after the first screen renders.'],
      ['Beta tester feedback triage', ['research'], 'Group feedback from the beta into themes and rank them.'],
      ['Larger text support', ['a11y', 'frontend'], 'Layouts must hold up at the largest system text size.'],
      ['API pagination for activity feed', ['backend'], 'Cursor-based pagination for the activity endpoint.'],
      ['Release notes draft', ['content', 'release'], 'Plain-language notes for the store listing.'],
      ['Regression test pass', ['qa'], 'Run the full regression suite on the release candidate.'],
    ],
  },
  {
    id: 'prj_onb',
    key: 'ONB',
    name: 'Customer Onboarding',
    description: 'Shorten the time it takes a new team to get set up.',
    color: '#B4441A',
    tasks: [
      ['Map current onboarding steps', ['research'], 'Document each step a new team takes today and where they stall.'],
      ['Welcome email sequence', ['content'], 'Three short emails over the first week.'],
      ['In-app checklist component', ['frontend', 'ux'], 'A dismissible checklist that tracks setup progress.'],
      ['Sample project template', ['content'], 'A ready-made project new teams can copy.'],
      ['Invite teammates flow', ['frontend', 'backend'], 'Invite by email with a clear pending state.'],
      ['Onboarding metrics dashboard', ['data'], 'Track completion of each setup step.'],
      ['Help centre articles', ['content'], 'Write the five most requested how-to articles.'],
      ['Keyboard shortcuts guide', ['a11y', 'content'], 'A page listing every shortcut with plain descriptions.'],
      ['Import from spreadsheet', ['backend'], 'Create tasks from a CSV file with validation feedback.'],
      ['Usability test round', ['research', 'ux'], 'Five moderated sessions with people new to the product.'],
    ],
  },
];

const COLUMN_TEMPLATES: Array<[suffix: string, name: string, category: ColumnCategory]> = [
  ['todo', 'To do', 'todo'],
  ['doing', 'In progress', 'in_progress'],
  ['review', 'Review', 'review'],
  ['done', 'Done', 'done'],
];

const COMMENTS = [
  'Picked this up. I will share a first draft by the end of the week.',
  'Left a few notes in the doc. Nothing blocking.',
  'Can we pair on this tomorrow morning?',
  'Moved the due date after talking with the team.',
  'Looks good to me. Ready for review.',
  'I found two edge cases we should cover before shipping.',
  'Blocked until the API change is merged.',
  'Added screenshots of both options.',
  'Thanks, this is much clearer now.',
  'Checked with the keyboard and a screen reader. All good.',
];

const PRIORITIES: Priority[] = ['low', 'medium', 'medium', 'high', 'high', 'urgent'];

/** Builds the full seed for one sandbox. `today` is the sandbox creation day (YYYY-MM-DD). */
export function buildSeed(today: string, seed = SEED): SeedData {
  const rand = prng(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;
  const int = (min: number, max: number): number => min + Math.floor(rand() * (max - min + 1));
  const at = (dayOffset: number, hour = 9): string =>
    `${addDays(today, dayOffset)}T${String(hour).padStart(2, '0')}:00:00.000Z`;

  const members: Member[] = MEMBERS.map((m, i) => ({
    id: m.id,
    name: m.name,
    email: `${m.handle}@example.com`,
    role: m.role,
    title: m.title,
    color: m.color,
    createdAt: at(-60 + i),
  }));
  const assignable = members.map((m) => m.id);

  const projects: Project[] = [];
  const columns: BoardColumn[] = [];
  const tasks: Task[] = [];
  const comments: Comment[] = [];
  let commentSeq = 0;

  PROJECTS.forEach((tpl, pi) => {
    projects.push({
      id: tpl.id,
      key: tpl.key,
      name: tpl.name,
      description: tpl.description,
      color: tpl.color,
      createdAt: at(-45 + pi * 5),
    });
    const cols = COLUMN_TEMPLATES.map(([suffix, name, category], position) => ({
      id: `col_${tpl.key.toLowerCase()}_${suffix}`,
      projectId: tpl.id,
      name,
      category,
      position,
    }));
    columns.push(...cols);
    const perColumn = new Map<string, number>();

    tpl.tasks.forEach(([title, labels, description], ti) => {
      // Earlier tasks in a template are further along.
      const progress = ti / tpl.tasks.length;
      const colIndex = progress < 0.25 ? 3 : progress < 0.45 ? 2 : progress < 0.7 ? 1 : 0;
      const column = cols[(colIndex + (rand() < 0.15 ? 1 : 0)) % 4]!;
      const position = perColumn.get(column.id) ?? 0;
      perColumn.set(column.id, position + 1);

      const created = -30 + int(0, 20);
      const hasDates = rand() < 0.85;
      const dueOffset = column.category === 'done' ? int(-12, -1) : int(-6, 21);
      const startDate = hasDates && rand() < 0.7 ? addDays(today, dueOffset - int(3, 10)) : null;
      const id = `tsk_${tpl.key.toLowerCase()}_${String(ti + 1).padStart(2, '0')}`;
      tasks.push({
        id,
        projectId: tpl.id,
        columnId: column.id,
        position,
        title,
        description,
        assigneeId: rand() < 0.9 ? pick(assignable) : null,
        priority: pick(PRIORITIES),
        labels,
        startDate,
        dueDate: hasDates ? addDays(today, dueOffset) : null,
        createdBy: pick(assignable),
        createdAt: at(created, 9 + (ti % 8)),
        updatedAt: at(created + int(0, 5), 10 + (ti % 7)),
      });

      const n = rand() < 0.55 ? int(1, 3) : 0;
      for (let k = 0; k < n; k++) {
        commentSeq++;
        comments.push({
          id: `cmt_${String(commentSeq).padStart(3, '0')}`,
          taskId: id,
          authorId: pick(assignable),
          body: pick(COMMENTS),
          createdAt: at(created + k + 1, 11 + k),
        });
      }
    });
  });

  return { members, projects, columns, tasks, comments };
}
