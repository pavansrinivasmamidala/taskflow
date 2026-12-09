import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ProjectsStore } from '../../core/data/projects.store';
import { apiErrorOf, type Project } from '../../core/models';
import { FORM_FIELD_DEFAULTS } from '../../shared/form-defaults';
import { errorMessage, notBlank, uniqueValue } from '../../shared/validators';

@Component({
  selector: 'tf-project-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  providers: [FORM_FIELD_DEFAULTS],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title id="project-dialog-title">New project</h2>
    <form [formGroup]="form" (ngSubmit)="save()" novalidate aria-labelledby="project-dialog-title">
      <mat-dialog-content>
        @if (formError()) {
          <p class="error" role="alert">{{ formError() }}</p>
        }
        <mat-form-field class="full">
          <mat-label>Project name</mat-label>
          <input matInput id="project-name" formControlName="name" maxlength="60" autocomplete="off" required />
          @if (form.controls.name.invalid) {
            <mat-error>{{ error('name', 'Project name') }}</mat-error>
          }
        </mat-form-field>
        <mat-form-field class="full">
          <mat-label>Description</mat-label>
          <textarea matInput formControlName="description" rows="3" maxlength="500"></textarea>
          <mat-hint>Optional. What is this project for?</mat-hint>
        </mat-form-field>
        <p class="note">New boards start with To do, In progress, Review and Done columns.</p>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="saving()">
          {{ saving() ? 'Creating…' : 'Create project' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .full {
      inline-size: 100%;
    }
    .note {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
      margin: 0;
    }
    .error {
      color: var(--mat-sys-error);
    }
  `,
})
export class ProjectDialogComponent {
  private readonly store = inject(ProjectsStore);
  private readonly ref = inject<MatDialogRef<ProjectDialogComponent, Project>>(MatDialogRef);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  readonly form = inject(FormBuilder).nonNullable.group({
    name: [
      '',
      [
        Validators.required,
        notBlank,
        Validators.minLength(2),
        Validators.maxLength(60),
        uniqueValue(() => this.store.snapshot.map((p) => p.name), 'nameTaken'),
      ],
    ],
    description: ['', Validators.maxLength(500)],
  });

  error(key: 'name', label: string): string {
    return errorMessage(this.form.controls[key].errors, label);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      document.getElementById('project-name')?.focus();
      return;
    }
    this.saving.set(true);
    const v = this.form.getRawValue();
    this.store.create({ name: v.name.trim(), description: v.description.trim() }).subscribe({
      next: (project) => this.ref.close(project),
      error: (err: unknown) => {
        this.saving.set(false);
        const api = apiErrorOf(err);
        const nameIssue = api?.details?.find((d) => d.path === 'name');
        if (nameIssue) {
          this.form.controls.name.setErrors({ server: nameIssue.message });
          document.getElementById('project-name')?.focus();
        } else {
          this.formError.set(api?.message ?? 'The project could not be created.');
        }
      },
    });
  }
}
