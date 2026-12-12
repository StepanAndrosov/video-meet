---
name: issues
description: 'Creates a GitHub backlog from a plan in docs/plan/: one milestone per phase and one issue per task of the phase. Use when a plan with phases is ready and the work must be tracked on GitHub: "create issues from the plan", "make a backlog", "push the plan to GitHub", "создай issues по плану", "заведи бэклог на GitHub", "создай milestone и задачи". Not for writing a PRD (prd skill), splitting a PRD into phases (plan-phase skill) or implementing a phase.'
---

# GitHub issues from a plan

A plan (`docs/plan/<feature-slug>.md`, written with the `plan-phase` skill) becomes a backlog on GitHub:

- **one milestone per phase** — a phase is one branch and one PR, so its milestone is the PR's scope;
- **one issue per task** of the phase — the tasks are derived from the phase's _Scope_ (step 2);
- **dependencies** between phases become links between milestones; the order of tasks inside a phase becomes links between issues;
- the milestone and issue numbers are **written back into the plan**, so the plan and GitHub point at each other and a second run updates instead of duplicating.

If there is no plan for the feature, stop and suggest the `plan-phase` skill (and the `prd` skill if there is no PRD either).

Creating milestones and issues is visible to everyone with access to the repository: show the user what will be created and get a confirmation before the first write to GitHub.

## Workflow

### 1. Check the tools

Run each check alone:

```bash
gh --version
gh auth status
gh repo view --json nameWithOwner,hasIssuesEnabled,defaultBranchRef
```

- No `gh`: ask the user to install and sign in (`! brew install gh`, then `! gh auth login`). Do not fall back to raw `curl` with a token.
- Not signed in, no access, or issues disabled: stop and tell the user what `gh` printed.
- Use the repository `gh` resolves from `origin` unless the user names another one.

### 2. Read the plan and split phases into tasks

From `docs/plan/<slug>.md` take:

- the title (`# Plan: <name>`) and the PRD link from the header table;
- the phases table: number, name, _Covers_, _Depends on_, _Status_, and the _Milestone_ column if it exists (a previous run);
- for every phase, its section under _Phase details_: goal, covers, depends on, branch, scope, out of scope, verification, done when, and the _Milestone_ / _Issues_ lines if they exist;
- _Risks and open questions_: which of them block which phase.

Write all GitHub texts in the language of the plan.

Skip phases with status `Done`. A phase that already has a milestone in the plan is **updated**, not created again (step 5).

**Tasks.** If a phase section already has an _Issues_ list (a previous run), its tasks are those items. Otherwise derive them from the phase's _Scope_:

- a task is one piece of work that can be reviewed as a unit and ends with something checkable: a docker-compose service, a Prisma model with its migration, a NestJS module, an endpoint (or a group of endpoints of one command/query), a FSD slice, a page;
- start from one task per _Scope_ bullet; split a bullet that holds several independent things (e.g. three endpoints with different handlers), merge bullets that make no sense alone;
- _Config_ (env variables) and _Docs_ are not tasks of their own: attach each env variable and doc update to the task that introduces it, so every task leaves the docs true;
- for each task take from the plan: its tests (from _Verification_), its items of _Done when_, and the FR / AC it covers; a plan-level check that spans the whole phase (e.g. a full e2e cycle, the UI review with Playwright) becomes a task of its own at the end of the phase, or goes to the last task;
- order the tasks inside the phase and note which task depends on which (e.g. the endpoint depends on the model);
- aim for 2–6 tasks per phase; one task is fine for a small phase. If a phase needs many more, say so in the preview and suggest splitting the phase with the `plan-phase` skill.

Do not invent work the plan does not have; if a task needs a decision the plan leaves open, put it in the task's _Open questions_.

### 3. Find what already exists

```bash
gh api "repos/{owner}/{repo}/milestones?state=all&per_page=100" --jq '.[] | {number, title, state, html_url}'
gh issue list --state all --milestone "<milestone title>" --limit 200 --json number,title,state
gh label list --limit 200 --json name
```

Match an existing milestone by number from the plan or, if the plan has none, by exact title; match existing issues by number from the plan or by exact title inside the milestone. Never create a second milestone for a phase or a second issue for a task that already has one.

### 4. Prepare and confirm

Build everything first, then show the user one preview and wait for a yes:

- **Milestones**, one per phase — title: `<Feature> · <n>. <phase name>` (e.g. `Загрузка записи встречи · 2. API загрузки и удаления записи`); description: the phase goal, _Covers_, _Depends on_ as the titles of the milestones it depends on, the branch, and links to the phase section of the plan and to the PRD. No due date unless the user gives one.
- **Labels** — reuse existing ones; create only the missing ones from this set, with a short description:
  - area: `api`, `web`, `infra`, `docs` — from the task's part of the scope (a task can have several);
  - priority: `must`, `should` — `should` if the phase covers only Should / Could FRs, otherwise `must`;
  - `blocked` — the task depends on an open issue, its phase depends on a phase whose milestone still has open issues, or an open question in the plan blocks it.
