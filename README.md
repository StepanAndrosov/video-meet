# video-meet

Monorepo on npm workspaces.

| App               | Path       | Stack   | Port |
| ----------------- | ---------- | ------- | ---- |
| `@video-meet/web` | `apps/web` | Next.js | 3000 |
| `@video-meet/api` | `apps/api` | NestJS  | 3001 |

## Getting started

```bash
npm install
npm run dev          # web + api together
npm run dev:web      # only web
npm run dev:api      # only api
```

## Scripts (root)

- `npm run build` — build all apps
- `npm run lint` / `npm run lint:fix` — ESLint in all apps
- `npm run typecheck` — TypeScript check in all apps
- `npm test` — tests in all apps
- `npm run format` / `npm run format:check` — Prettier for the whole repo

Run a script in one app: `npm run <script> -w @video-meet/api`.
