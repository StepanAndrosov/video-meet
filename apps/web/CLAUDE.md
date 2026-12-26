@AGENTS.md

# @video-meet/web

Next.js 16 frontend (App Router, React 19, TypeScript strict) in the `video-meet` npm-workspaces monorepo. Dev server: http://localhost:3000. The backend is `apps/api` (NestJS) on http://localhost:3001; its CORS allows only `WEB_ORIGIN` (default `http://localhost:3000`).

## Commands

Run from `apps/web`, or from the repo root with `-w @video-meet/web`:

```bash
npm run dev        # next dev --port 3000
npm run build      # production build
npm run lint       # ESLint (eslint-config-next: core-web-vitals + typescript)
npm run lint:fsd   # Steiger: FSD layers, imports and public APIs (steiger.config.mjs)
npm run typecheck  # next typegen && tsc --noEmit
npm test           # Vitest, once (vitest.config.ts)
```

Unit tests are `*.spec.ts` files next to the code they cover, run in Node without a DOM: they cover logic (`model`, `lib`), while components are checked in the browser. Formatting is Prettier from the repo root (`npm run format`).

## Architecture: Feature-Sliced Design

**Before any frontend task, load the `fsd` skill** (`.claude/skills/fsd/SKILL.md` at the repo root) and place code by its rules; finish with `npm run lint:fsd`.

**After any UI change, review it with the `ui-ux-pro-max` skill** and check the changed screens visually with Playwright MCP (`npm run dev`, screenshots at desktop and 375px width, error and loading states; screenshots go to the repo-root `screenshots/` folder); see the root `CLAUDE.md`.

