import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import test from 'node:test';

test('publishing works from paths with spaces and Chinese characters without a shell', async (t) => {
  const workspace = await mkdtemp(join(tmpdir(), 'astro publish 测试 '));
  assert.ok(resolve(workspace).startsWith(`${resolve(tmpdir())}${sep}`));
  t.after(() => rm(workspace, { recursive: true, force: true, maxRetries: 3 }));
  const project = join(workspace, 'website');
  const remote = join(workspace, 'remote.git');
  await mkdir(join(project, 'scripts'), { recursive: true });
  await copyFile(new URL('./publish.mjs', import.meta.url), join(project, 'scripts/publish.mjs'));
  await writeFile(join(project, '.gitignore'), '.check-ran\n');
  await writeFile(join(project, 'article.md'), 'initial\n');
  await writeFile(
    join(project, 'package.json'),
    JSON.stringify({ scripts: { check: 'node check.cjs' } }),
  );
  await writeFile(
    join(project, 'check.cjs'),
    "if (process.env.FAIL_CHECK) process.exit(1); require('node:fs').appendFileSync('.check-ran', 'ok\\n');\n",
  );

  const git = (args, cwd = project) => {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    return result.stdout.trim();
  };
  const publish = (args, env = {}) =>
    spawnSync(process.execPath, ['scripts/publish.mjs', ...args], {
      cwd: project,
      env: { ...process.env, ...env },
      encoding: 'utf8',
      windowsHide: true,
    });
  assert.ok(process.env.npm_execpath, 'Run these tests using npm test.');
  git(['init', '--bare', remote]);
  git(['init', '-b', 'main']);
  git(['config', 'user.name', 'Publish test']);
  git(['config', 'user.email', 'publish-test@example.invalid']);
  git(['config', 'commit.gpgsign', 'false']);
  git(['add', '--all']);
  git(['commit', '-m', 'initial']);
  git(['remote', 'add', 'origin', remote]);
  git(['push', '-u', 'origin', 'main']);
  const initial = git(['rev-parse', 'HEAD']);
  await writeFile(join(project, 'article.md'), 'updated\n');

  await t.test('requires a commit message before doing any work', () => {
    const result = publish([]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /请提供更新说明/);
    assert.equal(git(['rev-parse', 'HEAD']), initial);
  });
  await t.test('check mode validates without staging, committing or pushing', async () => {
    const result = publish(['--check']);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(git(['rev-parse', 'HEAD']), initial);
    assert.equal(git(['diff', '--cached', '--name-only']), '');
    assert.equal(git(['rev-parse', 'refs/heads/main'], remote), initial);
    assert.match(await readFile(join(project, '.check-ran'), 'utf8'), /ok/);
  });
  await t.test('failed checks leave source changes unstaged', () => {
    const result = publish(['should fail'], { FAIL_CHECK: '1' });
    assert.equal(result.status, 1);
    assert.equal(git(['diff', '--cached', '--name-only']), '');
    assert.equal(git(['rev-parse', 'HEAD']), initial);
  });
  await t.test('commits the literal message and pushes after checks pass', () => {
    const message = '迁移修复 "中文" & $HOME `literal`';
    const result = publish([message]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(git(['log', '-1', '--format=%s']), message);
    assert.equal(git(['status', '--porcelain']), '');
    assert.equal(git(['rev-parse', 'refs/heads/main'], remote), git(['rev-parse', 'HEAD']));
  });
  await t.test('retries a previously committed but unpushed update', async () => {
    await writeFile(join(project, 'article.md'), 'retry push\n');
    git(['commit', '-am', 'pending']);
    const result = publish(['retry']);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(git(['rev-parse', 'refs/heads/main'], remote), git(['rev-parse', 'HEAD']));
  });
  await t.test('refuses to publish when another checkout has advanced main', async () => {
    const peer = join(workspace, 'peer');
    git(['clone', '--branch', 'main', remote, peer]);
    await writeFile(join(peer, 'article.md'), 'new remote content\n');
    git(
      [
        '-c',
        'user.name=Publish test',
        '-c',
        'user.email=publish-test@example.invalid',
        '-c',
        'commit.gpgsign=false',
        'commit',
        '-am',
        'remote update',
      ],
      peer,
    );
    git(['push', 'origin', 'main'], peer);
    const result = publish(['--check']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /本地落后/);
    assert.equal(git(['diff', '--cached', '--name-only']), '');
  });
});
