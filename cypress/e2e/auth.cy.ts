describe('Sign-in and roles', () => {
  it('signs in as the demo admin from the login page', () => {
    cy.visit('/');
    cy.location('pathname').should('eq', '/login');
    cy.contains('h1', 'Plan, track and ship work as a team.');
    cy.contains('Demo · synthetic data');
    cy.checkPageA11y();
    cy.contains('button', 'Continue as demo admin').click();
    cy.location('pathname').should('eq', '/projects');
    cy.contains('button', 'Avery Quinn').should('contain', 'Admin');
    cy.get('nav[aria-label="Primary"]').contains('Team and roles');
    cy.get('ul[aria-label="Projects"]').contains('button', 'Delete').should('exist');
  });

  it('signs in as the demo member with a reduced UI', () => {
    cy.visit('/login');
    cy.contains('button', 'Continue as demo member').click();
    cy.contains('button', 'Jordan Ellis').should('contain', 'Member');
    cy.get('nav[aria-label="Primary"]').should('not.contain', 'Team and roles');
    cy.get('ul[aria-label="Projects"]').should('not.contain', 'Delete');
    cy.contains('Only admins can delete projects or manage the team.');
  });

  it('blocks members from the admin-only route, in the UI and the API', () => {
    cy.loginAs('member', '/admin');
    cy.location('pathname').should('eq', '/forbidden');
    cy.contains('h1', 'Admins only');
    cy.checkPageA11y();
    cy.request('POST', '/api/auth/demo', { role: 'member' }).then(({ body }) => {
      cy.request({
        method: 'POST',
        url: '/api/members',
        headers: { Authorization: `Bearer ${body.token}` },
        body: { name: 'Sneaky', email: 'sneaky@example.com' },
        failOnStatusCode: false,
      })
        .its('status')
        .should('eq', 403);
    });
  });

  it('lets an admin manage members on the admin page', () => {
    cy.loginAs('admin', '/admin');
    cy.contains('h1', 'Team and roles');
    cy.checkPageA11y();
    cy.get('#member-name').type('Robin Vale');
    cy.get('#member-email').type('jordan@example.com');
    cy.contains('button', 'Add member').click();
    cy.contains('mat-error', 'A member with this email already exists.');
    cy.get('#member-email').clear().type('robin@example.com');
    cy.contains('button', 'Add member').click();
    cy.contains('tr', 'Robin Vale').should('contain', 'robin@example.com');
  });

  it('sends visitors without a session to login and back afterwards', () => {
    cy.visit('/dashboard');
    cy.location('search').should('contain', 'returnUrl=%2Fdashboard');
    cy.contains('button', 'Continue as demo member').click();
    cy.location('pathname').should('eq', '/dashboard');
  });
});
