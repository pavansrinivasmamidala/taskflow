describe('Search, table and dashboard', () => {
  it('finds tasks from the toolbar search and opens one', () => {
    cy.loginAs('member');
    cy.get('#global-search').type('launch');
    cy.get('mat-option').should('have.length.at.least', 1).first().should('contain', 'Launch checklist');
    cy.get('[role="status"]').should('contain', 'found');
    cy.get('mat-option').first().click();
    cy.get('#task-title').should('have.value', 'Launch checklist');
  });

  it('says when nothing matches', () => {
    cy.loginAs('member');
    cy.get('#global-search').type('zzzz-nothing');
    cy.get('mat-option').should('contain', 'No tasks match');
  });

  it('sorts, filters and pages the All tasks table', () => {
    cy.loginAs('member', '/tasks');
    cy.contains('h1', 'All tasks');
    cy.get('tr[data-testid]').should('have.length', 10);
    cy.checkPageA11y();

    cy.contains('th', 'Priority').find('button, .mat-sort-header-container').first().click();
    cy.contains('th', 'Priority').should('have.attr', 'aria-sort', 'ascending');
    cy.get('tr[data-testid]').first().should('contain', 'Urgent');
    cy.contains('th', 'Priority').find('button, .mat-sort-header-container').first().click();
    cy.get('tr[data-testid]').first().should('contain', 'Low');

    cy.get('#table-filter').type('a11y');
    cy.get('.cdk-live-announcer-element').should('contain', 'match the filters');
    cy.get('tr[data-testid]').should(($rows) => {
      expect($rows).to.have.length(4);
      $rows.each((_, row) => {
        expect(row.textContent).to.match(
          /Accessibility review of templates|Dark mode polish|Larger text support|Keyboard shortcuts guide/,
        );
      });
    });

    cy.contains('button', 'Clear filters').click();
    cy.get('#filter-priority').click();
    cy.get('mat-option').contains('Urgent').click();
    cy.get('tr[data-testid]').should(($rows) => {
      expect($rows.length).to.be.greaterThan(0);
      $rows.each((_, row) => {
        expect(row.textContent).to.contain('Urgent');
      });
    });
  });

  it('shows the dashboard with table alternatives for charts', () => {
    cy.loginAs('admin', '/dashboard');
    cy.contains('h1', 'Dashboard');
    cy.contains('dt', 'Overdue');
    cy.get('figure [role="img"]')
      .should('have.length', 2)
      .first()
      .should('have.attr', 'aria-label')
      .and('contain', 'Tasks by status');
    cy.contains('summary', 'Show as table').first().click();
    cy.get('details[open] table th[scope="col"]').should('contain', 'Status');
    cy.checkPageA11y();
  });

  it('passes axe on the projects page in dark mode', () => {
    cy.request('POST', '/api/auth/demo', { role: 'admin' }).then(({ body }) => {
      cy.visit('/projects', {
        onBeforeLoad(win) {
          win.localStorage.setItem('taskflow.session', JSON.stringify(body));
          win.localStorage.setItem('taskflow.theme', 'dark');
        },
      });
    });
    cy.contains('h1', 'Projects');
    cy.get('html').should('have.attr', 'data-theme', 'dark');
    cy.checkPageA11y();
  });
});
