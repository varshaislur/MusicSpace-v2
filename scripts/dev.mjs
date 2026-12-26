// Starts everything for development: the database, the server and the web app.
import { execSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

const root = fileURLToPath(new URL('..', import.meta.url))
const server = fileURLToPath(new URL('../apps/server/', import.meta.url))
const web = fileURLToPath(new URL('../apps/web/', import.meta.url))
const run = (command, cwd = root) => execSync(command, { cwd, stdio: 'inherit' })

if (!existsSync(`${server}.env`)) {
  // Local templates are optional and excluded from Git.
  const template = `${server}.env.example`
  const example = existsSync(template) ? readFileSync(template, 'utf8') : [
    'NODE_ENV=development',
    'DATABASE_URL=postgresql://musicspace:musicspace@localhost:55432/musicspace',
    'SERVER_URL=http://localhost:4000',
    'WEB_URL=http://localhost:3000',
    'AUTH_SECRET=',
    '',
  ].join('\n')
  writeFileSync(`${server}.env`, example.replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET=${randomBytes(32).toString('base64')}`))
  console.log('Created apps/server/.env. Add a YouTube API key there to turn on search.')
}

const url = process.env.DATABASE_URL ?? parseEnv(readFileSync(`${server}.env`, 'utf8')).DATABASE_URL
if (!URL.canParse(url)) {
  console.error('Set a valid DATABASE_URL in apps/server/.env.')
  process.exit(1)
}
const database = new URL(url)
if (['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) && database.port === '55432') {
  try {
    run('docker compose up -d --wait db')
  } catch {
    console.error('\nThe database did not start. Is Docker running?')
    process.exit(1)
  }
} else {
  console.log('Using the configured PostgreSQL database. Skipping Docker.')
}
run('npx prisma generate', server)
run('npx prisma migrate deploy', server)

// Both print to this terminal. When one stops, so does the other.
const start = (folder, tool, args) =>
  spawn(process.execPath, [createRequire(`${folder}package.json`).resolve(tool), ...args], { cwd: folder, stdio: 'inherit' })
const apps = [start(server, 'tsx/cli', ['watch', '--env-file=.env', 'src/main.ts']), start(web, 'next/dist/bin/next', ['dev', '-p', '3000'])]
for (const app of apps) {
  app.on('exit', (code) => {
    for (const other of apps) other.kill()
    process.exitCode ||= code ?? 0
  })
}
