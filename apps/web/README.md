# @video-meet/web

Next.js frontend (App Router, TypeScript, Tailwind CSS v4, HeroUI v3). Runs on http://localhost:3000.

```bash
npm run dev    # dev server
npm run build  # production build
npm run start  # serve production build
npm run lint   # ESLint (eslint-config-next)
npm run lint:fsd  # Steiger: Feature-Sliced Design rules
npm test       # unit tests (Vitest)
```

## Structure

Feature-Sliced Design: Next.js routes in `app/` re-export pages from `src/` layers (`_app`, `_pages`, `entities`, `shared`; `widgets`, `features` when needed). Rules: `.claude/skills/fsd/SKILL.md`.

## Environment

| Variable                               | Required | Default                 | Purpose                                                                                         |
| -------------------------------------- | -------- | ----------------------- | ----------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`                  | no       | `http://localhost:3001` | Base URL of `apps/api` (REST)                                                                   |
| `NEXT_PUBLIC_RECORDING_MAX_SIZE_BYTES` | no       | `2147483648`            | Largest recording the upload accepts, bytes; keep equal to the API's `RECORDING_MAX_SIZE_BYTES` |

## Pages

- `/` — home, signed-in users only (otherwise redirects to `/login`): avatar and greeting with the user's name (`GET /users/me`), linking to `/profile`; when the profile fails to load or does not come in 15 s, the login from the token is shown and the rest of the page works; list of the user's meetings (`GET /meetings`) with title, date and role (owner / invited), each linking to its page, an empty state, "Create meeting" button (no action yet), sign out. A `401` from the API clears the token and redirects to `/login`.
- `/meetings/:id` — meeting page, signed-in users only: title, date, owner and participants (`GET /meetings/:id`). The API returns user ids only, so the current user is shown as "You" and others by id. "Meeting not found" when the API answers `404` (someone else's or missing meeting) or `400` (malformed id); error with "Retry"; a `401` redirects to `/login`. Below it, the "Recording" block (`GET /meetings/:id/recording`, a separate request): file name, size, upload date and status (Uploading / Processing / Ready / Processing failed with the reason), `<video>` or `<audio>` by MIME type and "Download" through the signed URLs; "Playback is not available in this browser" with "Download" when the browser cannot play the file; empty states for the owner and for participants; skeleton; error with "Retry". While the recording is `uploading`/`uploaded`/`processing` the block asks again every 5 s and stops in `ready`/`failed`; the status is announced through a `role="status"` live region. The signed URLs already shown are kept across repeats (so the player does not reload) and renewed shortly before they expire; expired ones are renewed when the player or the link hits them. The owner uploads the recording from the same block: drag a file onto the area or "Choose file" (keyboard: Enter/Space); type (`mp4`, `webm`, `mov`, `mp3`, `m4a`, `wav`, `ogg`) and size are checked before anything is sent. The file goes straight to storage in parts through the presigned URLs (`POST …/recording`, `PUT` of each part, 3 at a time, each retried up to 3 times, `POST …/recording/complete`) with a progress bar announced every 10 %; "Cancel upload" aborts and sends `DELETE …/recording`; after a failure, "The upload was interrupted" with "Retry" (drops the partial upload and starts again) and "Cancel"; closing the tab during the upload asks first. "Delete recording" asks for confirmation, then sends `DELETE …/recording`. A `failed` recording has "Retry processing" (`POST …/recording/retry`), after which polling follows it to `ready`/`failed`. "Replace recording" opens the file dialog, checks the chosen file (a refused one is reported and nothing is deleted), asks for confirmation, then sends `DELETE …/recording` and uploads the new file as above. When the recording is `uploading` but this tab is not uploading it (the tab was closed, another device), the owner sees "The upload was not finished" with "Start over" (choose a file, confirm, `DELETE …/recording`, upload) and "Delete recording"; the API drops such uploads after `RECORDING_STALE_UPLOAD_HOURS` (a day by default). Participants see neither the upload area nor the owner's buttons.
- `/profile` — the user's profile, signed-in users only (`GET /users/me`): avatar with initials, display name (the login when the name is not set) and login, "Edit profile", link to the home page. Skeleton; error with "Retry"; a `401` redirects to `/login`.
- `/profile/edit` — signed-in users only: the name form. The name is optional, up to 64 characters, checked in the browser by the API's rules; "Save" sends `PATCH /users/me`, then "Name saved" is announced through a `role="status"` live region. An empty name clears it. A save without an answer is given up after 15 s. An error is shown above the field and keeps the input, also when the save fails after the user has left the page; a `401` redirects to `/login`.
- `/login` — sign-in form: `POST /auth/login`, stores the access token in `localStorage` (`accessToken`) and redirects to `/`; a `401` shows "Wrong login or password".
- `/register` — sign-up form: `POST /auth/register`, stores the access token and redirects to `/`.

Auth is client-side: the token lives in `localStorage`, so `/`, `/profile`, `/profile/edit` and `/meetings/:id` render a skeleton on the server and check the token in the browser.
