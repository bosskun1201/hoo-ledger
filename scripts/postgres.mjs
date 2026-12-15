// Local PostgreSQL only. The portable binaries and the user's data stay in this checkout.
import { createHash, randomBytes } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const local = resolve(import.meta.dirname, '..', '.local')
const data = join(local, 'data17')
const passwordFile = join(local, 'db-password')
const pg = join(local, 'postgres17')
const control = join(pg, 'bin', 'pg_ctl.exe')
const archive = join(local, 'postgres.jar')
const artifact = 'embedded-postgres-binaries-windows-amd64'
const version = '17.10.0'
const url = 'https://repo.maven.apache.org/maven2/io/zonky/test/postgres/' +
  artifact + '/' + version + '/' + artifact + '-' + version + '.jar'
const expected = 'f418c95daa6473f05d5129803fdb674d49fb472ee5c94039d408c941f50a9721'
const run = (file, args) => execFileSync(file, args, { stdio: 'inherit' })

function install() {
  if (existsSync(control)) return
  mkdirSync(pg, { recursive: true })
  if (!existsSync(archive)) run('curl.exe', ['-fsSL', '--proto', '=https', url, '-o', archive])
  if (createHash('sha256').update(readFileSync(archive)).digest('hex') !== expected)
    throw new Error('PostgreSQL download failed its checksum. Remove only .local/postgres.jar and retry.')
  const bundle = 'postgres-windows-x86_64.txz'
  run('tar.exe', ['-xf', archive, '-C', local, bundle])
  run('tar.exe', ['-xf', join(local, bundle), '-C', pg])
}

export function startDatabase(port) {
  install()
  if (!existsSync(join(data, 'PG_VERSION'))) {
    if (!existsSync(passwordFile))
      writeFileSync(passwordFile, randomBytes(24).toString('hex') + '\n', { flag: 'wx', mode: 0o600 })
    run(join(pg, 'bin', 'initdb.exe'), [
      '-D', data, '-U', 'hooledger', '--encoding=UTF8', '--locale=C',
      '--auth=scram-sha-256', '--pwfile=' + passwordFile,
    ])
  }
  // Reuse the original launcher's password. Never reset an existing ledger's credentials.
  const password = readFileSync(passwordFile, 'utf8').trim()
  if (!password) throw new Error('The local database password file is empty.')
  const status = spawnSync(control, ['-D', data, 'status'], { stdio: 'ignore' })
  if (status.error) throw status.error
  if (status.status === 3) {
    run(control, ['-D', data, '-l', join(local, 'postgres.log'), '-o', '-h 127.0.0.1 -p ' + port, '-w', 'start'])
  } else if (status.status !== 0) {
    throw new Error('Cannot determine local PostgreSQL status. Check .local/postgres.log.')
  }
  return { started: status.status === 3, password }
}

export function stopDatabase() {
  run(control, ['-D', data, '-w', '-m', 'fast', 'stop'])
}
