describe('Kanban board', () => {
  beforeEach(() => {
    cy.loginAs('member', '/projects/prj_web');
    cy.contains('h1', 'Website Relaunch');
  });

  it('passes axe', () => {
    cy.checkPageA11y();
  });

  it('drags a card to another column with the mouse', () => {
    const mouse = { eventConstructor: 'MouseEvent', button: 0, scrollBehavior: false as const };
    cy.column('To do')
      .find('li.item')
      .first()
      .invoke('attr', 'data-testid')
      .then((testId) => {
        const card = `[data-testid="${testId}"]`;
        cy.get(card).scrollIntoView();
        cy.get(card).then(($card) => {
          const start = $card[0]!.getBoundingClientRect();
          const from = { clientX: start.left + 24, clientY: start.top + 24 };
          cy.get(card).trigger('mousedown', { ...mouse, buttons: 1, detail: 1, ...from });
          // Cross the 5px drag threshold, then travel to the target column.
          cy.document().trigger('mousemove', {
            ...mouse,
            buttons: 1,
            clientX: from.clientX + 12,
            clientY: from.clientY + 12,
          });
          cy.column('Review').then(($list) => {
            const target = $list[0]!.getBoundingClientRect();
            const to = { clientX: target.left + target.width / 2, clientY: target.top + 20 };
            cy.document().trigger('mousemove', { ...mouse, buttons: 1, ...to });
            cy.document().trigger('mousemove', {
              ...mouse,
              buttons: 1,
              clientX: to.clientX + 2,
              clientY: to.clientY + 2,
            });
            cy.document().trigger('mouseup', { ...mouse, buttons: 0, ...to });
          });
        });
        cy.column('Review').find(card).should('exist');
        cy.column('To do').find(card).should('not.exist');
        cy.get('.cdk-live-announcer-element').should('contain', 'to Review');
        // The move was saved: it survives a reload.
        cy.reload();
        cy.column('Review').find(card).should('exist');
      });
  });

  it('moves a card with Alt + arrow keys and announces it', () => {
    cy.column('To do')
      .find('.title-btn')
      .first()
      .then(($btn) => {
        const id = $btn.attr('id')!;
        const title = $btn.text().trim();
        cy.wrap($btn).focus().trigger('keydown', { key: 'ArrowRight', altKey: true });
        cy.column('In progress').find(`#${id}`).should('exist');
        cy.focused().should('have.id', id);
        cy.get('.cdk-live-announcer-element').should('contain', `Moved "${title}" to In progress`);
        cy.focused().trigger('keydown', { key: 'ArrowDown', altKey: true });
        cy.get('.cdk-live-announcer-element').should('contain', 'position 2');
      });
  });

  it('moves a card with the Move menu', () => {
    cy.column('To do')
      .find('li.item')
      .first()
      .then(($item) => {
        const title = $item.find('.title-btn').text().trim();
        cy.wrap($item).find('button.move').click();
        cy.get('[role="menu"]').contains('Move to Done').click();
        cy.column('Done').contains('.title-btn', title);
        cy.column('To do').should('not.contain', title);
        cy.get('.cdk-live-announcer-element').should('contain', `Moved "${title}" to Done`);
      });
  });
});
