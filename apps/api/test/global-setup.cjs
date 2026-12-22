const { execFileSync } = require('node:child_process')
const path = require('node:path')
const { URL } = require('node:url')
const { readTestDbUrl } = require('./read-test-db.cjs')

// Одноразово перед e2e: заливаем актуальную схему в тестовую БД через prisma db push
// (§11 — db push допустим только для тестовой БД).
module.exports = async () => {
  const repoRoot = path.join(__dirname, '..', '..', '..')
  const databaseUrl = readTestDbUrl()
  const env = { ...process.env, DATABASE_URL: databaseUrl }
  const schemaName = new URL(databaseUrl).searchParams.get('schema') || 'public'
  const schema = `"${schemaName.replaceAll('"', '""')}"`
  execFileSync(
    'pnpm',
    ['exec', 'prisma', 'db', 'execute', '--schema', 'prisma/schema', '--stdin'],
    {
      cwd: repoRoot,
      env,
      input: `CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA ${schema};`,
      stdio: ['pipe', 'inherit', 'inherit'],
    },
  )
  execFileSync('pnpm', ['exec', 'prisma', 'db', 'push', '--skip-generate', '--accept-data-loss'], {
    cwd: repoRoot,
    env,
    stdio: 'inherit',
  })
}
