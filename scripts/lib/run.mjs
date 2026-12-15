import { spawnSync } from 'node:child_process';

/** Runs an npm command on every system without a shell script: npm's own JS file when known, else the shell. */
export function npm(args, options = {}) {
  const cli = process.env.npm_execpath;
  const direct = cli && /npm-cli\.js$/.test(cli);
  const result = direct
    ? spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit', ...options })
    : spawnSync(`npm ${args.join(' ')}`, { stdio: 'inherit', shell: true, ...options });
  return result.status ?? 1;
}
