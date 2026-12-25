import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    rules: {
      // `_app` / `_pages` are the FSD-for-Next.js names of the app and pages
      // layers (they would clash with Next's `app` / `pages` router folders).
      'fsd/typo-in-layer-name': 'off',
      // Off by default in the recommended config; FSD's public-API rules ask for both.
      'fsd/no-wildcard-exports': 'error',
      'fsd/no-cross-imports': 'error',
    },
  },
  {
    // The slice comes before its users: the profile (#45) and home (#46) pages.
    // Remove this block once both import it.
    files: ['./src/entities/user/**'],
    rules: { 'fsd/insignificant-slice': 'warn' },
  },
]);
