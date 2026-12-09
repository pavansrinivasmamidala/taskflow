describe('Creating and editing tasks', () => {
  beforeEach(() => cy.loginAs('member', '/projects/prj_web'));

  it('shows accessible validation errors, then creates and edits a task', () => {
    cy.contains('button', 'New task').click();
    cy.get('mat-dialog-container').should('be.visible');
    cy.focused().should('have.id', 'task-title');

    // 1. Empty form: the summary is an alert and links to the field.
    cy.contains('button', 'Create task').click();
    cy.get('tf-error-summary [role="alert"]').should('contain', 'Title is required.').and('be.focused');

    // 2. Duplicate title, past due date, start after due.
    cy.get('#task-title').type('Launch checklist');
    cy.get('#task-due').type('01/01/2020').blur();
    cy.contains('button', 'Create task').click();
    cy.get('tf-error-summary')
      .should('contain', 'A task with this title already exists on this board.')
      .and('contain', "Due date can't be in the past.");
    cy.get('#task-title').should('have.attr', 'aria-invalid', 'true');
    cy.checkPageA11y('mat-dialog-container');

    cy.get('#task-due').clear().type('12/01/2030').blur();
    cy.get('#task-start').type('12/31/2030').blur();
    cy.contains('button', 'Create task').click();
    cy.get('tf-error-summary').should('contain', 'Start date must be on or before the due date.');

    // 3. Fix everything and save.
    cy.get('#task-start').clear().type('11/20/2030').blur();
    cy.get('#task-title').clear().type('Cypress smoke test');
    cy.get('#task-priority').click();
    cy.get('mat-option').contains('High').click();
    cy.get('#task-labels').type('qa{enter}');
    cy.contains('button', 'Create task').click();
    cy.get('mat-dialog-container').should('not.exist');
    cy.column('To do').contains('.title-btn', 'Cypress smoke test').as('card');

    // 4. Edit it.
    cy.get('@card').click();
    cy.get('#task-title').should('have.value', 'Cypress smoke test').clear().type('Cypress smoke test (edited)');
    cy.get('#task-description').type('Edited from Cypress.');
    cy.contains('button', 'Save changes').click();
    cy.get('mat-dialog-container').should('not.exist');
    cy.column('To do').contains('.title-btn', 'Cypress smoke test (edited)');
  });

  it('adds a comment to a task', () => {
    cy.column('To do').find('.title-btn').first().click();
    cy.get('#comment-body').type('Comment from Cypress');
    cy.contains('button', 'Comment').click();
    cy.get('.comment-list').should('contain', 'Comment from Cypress');
    cy.get('.cdk-live-announcer-element').should('contain', 'Comment added.');
  });
});
