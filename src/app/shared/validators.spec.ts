import { FormControl, FormGroup } from '@angular/forms';
import {
  asIsoDate,
  dueDateNotInPast,
  errorMessage,
  GroupErrorStateMatcher,
  notBlank,
  startNotAfterDue,
  uniqueTitleInBoard,
  uniqueValue,
} from './validators';

describe('custom validators', () => {
  describe('asIsoDate', () => {
    it('normalises dates and ISO strings', () => {
      expect(asIsoDate(new Date(2030, 0, 5))).toBe('2030-01-05');
      expect(asIsoDate('2030-01-05')).toBe('2030-01-05');
      expect(asIsoDate('05/01/2030')).toBeNull();
      expect(asIsoDate(new Date('nope'))).toBeNull();
      expect(asIsoDate(null)).toBeNull();
    });
  });

  describe('dueDateNotInPast', () => {
    const today = () => '2026-12-09';

    it('rejects a date before today', () => {
      const c = new FormControl(new Date(2026, 11, 8), dueDateNotInPast({ today }));
      expect(c.errors).toEqual({ dueDateInPast: { today: '2026-12-09' } });
    });

    it('accepts today, future dates and empty values', () => {
      expect(new FormControl(new Date(2026, 11, 9), dueDateNotInPast({ today })).valid).toBe(true);
      expect(new FormControl('2027-01-01', dueDateNotInPast({ today })).valid).toBe(true);
      expect(new FormControl(null, dueDateNotInPast({ today })).valid).toBe(true);
    });

    it('keeps an existing overdue date valid while editing', () => {
      const c = new FormControl(new Date(2026, 10, 1), dueDateNotInPast({ today, allow: () => '2026-11-01' }));
      expect(c.valid).toBe(true);
      c.setValue(new Date(2026, 10, 2));
      expect(c.hasError('dueDateInPast')).toBe(true);
    });
  });

  describe('uniqueTitleInBoard', () => {
    const titles = ['Launch checklist', 'Footer link cleanup'];

    it('flags a title already on the board, ignoring case and whitespace', () => {
      const c = new FormControl(
        '  launch CHECKLIST ',
        uniqueTitleInBoard(() => titles),
      );
      expect(c.errors).toEqual({ titleTaken: true });
    });

    it('allows new titles and re-evaluates when the board changes', () => {
      let current = [...titles];
      const c = new FormControl(
        'Brand new',
        uniqueTitleInBoard(() => current),
      );
      expect(c.valid).toBe(true);
      current = [...current, 'Brand new'];
      c.updateValueAndValidity();
      expect(c.hasError('titleTaken')).toBe(true);
    });
  });

  it('uniqueValue uses the given error key', () => {
    const c = new FormControl(
      'SAM@example.com',
      uniqueValue(() => ['sam@example.com'], 'emailTaken'),
    );
    expect(c.errors).toEqual({ emailTaken: true });
  });

  it('notBlank rejects whitespace-only text', () => {
    expect(new FormControl('   ', notBlank).errors).toEqual({ blank: true });
    expect(new FormControl('ok', notBlank).errors).toBeNull();
    expect(new FormControl('', notBlank).errors).toBeNull();
  });

  describe('startNotAfterDue (cross-field)', () => {
    const group = (start: unknown, due: unknown) =>
      new FormGroup(
        { startDate: new FormControl(start), dueDate: new FormControl(due) },
        { validators: startNotAfterDue() },
      );

    it('errors when start is after due', () => {
      expect(group(new Date(2030, 1, 10), new Date(2030, 1, 1)).errors).toEqual({ startAfterDue: true });
    });

    it('passes when equal, ordered, or either is empty', () => {
      expect(group(new Date(2030, 1, 1), new Date(2030, 1, 1)).valid).toBe(true);
      expect(group('2030-01-01', '2030-02-01').valid).toBe(true);
      expect(group(null, new Date(2030, 1, 1)).valid).toBe(true);
    });

    it('GroupErrorStateMatcher marks the start field once touched', () => {
      const g = group(new Date(2030, 1, 10), new Date(2030, 1, 1));
      const matcher = new GroupErrorStateMatcher('startAfterDue');
      const start = g.get('startDate')!;
      expect(matcher.isErrorState(start, null)).toBe(false);
      start.markAsTouched();
      expect(matcher.isErrorState(start, null)).toBe(true);
    });
  });

  it('errorMessage maps error keys to readable, specific messages', () => {
    expect(errorMessage({ required: true }, 'Title')).toBe('Title is required.');
    expect(errorMessage({ maxlength: { requiredLength: 120 } }, 'Title')).toBe('Title must be at most 120 characters.');
    expect(errorMessage({ dueDateInPast: {} }, 'Due date')).toBe("Due date can't be in the past.");
    expect(errorMessage({ titleTaken: true }, 'Title')).toMatch(/already exists on this board/);
    expect(errorMessage({ startAfterDue: true }, 'Start date')).toBe('Start date must be on or before the due date.');
    expect(errorMessage({ server: 'From the API' }, 'Title')).toBe('From the API');
    expect(errorMessage({ weird: true }, 'Field')).toBe('Field is invalid.');
    expect(errorMessage(null, 'X')).toBe('');
  });
});
