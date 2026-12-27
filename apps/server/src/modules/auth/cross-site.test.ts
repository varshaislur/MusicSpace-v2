import type { AddressInfo } from 'node:net'
import { expect, test } from 'vitest'
import { useTestApp } from '../../test/test-app.ts'

const origin = 'https://music-space-v2.vercel.app'
const server = useTestApp({
  WEB_URL: origin,
  SERVER_URL: 'http://internal:4000',
  RENDER_EXTERNAL_URL: 'https://musicspace-v2.onrender.com',
  COOKIE_DOMAIN: 'unrelated-host',
})

test('separate web and API sites get a host-only cookie that survives sign-in', async () => {
  const { port } = server.app.http.address() as AddressInfo
  const api = `http://127.0.0.1:${port}/api`
  const headers = { origin, 'content-type': 'application/json', 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'cors' }
  const credentials = { email: 'host@example.test', password: 'correct-horse' }
  for (const [path, body] of [
    ['sign-in/anonymous', {}],
    ['sign-up/email', { ...credentials, name: 'Host' }],
    ['sign-in/email', credentials],
  ] as const) {
    const response = await fetch(`${api}/auth/${path}`, { method: 'POST', headers, body: JSON.stringify(body) })
    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBe(origin)
    const token = response.headers.getSetCookie().find(line => line.includes('musicspace.session_token=')) ?? ''
    expect(token).not.toMatch(/;\s*Domain=/i)
    for (const flag of ['Secure', 'HttpOnly', 'SameSite=None', 'Partitioned']) {
      expect(token.split('; ')).toContain(flag)
    }
    const signedIn = { ...headers, cookie: token.split(';')[0] ?? '' }
    const session = await fetch(`${api}/auth/get-session`, { headers: signedIn })
    expect(await session.json()).toHaveProperty('user.id')
    if (path !== 'sign-in/anonymous') {
      expect((await fetch(`${api}/spaces`, { headers: signedIn })).status).toBe(200)
    }
    const logout = await fetch(`${api}/auth/sign-out`, { method: 'POST', headers: signedIn, body: '{}' })
    expect(logout.status).toBe(200)
    expect(await (await fetch(`${api}/auth/get-session`, { headers: signedIn })).json()).toBeNull()
  }
})
