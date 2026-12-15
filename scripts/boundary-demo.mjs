import { spawnSync } from 'node:child_process'
import {
  closeSync,
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

// Only the copy sees BoundaryProbe. A failed compilation alone cannot prove that the rule works.
const root = resolve(import.meta.dirname, '..')
const scratch = join(root, 'tmp')
mkdirSync(scratch, { recursive: true })
const copy = mkdtempSync(join(scratch, 'boundary-'))
copyFileSync(join(root, 'backend/pom.xml'), join(copy, 'pom.xml'))
cpSync(join(root, 'backend/src'), join(copy, 'src'), { recursive: true })
writeFileSync(
  join(copy, 'src/main/java/com/hooledger/analytics/BoundaryProbe.java'),
  [
    'package com.hooledger.analytics;',
    'import com.hooledger.ledger.internal.TransactionRepositoryPort;',
    'class BoundaryProbe {',
    '    private TransactionRepositoryPort privateStorage;',
    '}',
    '',
  ].join('\n'),
  { flag: 'wx' },
)

console.log('Hoo Ledger - Isolated architecture demo')
console.log('Analytics will try to access the internal Ledger repository port.')
console.log('Running ArchitectureTest on a temporary copy...')
const log = join(copy, 'probe.log')
const fd = openSync(log, 'w')
// Use the original wrapper, with the temporary copy as the Maven project.
const run = spawnSync(
  process.env.ComSpec,
  ['/d', '/c', '..\\..\\backend\\mvnw.cmd', '-B', '-ntp', '-Dtest=ArchitectureTest', 'test'],
  {
    cwd: copy,
    stdio: ['ignore', fd, fd],
  },
)
closeSync(fd)

const output = readFileSync(log, 'utf8')
const proof = output
  .split(/\r?\n/)
  .find(
    (line) =>
      line.startsWith(
        "org.springframework.modulith.core.Violations: - Module 'analytics' depends on module 'ledger'",
      ) &&
      line.includes(
        'com.hooledger.analytics.BoundaryProbe -> com.hooledger.ledger.internal.TransactionRepositoryPort',
      ),
  )
if (run.status > 0 && proof) {
  console.log(proof)
  console.log('PASS   Spring Modulith blocked the forbidden access. The original source is unchanged.')
} else {
  console.error(run.error?.message || output.trim().split(/\r?\n/).slice(-20).join('\n'))
  console.error('Demo failed. Expected Spring Modulith to reject BoundaryProbe.')
  process.exitCode = 1
}
console.log('Log:', log)
