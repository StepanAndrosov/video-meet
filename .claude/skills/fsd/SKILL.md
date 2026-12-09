---
name: fsd
description: 'Feature-Sliced Design (FSD v2.1) rules for the Next.js frontend in apps/web. Use for ANY frontend task in apps/web: adding or changing a page, route, component, form, API call, hook, store or util; deciding where a file goes; refactoring or reviewing web code. Keywords: FSD, feature-sliced, layers, slices, segments, public API, _pages, widgets, features, entities, shared, steiger.'
---

# Feature-Sliced Design in `apps/web`

`apps/web` follows [Feature-Sliced Design](https://feature-sliced.design/docs/get-started/overview) adapted for the Next.js App Router ([FSD with Next.js](https://feature-sliced.design/docs/guides/tech/with-nextjs)). Read this before writing frontend code, place every new file by the rules below, and finish with `npm run lint:fsd`.

## Project layout

```
apps/web/
├── app/                    # Next.js routing ONLY: thin re-exports, no logic
│   ├── layout.tsx          # export { RootLayout as default, metadata } from '@/_app/layout';
│   ├── page.tsx            # export { HomePage as default } from '@/_pages/home';
│   ├── register/page.tsx   # export { RegisterPage as default, … } from '@/_pages/auth';
│   └── favicon.ico         # file conventions (favicon, robots, opengraph-image) stay here
├── src/                    # FSD code only
│   ├── _app/               # layer "app"
│   ├── _pages/             # layer "pages"
│   ├── widgets/
│   ├── features/
│   ├── entities/
│   └── shared/
└── steiger.config.mjs      # FSD linter
```

- `_app` and `_pages` carry an underscore because Next.js would treat `src/app` / `src/pages` as router folders. Never create `src/app` or `src/pages`.
- Files in `app/` only re-export from `@/_pages/<slice>` or `@/_app/<segment>`: `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `not-found.tsx`, `route.ts`. Route params are read in the page component in `_pages`, which receives the props Next passes.
- `middleware.ts` / `instrumentation.ts` go in the `apps/web` root, next to `app/`.
- Route handlers live in `src/_app/api-routes/` and are re-exported from `app/**/route.ts` (`export { getX as GET } from '@/_app/api-routes';`). Business endpoints belong in `apps/api`, not here.
- Create a layer folder only when the first slice needs it. Empty layers are not kept.

## Layers (top → bottom)

| Layer      | Slices? | Holds                                                                                                                                        |
| ---------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `_app`     | no      | App-wide setup: root layout, global styles, providers, api-routes. Segments: `layout`, `styles`, `providers`, `api-routes`. No `ui` segment. |
| `_pages`   | yes     | One slice per page or group of close pages (`auth` = login + register). Page UI, its forms, page-only requests and logic.                    |
| `widgets`  | yes     | Large self-contained UI blocks **reused on several pages** (header, sidebar, meeting list).                                                  |
| `features` | yes     | User interactions with business value **reused on several pages** (join-meeting button, logout).                                             |
| `entities` | yes     | Business concepts reused across slices (`meeting`, `participant`): their model, UI cards, types.                                             |
| `shared`   | no      | No business logic. `api` (client, endpoints, DTOs, token), `ui` (wrappers over HeroUI), `lib`, `config`, `routes`.                           |

`processes` is deprecated: never create it.

### The import rule

A module may import only from layers **strictly below** its own. Two slices on the same layer must not import each other (no `features/a` → `features/b`). Inside `_app` and `shared` (no slices), segments may import each other.

When two slices need each other:

1. Compose them one level up: the page renders both, passing data or render props (`<MeetingCard renderActions={() => <JoinButton />} />`).
2. Move the shared domain logic (no UI) down into an entity or `shared`.
3. Merge slices that always change together.
4. Only between entities and only as a last resort: `entities/a/@x/b.ts`, a public API of `a` meant for `b`.

## Pages first: where new code goes

Start low-commitment and extract only on real reuse ([excessive entities](https://feature-sliced.design/docs/guides/issues/excessive-entities)):

1. New code lives in the page slice that needs it (`_pages/<page>/ui|model|api`). A page slice may be large; that is fine.
2. A second page needs the same UI block → move it to `widgets/`. The same user action → `features/`. The same business model → `entities/`.
3. Request functions and their DTO types go in `shared/api/endpoints/<resource>.ts` when more than one slice calls them; a request only one slice uses may sit in that slice's `api` segment.
4. Not everything is a feature or entity. A thin client may have no `entities` at all. Auth tokens and DTOs belong in `shared/api`, not in a `user` entity.

## Segments

Name segments by **purpose**, never by kind (`components`, `hooks`, `types`, `utils`, `helpers` are forbidden):

| Segment  | Holds                                                             |
| -------- | ----------------------------------------------------------------- |
| `ui`     | Components, their styles and formatters                           |
| `model`  | State, validation rules and schemas, business logic, domain types |
| `api`    | Request functions, request/response types, mappers from DTOs      |
| `lib`    | Internal helpers the slice's other segments use                   |
| `config` | Constants, feature flags                                          |

In `shared`, `lib` is grouped by topic (`shared/lib/date`, `shared/lib/format-duration`), each with its own `index.ts`.

## Public API

- Every slice has `index.ts` at its root; outside code imports only from it: `@/_pages/auth`, `@/entities/meeting`. No deep imports (`@/entities/meeting/ui/card`).
- No `index.ts` inside a slice's segments and none at layer level (`src/features/index.ts`).
- Named re-exports only: `export { MeetingCard } from './ui/meeting-card';`. Never `export *`.
- In `shared`, each segment has its own `index.ts` (`@/shared/api`, `@/shared/config`). `shared/ui` and `shared/lib` get one `index.ts` **per component / library**: `@/shared/ui/user-avatar`, never a barrel `@/shared/ui`.
- Inside a slice, use relative imports (`'../model/credentials-rules'`). Across slices and layers, use the `@/` alias (`@/*` → `src/*`).
- Server-only code (secrets, `server-only`, DB) that would break a client bundle goes behind a separate `index.server.ts`; `index.ts` stays client-safe.

## Next.js and HeroUI specifics

- Page components in `_pages/*/ui` are Server Components by default. Interactive parts (forms, state, event handlers) are separate files with `'use client'` in the same `ui` segment.
- `metadata` / `generateMetadata` are exported from the page slice and re-exported by `app/**/page.tsx` (`export { RegisterPage as default, registerMetadata as metadata } from '@/_pages/auth';`).
- HeroUI is imported directly from `@heroui/react` anywhere. Add a `shared/ui/<name>` wrapper only for a project-specific composition reused by several slices.
- Global CSS lives in `src/_app/styles/` and is imported once by the root layout.

## Naming

- Folders and files: kebab-case (`register-form.tsx`, `credentials-rules.ts`). Components: PascalCase exports.
- Slice names are business words (`auth`, `meeting-room`, `meetings`), not technical ones.

## Checklist before finishing a frontend task

1. Every new file sits in the layer and segment the rules above give; nothing new in `app/` but re-exports.
2. Imports go only downward; cross-slice imports use the public API.
3. `npm run lint:fsd` (Steiger), `npm run lint` and `npm run typecheck` pass in `apps/web`.
4. A new slice, layer or `shared` segment is reflected in the Layout section of `apps/web/CLAUDE.md`.

## Steiger

`steiger.config.mjs` uses `@feature-sliced/steiger-plugin` (`recommended`), with `fsd/typo-in-layer-name` off (for `_app` / `_pages`) and `fsd/no-wildcard-exports`, `fsd/no-cross-imports` on. Do not silence a rule to make a check pass: move the code instead. If an exception is truly needed, scope it with `files` in the config and say why in a comment.

## Sources

- Overview: https://feature-sliced.design/docs/get-started/overview
- Layers: https://feature-sliced.design/docs/reference/layers
- Slices and segments: https://feature-sliced.design/docs/reference/slices-segments
- Public API: https://feature-sliced.design/docs/reference/public-api
- Cross-imports: https://feature-sliced.design/docs/guides/issues/cross-imports
- Next.js: https://feature-sliced.design/docs/guides/tech/with-nextjs
- Auth: https://feature-sliced.design/docs/guides/examples/auth
- API requests: https://feature-sliced.design/docs/guides/examples/api-requests
- Steiger: https://github.com/feature-sliced/steiger
