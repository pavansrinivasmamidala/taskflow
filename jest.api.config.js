/** Jest config for the Express API (run with `npm run test:api`). */
module.exports = {
  displayName: 'api',
  rootDir: `${__dirname}/api`,
  testEnvironment: 'node',
  testMatch: ['<rootDir>/__tests__/**/*.spec.ts'],
  transform: { '[.]ts$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }] },
  collectCoverageFrom: ['<rootDir>/_src/**/*.ts'],
  testTimeout: 30000,
};