- `app/` (root of `apps/web`) — Next.js routing only: `layout.tsx`, `page.tsx`, `login/page.tsx`, `register/page.tsx`, `profile/page.tsx`, `profile/edit/page.tsx`, `meetings/[id]/page.tsx` re-export from FSD layers; `favicon.ico`.
- `src/_app/` — layer app: `layout/` (root layout, Geist fonts, `metadata`), `styles/` (`globals.css`).
- `src/_pages/` — layer pages: `home/` (`ui/home-page.tsx` server page + `ui/home-dashboard.tsx` client dashboard: meetings list, sign out; `ui/profile-link.tsx` avatar and greeting by name, links to `/profile`; `ui/meeting-list.tsx` links to `/meetings/:id`, empty state; `model/use-meetings.ts`; `model/shown-user.ts` falls back to the login from the token when the profile fails to load), `meeting/` (`ui/meeting-page.tsx` server page reading `params` inside `Suspense` + `ui/meeting-details.tsx` client card: title, date, owner, participants, skeleton, error with retry, "Meeting not found" for `404`/`400`; `ui/recording-section.tsx` "Recording" block: card, status chip in a `role="status"` live region, failure reason, "The upload was not finished" for the owner when the recording is `uploading` but not in this tab, empty states, skeleton, error with retry; `ui/recording-player.tsx` `<video>`/`<audio>` + "Download", fallback when the browser cannot play the file, resumes after renewed URLs; `ui/recording-upload.tsx` owner's upload area: drop zone + "Choose file" (hidden `<input type="file">`), progress with "Cancel upload", "Retry"/"Cancel" after an interruption; `ui/delete-recording-button.tsx` "Delete recording" with an `AlertDialog` confirmation; `ui/retry-processing-button.tsx` "Retry processing" of a `failed` recording; `ui/replace-recording-button.tsx` "Replace recording" (mode `restart`: "Start over" of an unfinished upload): choose and check a file, confirm, `DELETE`, then the page uploads it through `useRecordingUpload`; `model/use-meeting.ts`; `model/use-recording.ts` reads the recording separately, repeats every 5 s while it is in progress, keeps shown signed URLs and renews them before they expire, `update` shows a recording after an upload or delete; `model/recording-file.ts` type and size check mirroring the API's `recording-file.ts`; `model/use-recording-upload.ts` multipart upload: start, parts 3 at a time, complete, cancel (`DELETE`), retry, `beforeunload`; `lib/put-part.ts` part `PUT` through `XMLHttpRequest` for upload progress, up to 3 retries, returns the `ETag`; `lib/focus-recording-heading.ts` moves focus to the block's heading when the focused button goes away), `profile/` (`ui/profile-page.tsx` + `ui/profile-details.tsx` view: avatar, display name, login; `ui/edit-profile-page.tsx` + `ui/edit-profile.tsx` with `ui/name-form.tsx`, the name block saved on its own; `ui/profile-error.tsx`, `ui/back-link.tsx`; `model/use-profile.ts` `useRequiredProfile`: the profile plus the redirect to `/login`; `model/name-rules.ts` validation mirroring the API), `auth/` (`ui/login-page.tsx` + `ui/login-form.tsx`, `ui/register-page.tsx` + `ui/register-form.tsx`, `ui/fresh-on-visit.tsx` drops the forms' state, the password included, when the user leaves the page, `lib/use-leave-signal.ts` aborts the request they left behind, `model/credentials-rules.ts` validation mirroring the API).
- `src/shared/` — `api/` (`client.ts`: `request` fetch wrapper throwing `ApiError` with `status`, `authRequest` adding `Authorization: Bearer`; `endpoints/auth.ts` login/register, `endpoints/meetings.ts` `getMeetings`/`getMeeting`, `endpoints/recordings.ts` `getRecording` (`{ recording: null }` → `null`), `startRecordingUpload`, `completeRecordingUpload`, `deleteRecording`, `retryRecordingProcessing`, `endpoints/users.ts` `getProfile`/`updateProfile` (`/users/me`); `access-token.ts`: token in `localStorage`, change subscription, payload decoding), `config/` (`API_URL` from `NEXT_PUBLIC_API_URL`, default `http://localhost:3001`; `RECORDING_MAX_SIZE_BYTES` from `NEXT_PUBLIC_RECORDING_MAX_SIZE_BYTES`, default 2 GiB, kept equal to the API's limit), `lib/session` (`useSession` reads the stored token; `useRequireSession` for signed-in pages: redirects to `/login` without a valid token or after the page reports a `401`, and gives `signOut`), `lib/date` (`formatDateTime`), `lib/file-size` (`formatFileSize`, 1 KB = 1024 B).
- `src/entities/` — `user/` (`model/user-name.ts`: `getDisplayName`, the only place of the "name or login" rule, and `getInitials`; `model/use-profile.ts` `useProfile` loads the signed-in user's profile and resets when the page is hidden, because `cacheComponents` keeps the state of left pages; `ui/user-avatar.tsx` `UserAvatar`: image from the optional `imageUrl`, initials without it, while it loads or when it fails; hidden from screen readers, so show the display name next to it or label the control around it).
- No `widgets` or `features` yet: code moves there only when a second page reuses it.
- `_app` / `_pages` are underscored so Next does not read `src/app` / `src/pages` as router folders.
- `public/` — static assets. Import alias `@/*` → `src/*`; each slice is imported through its `index.ts`.

## Config to keep in mind

- npm workspaces hoist `next` to the repo root, so the docs mentioned in `AGENTS.md` are at `../../node_modules/next/dist/docs/` (there is no `apps/web/node_modules/next`).

- `next.config.ts` enables `cacheComponents` and `partialPrefetching`, so data fetching and caching follow the Cache Components model: check the Next.js docs before using `fetch` caching, `"use cache"`, dynamic APIs or `Suspense` boundaries.
- Layouts and pages use the global typed helpers (`LayoutProps<'/'>`, `PageProps<'/…'>`) generated by `next typegen`.
- Tailwind CSS v4 is loaded through the `@tailwindcss/turbopack` loader configured in `next.config.ts` (no `tailwind.config.*`, no PostCSS config). `@theme inline` in `src/_app/styles/globals.css` only maps the Geist fonts; color tokens come from `@heroui/styles`.

## UI

HeroUI v3 (`@heroui/react`, `@heroui/styles`, `tailwind-variants`) is the UI kit, built on Tailwind v4 + React Aria. Load the `heroui-react` skill (repo-root `.claude/skills/`) before building UI and use v3 APIs only: compound components (`Card.Header`), `onPress` instead of `onClick`, no `HeroUIProvider`, no `framer-motion`. Installed docs: `../../node_modules/@heroui/react/docs/`.

- `globals.css` imports `tailwindcss` then `@heroui/styles` (order matters); colors come from HeroUI's theme variables (`bg-background`, `text-foreground`, `accent`, …), not custom `:root` vars.
- Forms: HeroUI `Form` + `TextField` with native validation; client rules mirror the API's zod schemas (comment points to the schema), and server errors per field go through `Form`'s `validationErrors` (e.g. `409` → `login`).
- The theme is fixed to light via `class="light" data-theme="light"` on `<html>` in `src/_app/layout/root-layout.tsx`; switch both to `dark` together for dark mode.
