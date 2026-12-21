/**
 * Standalone coverage settings (not wired into jest.config.js to avoid editing shared config).
 * Usage: node -e "console.log(require('./src/test-utils/coverage.config.js'))" or spread into a jest config.
 */
module.exports = {
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'lcov'],
  collectCoverageFrom: ['src/services/**/*.{ts,tsx}', 'src/test-utils/**/*.{ts,tsx}', '!**/*.d.ts'],
};
