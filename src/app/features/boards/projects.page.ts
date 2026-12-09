import { LiveAnnouncer } from '@angular/cdk/a11y';
import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { filter, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ProjectsStore } from '../../core/data/projects.store';
import type { Project } from '../../core/models';
import { ConfirmService } from '../../shared/confirm.service';
import { ProjectDialogComponent } from './project-dialog.component';

@Component({
  selector: 'tf-projects-page',
  imports: [AsyncPipe, RouterLink, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-header">
      <div>
        <p class="eyebrow">Workspace</p>
        <h1 tabindex="-1">Projects</h1>
        <p class="description">Pick a project to open its Kanban board.</p>
      </div>
      <button mat-flat-button type="button" (click)="newProject()"><mat-icon svgIcon="add" /> New project</button>
    </header>

    @let isAdmin = auth.isAdmin$ | async;
    @if ((store.status$ | async) === 'loading') {
      <p role="status">Loading projects…</p>
    }
    <ul class="grid" aria-label="Projects">
      @for (p of store.items$ | async; track p.id) {
        <li class="project" [style.--project-color]="p.color">
          <div class="swatch" aria-hidden="true">{{ p.key }}</div>
          <h2>
            <a [routerLink]="['/projects', p.id]" class="stretched">{{ p.name }}</a>
          </h2>
          <p>{{ p.description || 'No description.' }}</p>
          @if (isAdmin) {
            <div class="actions">
              <button
                mat-button
                type="button"
                class="tf-danger-text"
                (click)="remove(p)"
                [attr.aria-label]="'Delete project ' + p.name"
              >
                <mat-icon svgIcon="delete" /> Delete
              </button>
            </div>
          }
        </li>
      } @empty {
        @if ((store.status$ | async) === 'loaded') {
          <li class="empty">No projects yet. Create one to get started.</li>
        }
      }
    </ul>
    @if (!isAdmin) {
      <p class="note"><mat-icon svgIcon="lock" /> Only admins can delete projects or manage the team.</p>
    }
  `,
  styleUrl: './projects.page.scss',
})
export class ProjectsPage {
  readonly store = inject(ProjectsStore);
  readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly announcer = inject(LiveAnnouncer);

  constructor() {
    this.store.load();
  }

  newProject(): void {
    this.dialog
      .open<ProjectDialogComponent, void, Project>(ProjectDialogComponent, { width: '520px', maxWidth: '100vw' })
      .afterClosed()
      .pipe(filter((p): p is Project => !!p))
      .subscribe((p) => {
        this.announcer.announce(`Project ${p.name} created.`);
        void this.router.navigate(['/projects', p.id]);
      });
  }

  remove(project: Project): void {
    this.confirm
      .ask({
        title: `Delete ${project.name}?`,
        message: 'Its board, tasks and comments will be deleted. You can bring the demo data back with Reset demo.',
        confirm: 'Delete project',
        destructive: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => this.store.delete(project.id)),
      )
      .subscribe(() => this.snackBar.open(`Deleted ${project.name}.`, 'OK', { duration: 4000 }));
  }
}
