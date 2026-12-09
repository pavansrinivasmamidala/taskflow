/**
 * Build-time settings. Sibling URLs default to their final addresses on pavankumar.work
 * (see PLAN.md); never hard-code a vercel.app URL here. A deployment can override the
 * portfolio link with the PORTFOLIO_URL environment variable (see scripts/build.mjs).
 */
declare const TF_PORTFOLIO_URL: string | undefined;

export const environment = {
  production: true,
  apiBase: '/api',
  portfolioUrl: typeof TF_PORTFOLIO_URL === 'string' ? TF_PORTFOLIO_URL : 'https://pavankumar.work',
  repoUrl: 'https://github.com/pavansrinivasmamidala/taskflow',
};
