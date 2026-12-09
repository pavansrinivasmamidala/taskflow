import { AbstractControl, FormGroupDirective, NgForm, ValidationErrors, ValidatorFn } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { todayIso, toIsoDate } from '../core/dates';

/** Normalises a datepicker value (Date) or an ISO string to 'YYYY-MM-DD'. */
export function asIsoDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : toIsoDate(value);
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return null;
}

/** Rejects whitespace-only text (Validators.required lets "   " through). */
export const notBlank: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.length > 0 && control.value.trim().length === 0
    ? { blank: true }
    : null;

/**
 * Due date must be today or later. `allow` keeps an existing (possibly overdue) date valid
 * while editing, so people can change other fields of an overdue task.
 */
export function dueDateNotInPast(options: { allow?: () => string | null; today?: () => string } = {}): ValidatorFn {
  const today = options.today ?? (() => todayIso());
  return (control: AbstractControl): ValidationErrors | null => {
    const iso = asIsoDate(control.value);
    if (!iso) return null;
    if (options.allow && iso === options.allow()) return null;
    return iso < today() ? { dueDateInPast: { today: today() } } : null;
  };
}

/** Task titles are unique within a board (case- and whitespace-insensitive). */
export function uniqueTitleInBoard(existingTitles: () => readonly string[]): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = typeof control.value === 'string' ? control.value.trim().toLowerCase() : '';
    if (!value) return null;
    return existingTitles().some((t) => t.trim().toLowerCase() === value) ? { titleTaken: true } : null;
  };
}

/** Generic uniqueness check, used for member emails and project names. */
export function uniqueValue(existing: () => readonly string[], errorKey = 'taken'): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = typeof control.value === 'string' ? control.value.trim().toLowerCase() : '';
    if (!value) return null;
    return existing().some((v) => v.trim().toLowerCase() === value) ? { [errorKey]: true } : null;
  };
}

/** Cross-field: start date must be on or before the due date. Applied to the form group. */
export function startNotAfterDue(startKey = 'startDate', dueKey = 'dueDate'): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const start = asIsoDate(group.get(startKey)?.value);
    const due = asIsoDate(group.get(dueKey)?.value);
    return start && due && start > due ? { startAfterDue: true } : null;
  };
}

/** Shows a control as invalid when its parent group carries a given cross-field error. */
export class GroupErrorStateMatcher implements ErrorStateMatcher {
  constructor(private readonly groupError: string) {}

  isErrorState(control: AbstractControl | null, form: FormGroupDirective | NgForm | null): boolean {
    if (!control) return false;
    const interacted = control.touched || !!form?.submitted;
    return interacted && (control.invalid || !!control.parent?.hasError(this.groupError));
  }
}

const MESSAGES: Record<string, (label: string, err: unknown) => string> = {
  required: (l) => `${l} is required.`,
  blank: (l) => `${l} can't be only spaces.`,
  minlength: (l, e) => `${l} must be at least ${(e as { requiredLength: number }).requiredLength} characters.`,
  maxlength: (l, e) => `${l} must be at most ${(e as { requiredLength: number }).requiredLength} characters.`,
  email: () => 'Enter a valid email address, like name@example.com.',
  dueDateInPast: () => "Due date can't be in the past.",
  titleTaken: () => 'A task with this title already exists on this board.',
  emailTaken: () => 'A member with this email already exists.',
  nameTaken: () => 'A project with this name already exists.',
  startAfterDue: () => 'Start date must be on or before the due date.',
  matDatepickerParse: (l) => `${l} isn't a valid date. Use the format shown.`,
  server: (_l, e) => String(e),
};

/** Human-readable message for the first error on a control. */
export function errorMessage(errors: ValidationErrors | null | undefined, label: string): string {
  if (!errors) return '';
  const key = Object.keys(errors)[0]!;
  return (MESSAGES[key] ?? (() => `${label} is invalid.`))(label, errors[key]);
}
