---
name: prd
description: 'Creates a PRD (product requirements document) for a feature of video-meet and saves it to docs/prd/. Use when the requirements of a new feature must be written down before implementation: "write a PRD", "describe the requirements", "spec this feature", "ТЗ", "требования к фиче", "опиши фичу перед реализацией". Not for implementing the feature or for architecture docs of existing code.'
---

# PRD for a feature

A PRD fixes **what** the feature does and **why**, and how we know it is done, before anyone writes code. It is the input for implementation: every requirement in it must be specific enough to build and to check.

The output is one Markdown file: `docs/prd/<feature-slug>.md` at the repo root (kebab-case slug, e.g. `docs/prd/room-chat.md`). Create `docs/prd/` if it does not exist. Write the PRD in the language the user writes in.

## Workflow

### 1. Understand the request

Read what the user gave you and learn the current state of the project so the PRD fits what exists:

- `README.md`, root `CLAUDE.md`, `apps/web/CLAUDE.md`, `apps/api/AGENTS.md` — stack, apps, conventions;
- the code the feature touches: `apps/api/src/` modules, `apps/api/prisma/schema.prisma`, `apps/web/src/` slices (FSD), `apps/web/app/` routes;
- existing PRDs in `docs/prd/` — do not duplicate a feature; link related ones.

### 2. Ask what you cannot infer

If the problem, the users, the scope or a key behaviour is unclear, ask **before** writing — one round, at most 3–5 short questions, each with a suggested default (use `AskUserQuestion` when available). Typical gaps:

- who uses it and what problem it solves;
- what is in scope for the first version and what is explicitly not;
- edge cases with product impact (permissions, limits, offline/reconnect, empty states);
- constraints: deadline, must-use technology, compatibility.

Do not ask about things you can decide from the code or from common sense: pick a sensible default and record it under **Assumptions**.

### 3. Write the PRD

Use the template below. Rules:

- **Requirements are testable.** "Fast" → "the room opens in under 2 s on a 10 Mbit/s connection". Every functional requirement has an ID (`FR-1`, `FR-2`, …) and a priority: **Must** (v1 is not done without it), **Should**, **Could**.
- **Acceptance criteria** use Given / When / Then and reference the requirement IDs.
- **What, not how.** Describe behaviour and contracts; leave file layout and code design to implementation. The _Technical notes_ section only lists the affected parts (API module, WebSocket events, DB entities, FSD slices, env variables) and known risks.
- **Non-goals are explicit.** Everything that a reader might expect but v1 will not do goes there.
- **Unknowns are visible.** Do not invent answers: put them in _Open questions_ with an owner or a proposed default.
- Keep it short and factual; drop a section's body to "—" when it does not apply rather than padding it.

### 4. Check and hand over

Before finishing, verify:

- every user story is covered by at least one FR, every Must FR by at least one acceptance criterion;
- no requirement contradicts the stack or conventions in the docs (FSD in web, NestJS modules in api, Prisma/Postgres);
- status is `Draft` unless the user approved it.

Then tell the user the file path, a 2–3 line summary, and the open questions that block implementation. Do not start implementing in the same step unless asked.

## Template

```markdown
# PRD: <Feature name>

| Field   | Value                        |
| ------- | ---------------------------- |
| Status  | Draft / Approved / Done      |
| Author  | <name>                       |
| Created | <YYYY-MM-DD>                 |
| Updated | <YYYY-MM-DD>                 |
| Related | <links to PRDs, issues, PRs> |

## 1. Summary

Two or three sentences: what we build and the result for the user.

## 2. Problem and context

What hurts today, for whom, and why now. Current behaviour of the product, if any.

## 3. Goals and success metrics

- Goal → how it is measured (metric, target value).

## 4. Non-goals

- What this version deliberately does not do.

## 5. Users and user stories

- As a <role>, I want <action>, so that <value>.

## 6. Functional requirements

| ID   | Requirement                  | Priority |
| ---- | ---------------------------- | -------- |
| FR-1 | The system <does something>. | Must     |

## 7. Non-functional requirements

Performance, security and privacy, accessibility, supported browsers and devices, limits (participants, file sizes, rate limits), reliability (reconnect, failure behaviour).

## 8. UX and flows

Main flow step by step, alternative and error flows, empty/loading/error states. Links to mockups, if any.

## 9. Acceptance criteria

- **AC-1 (FR-1):** Given <state>, when <action>, then <observable result>.

## 10. Technical notes

- **API:** new or changed endpoints / NestJS modules.
- **Real-time:** WebSocket / WebRTC events.
- **Data:** Prisma models and migrations.
- **Web:** affected FSD layers and slices, routes.
- **Config:** new env variables.
- **Risks:** what may go wrong and the mitigation.

## 11. Assumptions and dependencies

- Assumptions made while writing; external services or features this depends on.

## 12. Open questions

- [ ] Question — owner / proposed default.

## 13. Rollout

Phases or milestones, feature flag, migration of existing data, what "done" means for release.
```
