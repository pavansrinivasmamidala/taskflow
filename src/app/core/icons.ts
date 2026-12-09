import { inject } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import { ICONS } from './icons.generated';

let registered = false;

/**
 * Registers the inline SVG icon set. Called from lazy entry points (shell, sign-in) so the
 * icons and MatIconRegistry stay out of the initial bundle. Safe to call repeatedly.
 */
export function registerIcons(): void {
  if (registered) return;
  const registry = inject(MatIconRegistry);
  const sanitizer = inject(DomSanitizer);
  for (const [name, svg] of Object.entries(ICONS)) {
    // Generated at build time from a trusted npm package, never from user input.
    registry.addSvgIconLiteral(name, sanitizer.bypassSecurityTrustHtml(svg));
  }
  registered = true;
}
