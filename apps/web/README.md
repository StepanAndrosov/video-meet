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

- `/` — home, signed-in users only (otherwise redirects to `/login`): greeting with the user's login, list of the user's meetings (`GET /meetings`) with title, date and role (owner / invited), each linking to its page, an empty state, "Create meeting" button (no action yet), sign out. A `401` from the API clears the token and redirects to `/login`.
- `/meetings/:id` — meeting page, signed-in users only: title, date, owner and participants (`GET /meetings/:id`). The API returns user ids only, so the current user is shown as "You" and others by id. "Meeting not found" when the API answers `404` (someone else's or missing meeting) or `400` (malformed id); error with "Retry"; a `401` redirects to `/login`. Below it, the "Recording" block (`GET /meetings/:id/recording`, a separate request): file name, size, upload date and status (Uploading / Processing / Ready / Processing failed with the reason), `<video>` or `<audio>` by MIME type and "Download" through the signed URLs; "Playback is not available in this browser" with "Download" when the browser cannot play the file; empty states for the owner and for participants; skeleton; error with "Retry". While the recording is `uploading`/`uploaded`/`processing` the block asks again every 5 s and stops in `ready`/`failed`; the status is announced through a `role="status"` live region. The signed URLs already shown are kept across repeats (so the player does not reload) and renewed shortly before they expire; expired ones are renewed when the player or the link hits them.
- `/login` — sign-in form: `POST /auth/login`, stores the access token in `localStorage` (`accessToken`) and redirects to `/`; a `401` shows "Wrong login or password".
- `/register` — sign-up form: `POST /auth/register`, stores the access token and redirects to `/`.

Auth is client-side: the token lives in `localStorage`, so `/` and `/meetings/:id` render a skeleton on the server and checks the token in the browser.
