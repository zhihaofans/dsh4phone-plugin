/**
 * Isolated Host-half test: a fake DSH upstream, a fake Cordis context, and a
 * temporary DSH_HOME. No running Harness, profile, or real state is touched.
 *
 * Covers: admin status, password lifecycle, port restart, public manifest,
 * login redirect/render/rejection, session cookie, proxy header rewrite,
 * redirect rewrite, admin-path blocking, and the WebSocket upgrade proxy.
 */
import { createServer, request as httpRequest } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const home = mkdtempSync(join(tmpdir(), 'dsh4phone-test-'))
process.env.DSH_HOME = home

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
}

async function freePort() {
  const server = createServer()
  await listen(server)
  const port = server.address().port
  await new Promise((resolve) => server.close(resolve))
  return port
}

let upstreamPort = 0
const upstream = createServer((req, res) => {
  const url = new URL(req.url, 'http://upstream.invalid')
  if (url.pathname === '/' && url.searchParams.get('token') === 'test-token') {
    res.writeHead(303, { location: './', 'set-cookie': 'dsh_upstream=ok; Path=/; HttpOnly; SameSite=Strict' })
    return res.end()
  }
  const cookie = req.headers.cookie ?? ''
  if (!cookie.includes('dsh_upstream=ok')) {
    res.writeHead(401, { 'content-type': 'text/plain' })
    return res.end('upstream: missing cookie')
  }
  if (url.pathname === '/manifest.webmanifest') {
    res.writeHead(200, { 'content-type': 'application/manifest+json' })
    return res.end('{"name":"test"}')
  }
  if (url.pathname === '/icon-192.png' || url.pathname === '/icon-512.png'
    || url.pathname === '/icon-maskable-512.png' || url.pathname === '/apple-touch-icon.png') {
    res.writeHead(200, { 'content-type': 'image/png' })
    return res.end('png')
  }
  if (url.pathname === '/redirect') {
    res.writeHead(302, { location: `http://127.0.0.1:${upstreamPort}/target` })
    return res.end()
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(`host=${req.headers.host};origin=${req.headers.origin ?? ''};cookie=${req.headers.cookie ?? ''}`)
})
upstream.on('upgrade', (req, socket) => {
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: test\r\n\r\n')
  socket.write('hello-ws')
  setTimeout(() => socket.destroy(), 400)
})
await listen(upstream)
upstreamPort = upstream.address().port

const routes = []
const disposers = []
const listeners = new Map()
const on = (event, listener) => {
  const set = listeners.get(event) ?? new Set()
  set.add(listener)
  listeners.set(event, set)
  return () => set.delete(listener)
}
const emit = (event, ...args) => {
  for (const listener of [...(listeners.get(event) ?? [])]) listener(...args)
}
const ctx = {
  logger: { info: () => {}, warn: () => {} },
  webServer: {
    getOrigin: () => `http://127.0.0.1:${upstreamPort}`,
    register: (route) => { routes.push(route); return () => {} },
    port: upstreamPort,
  },
  get: () => undefined,
  on,
  effect: (fn) => { const dispose = fn(); disposers.push(dispose); return dispose },
}

const { apply } = await import(`${new URL('../index.js', import.meta.url).href}?t=${Date.now()}`)
apply(ctx)

// Registered after the plugin: the token provider appends its entry in a
// later listener, so the plugin must scan after every synchronous listener.
ctx.on('webserver/entry-url', (baseUrl, entries) => {
  entries.push({ label: 'dsh web', url: `${baseUrl}/?token=test-token`, open: true })
})

const admin = createServer((req, res) => {
  const route = routes.find((candidate) => req.url.startsWith(candidate.path))
  if (route === undefined) { res.writeHead(404); return res.end() }
  void route.handler(req, res)
})
await listen(admin)
const adminPort = admin.address().port

const results = []
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition) })
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

