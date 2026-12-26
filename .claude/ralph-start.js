// Starts the "ralph" loop: opens Claude Code with the `prompt` from
// .claude/ralph.config.json. The following issues are handed out by hooks/stop.js.
// Extra arguments go to claude: node .claude/ralph-start.js --permission-mode auto
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'ralph.config.json');

function readPrompt() {
  const { active, milestone, branch, prompt } = JSON.parse(
    fs.readFileSync(CONFIG_PATH, 'utf8'),
  );
  // Without these the stop hook does not continue the loop.
  if (!active) throw new Error('цикл выключен, поставь "active": true');
  if (!milestone) throw new Error('не указан "milestone"');
  if (!prompt) throw new Error('не указан "prompt"');

  return prompt
    .replaceAll('{milestone}', milestone)
    .replaceAll('{branch}', branch || 'текущей ветке');
}

try {
  // The prompt goes first: options that take a list would swallow it.
  const args = [readPrompt(), ...process.argv.slice(2)];
  const { status, error } = spawnSync('claude', args, {
    cwd: ROOT,
    stdio: 'inherit',
    // Hooks inherit it: hooks/stop.js ignores sessions started without it.
    env: { ...process.env, RALPH_LOOP: '1' },
  });
  if (error) throw error;
  process.exitCode = status ?? 1;
} catch (error) {
  console.error(
    `Ralph: не удалось запустить (${CONFIG_PATH}): ${error.message}`,
  );
  process.exitCode = 1;
}
