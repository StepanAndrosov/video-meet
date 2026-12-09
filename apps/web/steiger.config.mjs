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
]);
