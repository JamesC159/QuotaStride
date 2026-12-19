import { spawnSync } from 'node:child_process'
export const python =
  process.platform === 'win32' && spawnSync('py', ['-3', '--version']).status === 0
    ? ['py', '-3']
    : [process.platform === 'win32' ? 'python' : 'python3']
if (process.argv[1]?.endsWith('run.mjs')) {
  const [exe, ...args] = python
  const result = spawnSync(exe, [...args, '-B', '-m', 'unittest', 'discover', '-s', 'tests'], {
    stdio: 'inherit',
  })
  if (result.error) console.error(result.error.message)
  process.exitCode = result.status ?? 1
}
