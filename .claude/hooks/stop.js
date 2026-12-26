// Stop hook ("ralph" loop): while the milestone from .claude/ralph.config.json has
// open issues, Claude is not allowed to stop and gets the next issue to implement.
// When all of them are closed, Claude is asked to open a pull request. The hook only
// reads GitHub. The loop runs only with `active: true` and a `milestone`, and only in
// a session started by .claude/ralph-start.js, which sets RALPH_LOOP=1.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const CONFIG_PATH = path.join(ROOT, '.claude/ralph.config.json');
// How many times in a row the same issue is handed out before the loop gives up.
const MAX_ATTEMPTS = 3;

const reply = (output) => console.log(JSON.stringify(output));

const run = (command, args) =>
  execFileSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 20_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

function getOpenIssues(milestone) {
  const output = run('gh', [
    ...['issue', 'list', '--state', 'open', '--limit', '200'],
    ...['--milestone', milestone, '--json', 'number,title'],
  ]);
  // Issues are created in the order of the plan, so dependencies come first.
  return JSON.parse(output).sort((a, b) => a.number - b.number);
}

const getStatePath = (sessionId) =>
  path.join(os.tmpdir(), `ralph-${sessionId}.json`);

function readState(sessionId) {
  try {
    return JSON.parse(fs.readFileSync(getStatePath(sessionId), 'utf8'));
  } catch {
    // The loop has not handed out an issue in this session yet.
    return {};
  }
}

const saveState = (sessionId, state) =>
  fs.writeFileSync(getStatePath(sessionId), JSON.stringify(state));

// A turn is one response of the model, as in `claude --max-turns`. The transcript
// stores a response as several lines with the same message id.
function countTurns(transcriptPath) {
  const ids = new Set();
  for (const line of fs.readFileSync(transcriptPath, 'utf8').split('\n')) {
    if (!line.includes('"assistant"')) continue;
    try {
      const { type, isSidechain, message } = JSON.parse(line);
      if (type === 'assistant' && !isSidechain) ids.add(message.id);
    } catch {
      // The last line may still be being written.
    }
  }
  return ids.size;
}

// All issues are closed: asks for a pull request, once per session.
function finish(sessionId, state, { milestone, branch, baseBranch }) {
  const done = `Ralph: в "${milestone}" нет открытых issues.`;
  // Without issues handed out in this session there is nothing to propose: the
  // milestone was finished earlier or its title is misspelled.
  if (!state.iterations) return reply({ systemMessage: done });

  const head = branch || run('git', ['branch', '--show-current']);
  if (!head || head === baseBranch) {
    return reply({
      systemMessage: `${done} PR не создан: нет отдельной ветки.`,
    });
  }

  const [pr] = JSON.parse(
    run('gh', [
      ...['pr', 'list', '--state', 'open', '--head', head],
      ...['--base', baseBranch, '--json', 'url'],
    ]),
  );
  if (pr) return reply({ systemMessage: `${done} PR: ${pr.url}` });
  if (state.prRequested) {
    return reply({ systemMessage: `${done} PR из "${head}" не создан.` });
  }

  saveState(sessionId, { ...state, prRequested: true });
  reply({
    decision: 'block',
    reason: [
      `Все issues из milestone "${milestone}" закрыты. Создай PR из ветки "${head}" в "${baseBranch}".`,
      `Проверь, что все изменения закоммичены, отправь ветку (git push -u origin ${head}) и выполни gh pr create --base ${baseBranch} --head ${head}. В описании перечисли, что сделано, закрытые issues и как это проверено. Не сливай PR. Если создать его нельзя, объясни причину.`,
    ].join('\n\n'),
  });
}

function main() {
  if (process.env.RALPH_LOOP !== '1') return;

  const {
    active = false,
    milestone,
    branch,
    baseBranch = 'dev',
    prompt,
    // A limit missing from the config is not applied.
    maxIterations = Infinity,
    maxTurns = Infinity,
  } = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  if (!active || !milestone) return;

  const input = JSON.parse(fs.readFileSync(0, 'utf8'));
  // A running subagent wakes Claude up by itself when it finishes.
  if (input.background_tasks?.some(({ type }) => type === 'subagent')) return;

  const issues = getOpenIssues(milestone);
  const state = readState(input.session_id);
  if (issues.length === 0) {
    finish(input.session_id, state, { milestone, branch, baseBranch });
    return;
  }

  // Both limits count from the first issue handed out in the session.
  const turns = countTurns(input.transcript_path);
  const { iterations = 0, startTurns = turns } = state;
  const usedTurns = turns - startTurns;
  const limit =
    (iterations >= maxIterations && `maxIterations (${maxIterations})`) ||
    (usedTurns >= maxTurns && `maxTurns (${usedTurns} из ${maxTurns})`);
  if (limit) {
    reply({
      systemMessage: `Ralph: достигнут лимит ${limit}, цикл остановлен. Открытых issues: ${issues.length}. Чтобы продолжить, начни новую сессию (/clear) или увеличь лимит.`,
    });
    return;
  }

  const [next] = issues;
  const attempt = state.issue === next.number ? state.attempt + 1 : 1;
  if (attempt > MAX_ATTEMPTS) {
    // Only the attempts are reset: the user's next message resumes the loop.
    saveState(input.session_id, { iterations, startTurns });
    reply({
      systemMessage: `Ralph: issue #${next.number} всё ещё открыта (попыток: ${MAX_ATTEMPTS}), цикл остановлен.`,
    });
    return;
  }
  saveState(input.session_id, {
    issue: next.number,
    attempt,
    iterations: iterations + 1,
    startTurns,
  });

  const reason = [
    prompt
      .replaceAll('{milestone}', milestone)
      .replaceAll('{branch}', branch || 'текущей ветке'),
    `Следующая issue: #${next.number} "${next.title}" (открыто: ${issues.length}). Полный текст: gh issue view ${next.number}`,
    branch && `Работай в ветке "${branch}"; если её нет, создай.`,
    // GitHub handles "closes #N" only in commits that reach the default branch.
    `Когда issue готова и проверена, сделай коммит с "closes #${next.number}" в сообщении и закрой её: gh issue close ${next.number}. Если выполнить её нельзя, не закрывай, а объясни причину.`,
  ];
  reply({ decision: 'block', reason: reason.filter(Boolean).join('\n\n') });
}

try {
  main();
} catch (error) {
  // Without GitHub or a valid config the loop ends instead of spinning.
  const details = error.stderr?.trim() || error.message;
  reply({ systemMessage: `Ralph: цикл остановлен из-за ошибки: ${details}` });
}
