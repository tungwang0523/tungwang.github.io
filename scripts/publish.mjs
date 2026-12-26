import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const message = args
  .filter((argument) => argument !== '--check')
  .join(' ')
  .trim();

function run(command, arguments_, { capture = false, allowDifference = false } = {}) {
  const result = spawnSync(command, arguments_, {
    cwd: root,
    stdio: capture ? 'pipe' : 'inherit',
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0 && !(allowDifference && result.status === 1)) {
    throw new Error(result.stderr?.trim() || `${command} 执行失败（${result.status}）。`);
  }
  return capture ? result.stdout.trim() : result.status;
}

try {
  if (args.includes('--help')) {
    console.log('用法：npm run publish -- "更新说明"\n只检查：npm run publish -- --check');
  } else {
    if (!checkOnly && !message) throw new Error('请提供更新说明：npm run publish -- "更新说明"');
    if (!process.env.npm_execpath) throw new Error('请通过 npm run publish 运行此脚本。');
    if (run('git', ['branch', '--show-current'], { capture: true }) !== 'main') {
      throw new Error('请先切换到 main 分支。');
    }
    if (run('git', ['ls-files', '--unmerged'], { capture: true })) {
      throw new Error('请先解决 Git 合并冲突。');
    }
    run('git', ['fetch', 'origin', 'main']);
    const [, behind] = run('git', ['rev-list', '--left-right', '--count', 'HEAD...origin/main'], {
      capture: true,
    })
      .split(/\s+/)
      .map(Number);
    if (behind > 0) throw new Error('本地落后于 origin/main，请先同步并解决可能的冲突。');

    run(process.execPath, [process.env.npm_execpath, 'run', 'check']);
    if (checkOnly) {
      console.log('检查通过；未暂存、提交或推送。');
    } else {
      run('git', ['add', '--all']);
      if (run('git', ['diff', '--cached', '--quiet'], { allowDifference: true }) === 1) {
        run('git', ['commit', '-m', message]);
      }
      const ahead = Number(
        run('git', ['rev-list', '--count', 'origin/main..HEAD'], { capture: true }),
      );
      if (ahead > 0) {
        run('git', ['push', 'origin', 'HEAD:main']);
        console.log('已推送到 GitHub；请在 Vercel 查看部署结果。');
      } else {
        console.log('没有需要提交或推送的改动。');
      }
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
