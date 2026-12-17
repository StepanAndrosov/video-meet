---
name: plan-phase
description: 'Splits a PRD from docs/prd/ into independent implementation phases and saves the plan to docs/plan/. Use when a PRD exists and the work must be planned before coding: "make a plan from the PRD", "split the PRD into phases", "plan the implementation", "план реализации", "разбей PRD на фазы", "составь план по PRD". Not for writing requirements (use the prd skill) or for implementing a phase.'
---

# Implementation plan from a PRD

A plan turns a PRD into **phases**: pieces of work that can each be built, tested, reviewed and merged on their own. It fixes the order of work and what "done" means for each piece; it does not repeat the requirements.

The input is a PRD in `docs/prd/<feature-slug>.md`. The output is one Markdown file: `docs/plan/<feature-slug>.md` at the repo root, with the **same slug** as the PRD. Create `docs/plan/` if it does not exist. Write the plan in the language the user writes in.

If there is no PRD for the feature, stop and suggest writing one with the `prd` skill first.

## What an independent phase is

A phase is good when all of these hold:

- **Mergeable alone.** After the phase the repo builds, `npm run lint` and `npm test` pass (the Husky pre-commit hook runs both), and nothing already working breaks. Unfinished UI is hidden (not linked, behind a flag) rather than broken.
- **Delivers checkable value.** It ends with something observable: an endpoint that answers, a screen that renders, a migration that applies, a test that passes. "Write the types" or "prepare the folders" is not a phase; fold it into the phase that uses it.
- **Vertical, not layered.** Prefer a thin end-to-end slice (DB → API → web for one behaviour) over "all backend, then all frontend". Split by layer only when a layer is really shared by several later phases (e.g. a Prisma model and its module).
- **Minimal coupling.** A phase depends only on phases listed in its _Depends on_; phases with no dependency on each other can be done in parallel or in any order. Aim for a shallow dependency graph: one foundation phase, then as many parallel phases as the PRD allows.
- **Small.** One pull request a reviewer can read in one sitting. If a phase touches many modules or slices, split it.

## Workflow

### 1. Read the PRD and the project

- The PRD: FR / AC IDs and priorities, non-goals, technical notes, open questions, rollout.
- The current code it affects, so phases fit what exists: `README.md`, root `CLAUDE.md`, `apps/web/CLAUDE.md`, `apps/api/AGENTS.md`, `apps/api/src/` modules, `apps/api/prisma/schema.prisma`, `apps/web/src/` FSD slices, `apps/web/app/` routes.
- Existing plans in `docs/plan/`: if a plan for this slug exists, update it instead of creating a second one.

### 2. Resolve blockers

If open questions in the PRD block the split (they change what a phase contains or the order), ask the user before writing — one round, at most 3–5 short questions, each with a proposed default (use `AskUserQuestion` when available). Questions that do not affect the split go to the plan's _Risks and open questions_ with the phase they block.

### 3. Split into phases

1. List the work each **Must** FR needs (data, API, real-time, web, config).
2. Find the shared foundation (models, modules, contracts used by several FRs) — usually Phase 1.
3. Group the rest into vertical slices around user-visible behaviour; Should / Could FRs go into later phases, after all Must ones.
4. Order phases by dependency, then by value and risk: put the riskiest unknown (e.g. a new library, WebRTC/media behaviour) early.
5. For each phase write the template entry: FRs and ACs it covers, scope, affected parts, how to verify it, what it depends on.

Rules:

- **Reference, do not copy.** Cite `FR-n` / `AC-n` from the PRD instead of restating requirements.
- **Scope, not code.** Name the affected modules, endpoints, events, models, FSD slices and env variables; leave function-level design to implementation.
- **Verification is concrete.** Each phase lists the tests to add (unit / e2e) and the manual check; a phase that changes UI in `apps/web` includes the UI review required by root `CLAUDE.md` (ui-ux-pro-max rules, Playwright screenshots at desktop and 375px).
- **Docs travel with the phase.** If a phase changes the architecture (new module, slice, dependency, route, env variable, script), its scope includes the doc updates listed in root `CLAUDE.md`.
- **Each phase is one branch and one PR**, suggest a branch name in the repo's style (`feat/...`, `refactor/...`).

### 4. Check and hand over

Before finishing, verify:

- every Must FR and every AC of the PRD is covered by at least one phase (fill the coverage table); FRs left out are listed as deferred with a reason;
- nothing in the plan contradicts the PRD's non-goals or the project's conventions;
- the dependency graph has no cycles, and each phase's _Depends on_ is accurate;
- status is `Draft` unless the user approved it.

Then tell the user the file path, the list of phases in one line each, which can run in parallel, and the open questions that block a phase. Do not start implementing unless asked.

## Template

```markdown
# Plan: <Feature name>

| Field   | Value                                  |
| ------- | -------------------------------------- |
| Status  | Draft / Approved / In progress / Done  |
| PRD     | [docs/prd/<slug>.md](../prd/<slug>.md) |
| Created | <YYYY-MM-DD>                           |
| Updated | <YYYY-MM-DD>                           |

## 1. Overview

Two or three sentences: how the work is split and why in this order.

## 2. Phases

| #   | Phase  | Covers     | Depends on | Status |
| --- | ------ | ---------- | ---------- | ------ |
| 1   | <name> | FR-1, FR-2 | —          | Todo   |
| 2   | <name> | FR-3       | 1          | Todo   |
| 3   | <name> | FR-4       | 1          | Todo   |

Dependency graph: `1 → {2, 3}` (2 and 3 can run in parallel).

## 3. Phase details

### Phase 1: <name>

- **Goal:** what is observable when the phase is merged.
- **Covers:** FR-…, AC-…
- **Depends on:** — / Phase N
- **Branch:** `feat/<slug>-<phase>`
- **Scope:**
  - API: modules, endpoints, DTOs.
  - Real-time: WebSocket / WebRTC events.
  - Data: Prisma models, migrations.
  - Web: FSD layers and slices, routes.
  - Config: env variables.
  - Docs: files to update.
- **Out of scope:** what is left for later phases.
- **Verification:** tests to add; manual check; UI review if UI changed.
- **Done when:** checklist the reviewer can tick.

## 4. Requirement coverage

| Requirement | Phase |
| ----------- | ----- |
| FR-1        | 1     |
| AC-1        | 1     |

Deferred: FR-… — reason.

## 5. Risks and open questions

- [ ] Question or risk — blocks phase N — owner / proposed default.
```
