import { HttpContext, HttpContextToken } from '@angular/common/http';

/** Skip the global error snackbar: the caller shows the error inline (forms, search). */
export const SILENT_ERRORS = new HttpContextToken<boolean>(() => false);
/** Do not drive the global progress bar (e.g. type-ahead search shows its own state). */
export const SKIP_LOADING = new HttpContextToken<boolean>(() => false);

export const silentErrors = (ctx = new HttpContext()) => ctx.set(SILENT_ERRORS, true);
export const quietRequest = () => new HttpContext().set(SILENT_ERRORS, true).set(SKIP_LOADING, true);
