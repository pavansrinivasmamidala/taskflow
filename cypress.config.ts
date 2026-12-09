import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4300',
    viewportWidth: 1366,
    viewportHeight: 900,
    video: false,
    retries: { runMode: 1, openMode: 0 },
    defaultCommandTimeout: 8000,
    setupNodeEvents(on) {
      on('task', {
        // cypress-axe prints violations through this task so they show up in CI logs.
        table(rows: unknown) {
          console.table(rows);
          return null;
        },
        log(message: string) {
          console.log(message);
          return null;
        },
      });
    },
  },
});
