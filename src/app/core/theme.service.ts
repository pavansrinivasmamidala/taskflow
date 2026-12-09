import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';

export type ThemePreference = 'system' | 'light' | 'dark';
const KEY = 'taskflow.theme';

/**
 * Light/dark theme. The preference is applied as data-theme on <html>; an inline script in
 * index.html applies it before first paint so there is no flash.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  readonly preference = signal<ThemePreference>(this.read());

  constructor() {
    this.apply(this.preference());
  }

  set(pref: ThemePreference): void {
    this.preference.set(pref);
    this.apply(pref);
    try {
      if (pref === 'system') globalThis.localStorage?.removeItem(KEY);
      else globalThis.localStorage?.setItem(KEY, pref);
    } catch {
      // storage unavailable
    }
  }

  private read(): ThemePreference {
    try {
      const v = globalThis.localStorage?.getItem(KEY);
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch {
      return 'system';
    }
  }

  private apply(pref: ThemePreference): void {
    const root = this.doc.documentElement;
    if (pref === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', pref);
  }
}
