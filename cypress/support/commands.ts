/// <reference types="cypress" />
import type { Result } from 'axe-core';

declare global {
  namespace Cypress {
    interface Chainable {
      /** Signs in through the API (fresh sandbox per test) and opens `path`. */
      loginAs(role: 'admin' | 'member', path?: string): Chainable<void>;
      /** Runs axe (WCAG 2.1 A/AA) on the page and fails on any violation. */
      checkPageA11y(context?: string): Chainable<void>;
      /** The board column <ol> whose heading is `name`. */
      column(name: string): Chainable<JQuery<HTMLElement>>;
    }
  }
}

Cypress.Commands.add('loginAs', (role, path = '/projects') => {
  cy.request('POST', '/api/auth/demo', { role }).then(({ body }) => {
    cy.visit(path, {
      onBeforeLoad(win) {
        win.localStorage.setItem('taskflow.session', JSON.stringify(body));
        win.localStorage.setItem('taskflow.theme', 'light');
      },
    });
  });
  cy.get('h1').should('be.visible');
});

function logViolations(violations: Result[]): void {
  cy.task(
    'log',
    `${violations.length} accessibility violation(s): ${violations.map((v) => `${v.id} (${v.nodes.length})`).join(', ')}`,
  );
  cy.task(
    'table',
    violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.length,
      target: v.nodes.map((n) => n.target.join(' ')).join(' | '),
    })),
  );
}

Cypress.Commands.add('checkPageA11y', (context?: string) => {
  cy.injectAxe();
  cy.checkA11y(
    context ?? undefined,
    { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } },
    logViolations,
  );
});

Cypress.Commands.add('column', (name: string) =>
  cy
    .contains('.column h2', new RegExp(`^${name}$`))
    .parents('section.column')
    .find('ol.list'),
);

export {};