- **Issues**, one per task — title: a short imperative line naming the task, without the feature name (the milestone carries it), e.g. `MinIO в docker-compose: бакет, CORS, lifecycle`; body: the template below; milestone and labels as above. No assignees, projects or due dates unless the user asks.

The preview lists per milestone: title, depends on, and its issues with title, labels, depends on. It also says which milestones and issues will be updated instead of created.

### 5. Create on GitHub

Create the milestones in dependency order of the phases (a topological order), and inside a milestone create the issues in task order, so an issue's dependencies already have numbers when its body is written.

```bash
# milestone (gh has no milestone command); keep "number" and "html_url" from the answer
gh api "repos/{owner}/{repo}/milestones" -f title="<title>" -f description="<description>"

# update an existing milestone
gh api -X PATCH "repos/{owner}/{repo}/milestones/<number>" -f title="<title>" -f description="<description>"

# label
gh label create "<name>" --description "<text>" --color "<hex>"

# issue: write the body to a file in the scratchpad, not to the repo
gh issue create --title "<title>" --body-file <file> --milestone "<milestone title>" --label "api,must"

# update an existing issue
gh issue edit <number> --title "<title>" --body-file <file> --milestone "<milestone title>" --add-label "<labels>"
```

Dependencies:

- between phases: in the milestone description, as links to the milestones it depends on; the first tasks of a dependent phase also list them in their _Depends on_ line;
- between tasks: always as text in the body (_Depends on: #12, #14_) — GitHub links them both ways;
- also as GitHub's native "blocked by" relation between issues when the repository supports it (`gh api repos/{owner}/{repo}/issues/<n>/dependencies/blocked_by -F issue_id=<id of the blocking issue>`, where `id` is the numeric `id` from `gh api repos/{owner}/{repo}/issues/<blocking number> --jq .id`, not the number). If the call fails, keep the text link and mention it in the summary; do not retry in a loop.

If a call fails halfway, stop, report what was created (with numbers) and what was not. Do not delete what was created; a second run picks it up through step 3.

### 6. Write the numbers back into the plan

In `docs/plan/<slug>.md`:

- add a _Milestone_ column to the phases table with `[#<number>](<milestone url>)` per phase;
- under each phase's _Branch_ line add `- **Milestone:** [<title>](<milestone url>)` and `- **Issues:**` with one sub-item per task: `#<number> <task title>`;
- set `Updated` to today.

Leave everything else in the plan as it is. Do not commit unless the user asks.

### 7. Hand over

Tell the user: per milestone its URL and issues as `#<n> <title>` with their dependencies, which issues can be started now (no open dependencies), which were updated instead of created, and anything that failed (labels, native dependencies). Remind them that the phase's PR closes all issues of its milestone (`Closes #a, #b, …` in the PR body). Do not start implementing unless asked.

## Milestone description template

GitHub renders milestone descriptions as Markdown; keep it short.

```markdown
<Goal of the phase, one or two sentences from the plan.>

**Covers:** FR-…, AC-…
**Depends on:** [<milestone title>](<milestone url>) / —
**Branch:** `feat/<…>`
**Plan:** [Phase <n>: <name>](<repo url>/blob/<default branch>/docs/plan/<slug>.md#phase-<n>-<anchor>) · **PRD:** [<feature>](<repo url>/blob/<default branch>/docs/prd/<slug>.md)
```

## Issue body template

Reference the plan and the PRD instead of copying them: the issue says what the task is and when it is done; the plan section holds the details. Links point at the default branch, so remind the user if the plan or the PRD is not pushed there yet: links to them will not resolve until it is.

```markdown
<What the task delivers, one or two sentences.>

**Phase:** [<n>. <phase name>](<plan url>#phase-<n>-<anchor>) — milestone <milestone title>
**Covers:** FR-…, AC-… / —
**Depends on:** #… / —
**Branch:** `feat/<…>` (the phase branch; all tasks of the phase go into one PR)

## Scope

<The modules, endpoints, models, slices, env variables and docs this task touches, one line each.>

## Verification

<The tests this task adds and its manual / UI checks, from the plan.>

## Done when

- [ ] <The plan's checklist items that belong to this task, one per line.>
- [ ] `npm run lint` and `npm test` pass
- [ ] Docs this task makes stale are updated (root `CLAUDE.md` rules)

<If an open question from the plan blocks this task:>
## Open questions

- [ ] <Question> — proposed default: <…>
```

## Rules

- One milestone per phase, one issue per task. A milestone never spans two phases; an issue never spans two phases.
- Every item of a phase's _Scope_, _Verification_ and _Done when_ ends up in exactly one issue of its milestone.
- Do not close, delete or reopen issues and milestones; this skill only creates and updates.
- Do not change the repository's labels that already exist (name, color, description).
- Issue bodies are written to the scratchpad directory, never into the repo.
