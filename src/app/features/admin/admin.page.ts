import { LiveAnnouncer } from '@angular/cdk/a11y';
import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, FormGroupDirective, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { filter, switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { MembersStore } from '../../core/data/members.store';
import { apiErrorOf, type Member, type Role } from '../../core/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { ConfirmService } from '../../shared/confirm.service';
import { errorMessage, notBlank, uniqueValue } from '../../shared/validators';

const DEMO_IDS = new Set(['mem_admin', 'mem_member']);

@Component({
  selector: 'tf-admin-page',
  imports: [
    AsyncPipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatIconModule,
    AvatarComponent,
  ],
  templateUrl: './admin.page.html',
  styleUrl: './admin.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPage {
  readonly store = inject(MembersStore);
  readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly announcer = inject(LiveAnnouncer);
  readonly adding = signal(false);
  readonly formError = signal<string | null>(null);

  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.required, notBlank, Validators.minLength(2), Validators.maxLength(60)]],
    email: [
      '',
      [
        Validators.required,
        Validators.email,
        Validators.maxLength(120),
        uniqueValue(() => this.store.snapshot.map((m) => m.email), 'emailTaken'),
      ],
    ],
    title: ['', Validators.maxLength(60)],
    role: ['member' as Role],
  });

  constructor() {
    this.store.load();
  }

  isSelf(m: Member): boolean {
    return m.id === this.auth.user?.id;
  }

  isProtected(m: Member): boolean {
    return DEMO_IDS.has(m.id) || this.isSelf(m);
  }

  error(key: 'name' | 'email' | 'title', label: string): string {
    return errorMessage(this.form.controls[key].errors, label);
  }

  changeRole(member: Member, event: MatSelectChange): void {
    const role = event.value as Role;
    this.store.update(member.id, { role }).subscribe({
      next: (m) => this.announcer.announce(`${m.name} is now ${m.role === 'admin' ? 'an admin' : 'a member'}.`),
      error: () => this.store.refresh().subscribe(),
    });
  }

  remove(member: Member): void {
    this.confirm
      .ask({
        title: `Remove ${member.name}?`,
        message: 'Their tasks become unassigned. Their comments stay.',
        confirm: 'Remove member',
        destructive: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => this.store.delete(member.id)),
      )
      .subscribe(() => this.snackBar.open(`${member.name} was removed.`, 'OK', { duration: 4000 }));
  }

  add(formDir: FormGroupDirective): void {
    this.formError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const first = (['name', 'email', 'title'] as const).find((k) => this.form.controls[k].invalid);
      if (first) document.getElementById(`member-${first}`)?.focus();
      return;
    }
    this.adding.set(true);
    const v = this.form.getRawValue();
    this.store.create({ name: v.name.trim(), email: v.email.trim(), title: v.title.trim(), role: v.role }).subscribe({
      next: (m) => {
        this.adding.set(false);
        formDir.resetForm({ name: '', email: '', title: '', role: 'member' });
        this.announcer.announce(`${m.name} was added to the team.`);
      },
      error: (err: unknown) => {
        this.adding.set(false);
        const api = apiErrorOf(err);
        const emailIssue = api?.details?.find((d) => d.path === 'email');
        if (emailIssue) {
          this.form.controls.email.setErrors({ server: emailIssue.message });
          document.getElementById('member-email')?.focus();
        } else {
          this.formError.set(api?.message ?? 'The member could not be added.');
        }
      },
    });
  }
}
