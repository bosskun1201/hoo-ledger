// Windows launcher for both a Git checkout and an extracted GitHub ZIP.
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { local, startDatabase, stopDatabase } from './postgres.mjs'

const root = resolve(import.meta.dirname, '..')
const jar = join(root, 'backend', 'target', 'hoo-ledger.jar')
const launcher = join(local, 'launcher.pid')
const stopRequest = join(local, 'stop.request')

function port(value) {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error('Invalid local port.')
  return n
}

function build() {
  // Only fixed commands reach cmd.exe. Paths with spaces are passed separately as cwd.
  const run = (cwd, command) =>
    execFileSync(process.env.ComSpec, ['/d', '/c', command], { cwd, stdio: 'inherit' })
  run(root, 'npm.cmd ci --prefix frontend --no-fund --no-audit')
  run(root, 'npm.cmd run build --prefix frontend')
  run(join(root, 'backend'), 'mvnw.cmd -B -ntp -Dmaven.test.skip=true clean package')
}

function activeLauncher() {
  if (!existsSync(launcher)) return
  const pid = Number(readFileSync(launcher, 'utf8'))
  if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error('Invalid .local/launcher.pid')
  try {
    process.kill(pid, 0) // Existence check only. Never terminate a PID read from a file.
    return pid
  } catch (e) {
    if (e.code !== 'ESRCH') throw e
    rmSync(launcher, { force: true })
  }
}

async function requestStop(pid) {
  if (!pid) return console.log('No Hoo Ledger launcher is running in this folder.')
  writeFileSync(stopRequest, String(pid))
  for (let attempt = 0; attempt < 100; attempt++) {
    await wait(200)
    if (!existsSync(launcher)) return console.log('Hoo Ledger stopped.')
  }
  throw new Error('Stop requested. Check the launch window for build or shutdown progress.')
}

async function runApp(webPort, dbPort) {
  const url = 'http://localhost:' + webPort
  const database = startDatabase(dbPort)
  let timer
  try {
    console.log('Hoo Ledger  ' + url + '  |  Ctrl+C or Stop-HooLedger.cmd to stop')
    const app = spawn('java.exe', ['-jar', jar], {
      cwd: root, stdio: 'inherit',
      env: {
        ...process.env,
        SERVER_ADDRESS: '127.0.0.1',
        SERVER_PORT: String(webPort),
        HOO_WEB_ORIGIN: process.env.HOO_WEB_ORIGIN || url,
        SPRING_DATASOURCE_URL: 'jdbc:postgresql://127.0.0.1:' + dbPort + '/postgres',
        SPRING_DATASOURCE_USERNAME: 'hooledger',
        SPRING_DATASOURCE_PASSWORD: database.password,
      },
    })
    const stop = () => { if (!app.killed) app.kill() }
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
    timer = setInterval(() => {
      if (existsSync(stopRequest) && readFileSync(stopRequest, 'utf8') === String(process.pid)) stop()
    }, 400)
    const [code] = await once(app, 'exit')
    if (!app.killed && code !== 0) throw new Error('Application exited with code ' + code)
  } finally {
    clearInterval(timer)
    if (database.started) stopDatabase()
  }
}

async function main() {
  const [action, ...options] = process.argv.slice(2).map(a => a.toLowerCase())
  const active = activeLauncher()
  if (action === 'stop') return requestStop(active)
  if (active) throw new Error('Already running in this folder. Use Stop-HooLedger.cmd first.')
  if (action !== 'start' || options.some(o => !['-build', '-databaseonly', '-stopdatabase'].includes(o)))
    throw new Error('Use Start-HooLedger.cmd or Start-HooLedger.cmd -Build.')
  if (options.includes('-stopdatabase')) return stopDatabase()
  const dbPort = port(process.env.HOO_DB_PORT || 55432)
  if (options.includes('-databaseonly')) {
    startDatabase(dbPort)
    return
  }

  // Avoid disturbing another checkout or a different service on the same port.
  const webPort = port(process.env.HOO_HTTP_PORT || 8080)
  const probe = createServer()
  probe.listen(webPort, '127.0.0.1')
  await once(probe, 'listening')
  probe.close()
  mkdirSync(local, { recursive: true })
  writeFileSync(launcher, String(process.pid), { flag: 'wx' })
  try {
    rmSync(stopRequest, { force: true })
    if (!existsSync(jar) || options.includes('-build')) build()
    await runApp(webPort, dbPort)
  } finally {
    rmSync(stopRequest, { force: true })
    rmSync(launcher, { force: true })
  }
}

main().catch(error => {
  console.error(error.code === 'EADDRINUSE'
    ? 'Port ' + error.port + ' is in use. Check for a running copy of Hoo Ledger.'
    : error.message)
  process.exitCode = 1
})