async function adminCall(path, body) {
  const response = await fetch(`http://127.0.0.1:${adminPort}/dsh4phone/api${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'x-dsh4phone': '1', 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: response.status, data: await response.json() }
}

let status = null
for (let attempt = 0; attempt < 50; attempt++) {
  const result = await adminCall('/status')
  if (result.status === 200) { status = result.data.status; break }
  await sleep(100)
}
check('admin status reachable', status !== null)
check('starts disabled without password', status?.enabled === false && status?.running === false)

const qrResult = await adminCall(`/qr?text=${encodeURIComponent('http://192.0.2.10:3721')}`)
const matrix = qrResult.data?.qr
const finder = ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111']
check('qr endpoint returns a valid matrix', qrResult.status === 200
  && Number.isInteger(matrix?.size) && matrix.size >= 21 && (matrix.size - 21) % 4 === 0
  && matrix.modules.length === matrix.size
  && matrix.modules.every((row) => row.length === matrix.size && /^[01]+$/u.test(row)))
check('qr matrix has the top-left finder pattern', matrix !== undefined
  && finder.every((row, index) => matrix.modules[index].slice(0, 7) === row))
const emptyQr = await adminCall('/qr?text=')
check('qr endpoint rejects empty text', emptyQr.status === 400 && emptyQr.data.error === 'invalid_text')

const portA = await freePort()
const portB = await freePort()
const initialPort = await adminCall('/port', { port: portA })
check('port persists before the gateway runs', initialPort.status === 200 && initialPort.data.status?.port === portA)

const badPublic = await adminCall('/public-url', { url: 'http://example.test:8443' })
check('public url rejects non-https', badPublic.status === 400 && badPublic.data.error === 'public_url_invalid')
const pathPublic = await adminCall('/public-url', { url: 'https://example.test:8443/path' })
check('public url rejects paths', pathPublic.status === 400 && pathPublic.data.error === 'public_url_invalid')
const credentialsPublic = await adminCall('/public-url', { url: 'https://user:pass@example.test:8443' })
check('public url rejects credentials', credentialsPublic.status === 400 && credentialsPublic.data.error === 'public_url_invalid')
const queryPublic = await adminCall('/public-url', { url: 'https://example.test:8443/?x=1' })
check('public url rejects query', queryPublic.status === 400 && queryPublic.data.error === 'public_url_invalid')
const longPublic = await adminCall('/public-url', { url: `https://${'a'.repeat(250)}.example.test` })
check('public url rejects overlong input', longPublic.status === 400 && longPublic.data.error === 'public_url_invalid')
const savedPublic = await adminCall('/public-url', { url: 'https://example.test:8443/' })
check('public url persists normalized origin', savedPublic.status === 200 && savedPublic.data.status?.publicUrl === 'https://example.test:8443')

const passwordPromise = adminCall('/password', { password: 'test-password-123' })
await sleep(150)
const waitsForEntry = await fetch(`http://127.0.0.1:${portA}/`, { redirect: 'manual' }).then(() => false, () => true)
check('gateway waits for the signed entry url', waitsForEntry)
emit('webserver/entry-url', `http://127.0.0.1:${upstreamPort}`, [])
const setPassword = await passwordPromise
check('password accepted', setPassword.status === 200 && setPassword.data.status?.hasPassword === true)
check('gateway starts on the configured port', setPassword.data.status?.running === true && setPassword.data.status?.port === portA, setPassword.data.status?.error ?? '')

const movePort = await adminCall('/port', { port: portB })
check('gateway restarts on a new port', movePort.data.status?.running === true && movePort.data.status?.port === portB, movePort.data.status?.error ?? '')
const gateway = `http://127.0.0.1:${portB}`

const publicAsset = await fetch(`${gateway}/manifest.webmanifest`, { redirect: 'manual' })
check('public manifest needs no login', publicAsset.status === 200, String(publicAsset.status))
const publicIcon = await fetch(`${gateway}/icon-192.png`, { redirect: 'manual' })
check('public app icon needs no login', publicIcon.status === 200 && publicIcon.headers.get('content-type')?.startsWith('image/png'), String(publicIcon.status))
const publicSw = await fetch(`${gateway}/dsh4phone-sw.js`)
const publicSwText = await publicSw.text()
check('service worker is public and scoped', publicSw.status === 200
  && publicSw.headers.get('content-type')?.includes('javascript')
  && publicSw.headers.get('service-worker-allowed') === '/'
  && publicSwText.includes("addEventListener('fetch'"), publicSw.status)

const unauthenticated = await fetch(`${gateway}/`, { redirect: 'manual', headers: { accept: 'text/html' } })
check('document without session redirects to login', unauthenticated.status === 303 && unauthenticated.headers.get('location')?.startsWith('/__dsh4phone/login'), String(unauthenticated.status))

const loginPage = await fetch(`${gateway}/__dsh4phone/login`, { headers: { 'accept-language': 'zh-CN' } })
const loginHtml = await loginPage.text()
check('login page renders Chinese', loginPage.status === 200 && loginHtml.includes('手机访问 DeepSeek Harness') && loginHtml.includes('访问密码'))
check('login page carries PWA metadata', loginHtml.includes('rel="manifest"') && loginHtml.includes('apple-touch-icon'))

const wrong = await fetch(`${gateway}/__dsh4phone/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: 'password=wrong-password',
})
check('wrong password rejected', wrong.status === 401)

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const login = await fetch(`${gateway}/__dsh4phone/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': IPHONE_UA },
  body: 'password=test-password-123&next=%2F',
  redirect: 'manual',
})
const setCookies = login.headers.getSetCookie()
const sessionSetCookie = setCookies.find((cookie) => cookie.startsWith('dsh4phone_session=')) ?? ''
const markerSetCookie = setCookies.find((cookie) => cookie.startsWith('dsh4phone_gateway=')) ?? ''
const deviceSetCookie = setCookies.find((cookie) => cookie.startsWith('dsh4phone_device=')) ?? ''
const sessionCookie = sessionSetCookie.split(';')[0]
function markerOrigin(cookie) {
  const value = cookie.split(';')[0].replace(/^dsh4phone_gateway=/u, '')
  if (!value.startsWith('v2.')) return null
  try {
    return decodeURIComponent(value.slice(3))
  } catch {
    return null
  }
}
const gatewayOrigin = 'https://example.test:8443'
check('correct password issues session', login.status === 303 && sessionCookie.startsWith('dsh4phone_session='))
check('session cookie is HttpOnly, SameSite and Secure', /HttpOnly/i.test(sessionSetCookie) && /SameSite=Lax/i.test(sessionSetCookie) && /; Secure/i.test(sessionSetCookie))
check('login marks the gateway surface', markerOrigin(markerSetCookie) === gatewayOrigin, markerSetCookie)
check('login issues a device identity', deviceSetCookie.startsWith('dsh4phone_device=') && /HttpOnly/i.test(deviceSetCookie), deviceSetCookie)

const afterLogin = await adminCall('/status')
const devicesAfterLogin = afterLogin.data.status?.devices ?? []
check('device list records the phone', devicesAfterLogin.length === 1
  && devicesAfterLogin[0].name === 'iPhone · Safari'
  && Number.isFinite(Date.parse(devicesAfterLogin[0].lastSeenAt)), JSON.stringify(devicesAfterLogin))

const deviceId = deviceSetCookie.split(';')[0].slice('dsh4phone_device='.length)
const forwardedLogin = await fetch(`${gateway}/__dsh4phone/login`, {
  method: 'POST',
  headers: {
    'content-type': 'application/x-www-form-urlencoded',
    'user-agent': IPHONE_UA,
    cookie: `dsh4phone_device=${deviceId}`,
    'x-forwarded-proto': 'https',
    'x-forwarded-host': 'example.test:8443',
  },
  body: 'password=test-password-123&next=%2F',
  redirect: 'manual',
})
const forwardedCookies = forwardedLogin.headers.getSetCookie()
const forwardedSession = forwardedCookies.find((cookie) => cookie.startsWith('dsh4phone_session=')) ?? ''
const forwardedDevice = forwardedCookies.find((cookie) => cookie.startsWith('dsh4phone_device=')) ?? ''
const forwardedMarker = forwardedCookies.find((cookie) => cookie.startsWith('dsh4phone_gateway=')) ?? ''
check('forwarded HTTPS login sets Secure cookies', forwardedLogin.status === 303
  && /; Secure/i.test(forwardedSession) && /; Secure/i.test(forwardedDevice), forwardedSession)
check('forwarded HTTPS login marks the public origin', markerOrigin(forwardedMarker) === 'https://example.test:8443', forwardedMarker)

const proxied = await fetch(`${gateway}/`, {
  headers: { cookie: sessionCookie, accept: 'text/html', origin: gateway },
})
const proxiedBody = await proxied.text()
check('proxy reaches upstream', proxied.status === 200 && proxiedBody.includes('cookie=dsh_upstream=ok'))
check('proxy rewrites Host', proxiedBody.includes(`host=127.0.0.1:${upstreamPort}`), proxiedBody.slice(0, 120))
check('proxy rewrites Origin', proxiedBody.includes(`origin=http://127.0.0.1:${upstreamPort}`))
const afterProxy = await adminCall('/status')
check('proxied requests keep one device record', (afterProxy.data.status?.devices ?? []).length === 1)
check('proxied response refreshes the gateway marker', proxied.headers.getSetCookie().some((cookie) => markerOrigin(cookie) === gatewayOrigin))

const forwardedProxy = await fetch(`${gateway}/`, {
  headers: { cookie: sessionCookie, 'x-forwarded-proto': 'https', 'x-forwarded-host': 'example.test:8443' },
})
check('forwarded proxy marks the public origin', forwardedProxy.headers.getSetCookie().some((cookie) => markerOrigin(cookie) === 'https://example.test:8443'))

const redirect = await fetch(`${gateway}/redirect`, { headers: { cookie: sessionCookie }, redirect: 'manual' })
check('upstream redirect rewritten to relative', redirect.status === 302 && redirect.headers.get('location') === '/target', redirect.headers.get('location') ?? '')

const blockedAdmin = await fetch(`${gateway}/dsh4phone/api/status`, { headers: { cookie: sessionCookie, 'x-dsh4phone': '1' } })
check('admin api blocked on gateway', blockedAdmin.status === 404, String(blockedAdmin.status))

const wsResult = await new Promise((resolveRequest) => {
  const req = httpRequest({
    hostname: '127.0.0.1',
    port: portB,
    path: '/ws',
    headers: {
      connection: 'Upgrade',
      upgrade: 'websocket',
      'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==',
      'sec-websocket-version': '13',
      cookie: sessionCookie,
    },
  })
  req.on('upgrade', (response, socket, head) => {
    let data = head?.toString('utf8') ?? ''
    socket.setEncoding('utf8')
    socket.on('data', (chunk) => { data += chunk })
    socket.on('close', () => resolveRequest({ status: response.statusCode, data }))
    socket.on('error', () => resolveRequest({ status: response.statusCode, data }))
  })
  req.on('response', (response) => resolveRequest({ status: response.statusCode, data: '' }))
  req.on('error', () => resolveRequest({ status: 0, data: '' }))
  req.end()
})
check('websocket upgrade proxied', wsResult.status === 101 && wsResult.data.includes('hello-ws'), JSON.stringify(wsResult))

const logoutAll = await adminCall('/logout-all', {})
check('logout-all clears the device list', (logoutAll.data.status?.devices ?? []).length === 0)

const remove = await adminCall('/password', { remove: true })
check('password removal stops gateway', remove.data.status?.running === false && remove.data.status?.hasPassword === false)
const closed = await fetch(`${gateway}/`, { redirect: 'manual' }).then(() => false, () => true)
check('gateway port closed after removal', closed)

for (const dispose of disposers.reverse()) {
  try { await dispose() } catch {}
}
admin.close()
upstream.close()
rmSync(home, { recursive: true, force: true })
await sleep(200)

const failed = results.filter((result) => !result.ok)
console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
process.exit(failed.length === 0 ? 0 : 1)
