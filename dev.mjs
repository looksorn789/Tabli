// Starts the API (port 4000) and the website (port 5173) together. Ctrl+C stops both.
import { execFileSync, spawn } from 'node:child_process'

const procs = ['api', 'web'].map((workspace) =>
  spawn(`npm run dev -w ${workspace}`, { stdio: 'inherit', shell: true }),
)

// On Windows, killing the shell leaves the servers it started running (and holding their ports),
// so stop the whole process tree.
function stop() {
  for (const p of procs) {
    if (p.exitCode !== null) continue
    if (process.platform === 'win32') {
      try {
        execFileSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' })
      } catch {
        // Already gone.
      }
    } else {
      p.kill()
    }
  }
}

process.on('SIGINT', () => {
  stop()
  process.exit(130)
})
process.on('SIGTERM', stop)
process.on('exit', stop)
procs.forEach((p) =>
  p.on('exit', (code) => {
    if (code) {
      process.exitCode = code
      stop()
    }
  }),
)
