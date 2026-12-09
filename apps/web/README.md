# @video-meet/web

Next.js frontend (App Router, TypeScript, Tailwind CSS v4, HeroUI v3). Runs on http://localhost:3000.

```bash
npm run dev    # dev server
npm run build  # production build
npm run start  # serve production build
npm run lint   # ESLint (eslint-config-next)
npm run lint:fsd  # Steiger: Feature-Sliced Design rules
```

## Structure

Feature-Sliced Design: Next.js routes in `app/` re-export pages from `src/` layers (`_app`, `_pages`, `shared`; `widgets`, `features`, `entities` when needed). Rules: `.claude/skills/fsd/SKILL.md`.

## Environment

| Variable              | Required | Default                 | Purpose                       |
| --------------------- | -------- | ----------------------- | ----------------------------- |
| `NEXT_PUBLIC_API_URL` | no       | `http://localhost:3001` | Base URL of `apps/api` (REST) |

## Pages

- `/` — home placeholder.
- `/register` — sign-up form: `POST /auth/register`, stores the access token in `localStorage` (`accessToken`) and redirects to `/`.
