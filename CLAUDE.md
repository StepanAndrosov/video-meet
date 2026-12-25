# video-meet

npm-workspaces monorepo: `apps/web` (Next.js) and `apps/api` (NestJS). `docker-compose.yml` runs Postgres, MinIO (S3-compatible storage for meeting recordings, bucket set up by the one-off `minio-init`) and Redis (BullMQ queues of recording processing and of the cleanup of abandoned uploads); `npm run db:up` starts them all. See `README.md` for scripts and ports; each app has its own `CLAUDE.md` / `AGENTS.md`. Husky's `.husky/pre-commit` runs `npm run lint` and `npm test` on every commit: keep both passing.

Requirements for a new feature are written before implementation with the `prd` skill (`.claude/skills/prd/SKILL.md`); PRDs live in `docs/prd/<feature-slug>.md`. A PRD is split into independent implementation phases with the `plan-phase` skill (`.claude/skills/plan-phase/SKILL.md`); plans live in `docs/plan/<feature-slug>.md`. A plan becomes a GitHub backlog (one milestone per phase, one issue per task of the phase, milestone and issue numbers written back into the plan) with the `issues` skill (`.claude/skills/issues/SKILL.md`).

Any task that touches `apps/web` starts by loading the `fsd` skill (`.claude/skills/fsd/SKILL.md`): the frontend follows Feature-Sliced Design.

Any change to the UI in `apps/web` (pages, components, forms, styles) is tested and reviewed before it is finished:

- load the `ui-ux-pro-max` skill (`.claude/skills/ui-ux-pro-max/SKILL.md`) and check the change against its rules (accessibility, touch targets, forms and feedback, layout, typography);
- run the app (`npm run dev`) and check the changed screens visually with the Playwright MCP tools (`mcp__playwright__*`): open the page, take screenshots and look at them, at desktop and mobile width (375px), and go through the interactions (submit, validation errors, loading and error states) in the browser;
- save every screenshot to `screenshots/` at the repo root (git-ignored): pass `mcp__playwright__browser_take_screenshot` a `filename` with the absolute path, e.g. `<repo root>/screenshots/login-error-375.png` (a relative name lands in `.playwright-mcp/`); name files `<page>-<state>-<width>.png`;
- fix the problems found, or list them in the summary.

## Keep documentation in sync with the architecture

When a change alters the project's architecture, update the documentation in the same change — not as a follow-up. Architecture changes include:

- adding, removing or renaming an app, package or workspace;
- new or removed modules, layers or top-level folders (e.g. a new NestJS module, a new FSD layer, slice or `shared` segment in web);
- a new framework, library or service the code depends on (database, queue, auth, UI kit, real-time/WebRTC stack);
- changes to how apps talk to each other: API routes, WebSocket events, ports, CORS, env variables;
- changes to commands, scripts, build, test or lint setup;
- changes to conventions described in the docs (module system, validation approach, test runner, import aliases).

Where to update:

| What changed                                 | Update                                     |
| -------------------------------------------- | ------------------------------------------ |
| Monorepo layout, apps, root scripts, ports   | `README.md`, this file                     |
| Web structure, config, conventions, commands | `apps/web/CLAUDE.md`, `apps/web/README.md` |
| API structure, modules, config, commands     | `apps/api/AGENTS.md`, `apps/api/README.md` |
| New env variable                             | README of the app that reads it            |

Rules:

- Before finishing a task, check whether any of the above changed; if so, edit the affected docs and mention it in the summary.
- Fix statements the change made false (stale paths, removed commands, "not a dependency yet" notes) rather than only appending.
- Keep docs short and factual: describe what exists, not plans.
- Do not edit the generated block between `<!-- BEGIN:nextjs-agent-rules -->` and `<!-- END:nextjs-agent-rules -->` in `apps/web/AGENTS.md`.

## Test user

Login: admin
Password: admin123
