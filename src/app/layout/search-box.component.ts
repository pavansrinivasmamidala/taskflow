import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule, MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { SearchService, type SearchState } from '../core/data/search.service';
import type { SearchHit } from '../core/models';
import { TaskDialogService } from '../shared/task-dialog.service';

/** Global task search: a Material autocomplete (ARIA combobox) fed by SearchService.state$. */
@Component({
  selector: 'tf-search-box',
  imports: [
    AsyncPipe,
    ReactiveFormsModule,
    MatAutocompleteModule,
    MatInputModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let state = state$ | async;
    <div class="search" role="search">
      <label for="global-search" class="cdk-visually-hidden">Search tasks</label>
      <mat-icon svgIcon="search" class="icon" />
      <input
        id="global-search"
        type="search"
        placeholder="Search tasks"
        [formControl]="query"
        [matAutocomplete]="auto"
        autocomplete="off"
        enterkeyhint="search"
      />
      @if (state?.status === 'loading') {
        <mat-spinner diameter="16" class="spinner" aria-hidden="true" />
      }
    </div>
    <span class="cdk-visually-hidden" role="status" aria-live="polite">{{ announcement(state) }}</span>
    <mat-autocomplete
      #auto="matAutocomplete"
      (optionSelected)="select($event)"
      [displayWith]="display"
      class="tf-search-panel"
    >
      @for (hit of state?.results ?? []; track hit.id) {
        <mat-option [value]="hit">
          <span class="hit-title">{{ hit.title }}</span>
          <span class="hit-sub">{{ hit.projectName }} · {{ hit.columnName }}</span>
        </mat-option>
      }
      @if (state?.status === 'done' && !state?.results?.length) {
        <mat-option disabled>No tasks match “{{ state?.query }}”</mat-option>
      }
      @if (state?.status === 'error') {
        <mat-option disabled>Search is unavailable right now</mat-option>
      }
    </mat-autocomplete>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }
    .search {
      display: flex;
      align-items: center;
      gap: 8px;
      block-size: 40px;
      padding-inline: 12px;
      border-radius: 999px;
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface);
      border: 1px solid var(--mat-sys-outline);
    }
    .search:focus-within {
      outline: 3px solid var(--tf-focus);
      outline-offset: 2px;
    }
    .icon {
      inline-size: 20px;
      block-size: 20px;
      flex: none;
      color: var(--mat-sys-on-surface-variant);
    }
    input {
      all: unset;
      flex: 1;
      min-inline-size: 0;
      font: var(--mat-sys-body-large);
      color: inherit;
    }
    input::placeholder {
      color: var(--mat-sys-on-surface-variant);
      opacity: 1;
    }
    input::-webkit-search-cancel-button {
      display: none;
    }
    .spinner {
      flex: none;
    }
    .hit-title {
      display: block;
      font: var(--mat-sys-body-large);
    }
    .hit-sub {
      display: block;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class SearchBoxComponent {
  private readonly search = inject(SearchService);
  private readonly dialogs = inject(TaskDialogService);
  readonly query = new FormControl<string | SearchHit>('', { nonNullable: true });
  readonly state$ = this.search.state$;

  constructor() {
    this.query.valueChanges
      .pipe(
        map((v) => (typeof v === 'string' ? v : '')),
        takeUntilDestroyed(),
      )
      .subscribe((q) => this.search.search(q));
  }

  display = (v: string | SearchHit | null): string => (v && typeof v === 'object' ? v.title : (v ?? ''));

  announcement(state: SearchState | null): string {
    if (!state) return '';
    if (state.status === 'loading') return 'Searching…';
    if (state.status === 'error') return 'Search is unavailable right now.';
    if (state.status === 'done') {
      const n = state.results.length;
      return n ? `${n} ${n === 1 ? 'task' : 'tasks'} found. Use the arrow keys to choose one.` : 'No tasks found.';
    }
    return '';
  }

  select(event: MatAutocompleteSelectedEvent): void {
    const hit = event.option.value as SearchHit;
    this.query.setValue('', { emitEvent: true });
    this.dialogs.edit(hit.id).subscribe();
  }
}
