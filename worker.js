import UserAgent from 'user-agents'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400'
}

const FALLBACK_CHROME_UA = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.6943.142 Safari/537.36'
]

class UpstreamError extends Error {
  constructor(status) {
    super(`Upstream status: ${status}`)
    this.status = status
  }
}

const jsonResponse = (data, init = {}) =>
  new Response(JSON.stringify(data), {
    ...init,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders,
      ...(init.headers || {})
    }
  })

const parseGender = (value) =>
  String(value || '').toLowerCase() === 'female' ? 'female' : 'male'

const randomInt = (max) => {
  if (!Number.isInteger(max) || max <= 1) return 0
  const limit = Math.floor(0x100000000 / max) * max
  const buf = new Uint32Array(1)
  let x = 0
  do {
    crypto.getRandomValues(buf)
    x = buf[0]
  } while (x >= limit)
  return x % max
}

const pickOne = (arr) => arr[randomInt(arr.length)]

const getRandomChromeUserAgent = () => {
  try {
    const ua = new UserAgent(
      (data) =>
        data?.deviceCategory === 'desktop' &&
        typeof data?.userAgent === 'string' &&
        data.userAgent.includes('Chrome/') &&
        !data.userAgent.includes('Edg/') &&
        !data.userAgent.includes('OPR/')
    ).toString()
    return typeof ua === 'string' && ua.includes('Chrome/')
      ? ua
      : pickOne(FALLBACK_CHROME_UA)
  } catch {
    return pickOne(FALLBACK_CHROME_UA)
  }
}

const methodGuard = (request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }
  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Method Not Allowed' }, { status: 405 })
  }
  return null
}

async function fetchUpstreamJson(upstreamUrl, { timeoutMs = 6000 } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const upstreamRes = await fetch(upstreamUrl, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': getRandomChromeUserAgent()
      }
    })
    if (!upstreamRes.ok) throw new UpstreamError(upstreamRes.status)
    return await upstreamRes.json()
  } finally {
    clearTimeout(timer)
  }
}

const buildUpstreamError = (error) =>
  error instanceof UpstreamError
    ? jsonResponse(
        { error: 'Upstream Error', status: error.status },
        { status: 502 }
      )
    : jsonResponse(
        { error: 'Fetch Failed', message: error?.message || String(error) },
        { status: 502 }
      )

const cleanText = (value) => {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

const NAME_PREFIX_RE = /^(?:mr|mrs|ms|miss|dr|prof|rev|hon)\.?$/i
const NAME_SUFFIX_RE = /^(?:jr|sr|ii|iii|iv|v|phd|md|dds|dvm|esq)\.?$/i

const splitFullName = (value) => {
  const full = cleanText(value)
  if (!full) return {}
  const parts = full.split(/\s+/).filter(Boolean)
  while (parts.length > 2 && NAME_PREFIX_RE.test(parts[0])) parts.shift()
  while (parts.length > 2 && NAME_SUFFIX_RE.test(parts[parts.length - 1])) parts.pop()
  if (parts.length < 2) return {}
  return { first: parts[0], last: parts[parts.length - 1] }
}

const buildProfileResponse = ({ first, last, username, provider }) => {
  const cleanFirst = cleanText(first)
  const cleanLast = cleanText(last)
  if (!cleanFirst || !cleanLast) {
    return jsonResponse({ error: 'Invalid Upstream Response' }, { status: 502 })
  }
  const cleanHandle = cleanText(username)
  return jsonResponse(
    {
      first: cleanFirst,
      last: cleanLast,
      ...(cleanHandle ? { username: cleanHandle } : {}),
      provider
    },
    { status: 200 }
  )
}

const extractFakerUser = (record) => ({
  first:
    record?.firstname ||
    record?.first_name ||
    record?.first ||
    record?.name?.first ||
    record?.name?.firstname,
  last:
    record?.lastname ||
    record?.last_name ||
    record?.last ||
    record?.name?.last ||
    record?.name?.lastname,
  username: cleanText(
    record?.username ||
    record?.user_name ||
    record?.login?.username
  )
})

async function handleRandomUser(request, url) {
  const methodRes = methodGuard(request)
  if (methodRes) return methodRes

  const gender = parseGender(url.searchParams.get('gender'))
  const upstreamUrl = `https://randomuser.me/api/?inc=name,login&noinfo&nat=us&gender=${encodeURIComponent(gender)}`

  try {
    const upstreamJson = await fetchUpstreamJson(upstreamUrl)
    const entry = upstreamJson?.results?.[0]
    return buildProfileResponse({
      first: entry?.name?.first,
      last: entry?.name?.last,
      username: entry?.login?.username,
      provider: 'randomuser'
    })
  } catch (error) {
    return buildUpstreamError(error)
  }
}

async function handleRandomApi(request, url) {
  const methodRes = methodGuard(request)
  if (methodRes) return methodRes

  const gender = parseGender(url.searchParams.get('gender'))
  const upstreamUrl = `https://randomapi.dev/api/users?count=1&gender=${encodeURIComponent(gender)}`

  try {
    const upstreamJson = await fetchUpstreamJson(upstreamUrl)
    const entry = Array.isArray(upstreamJson?.data) ? upstreamJson.data[0] : upstreamJson?.data
    return buildProfileResponse({
      first: entry?.firstName,
      last: entry?.lastName,
      username: entry?.username,
      provider: 'randomapi'
    })
  } catch (error) {
    return buildUpstreamError(error)
  }
}

const DUMMYJSON_POOL_SIZE = { male: 102, female: 106 }

async function handleDummyJson(request, url) {
  const methodRes = methodGuard(request)
  if (methodRes) return methodRes

  const gender = parseGender(url.searchParams.get('gender'))
  const skip = randomInt(DUMMYJSON_POOL_SIZE[gender] || 100)
  const buildUrl = (offset) =>
    `https://dummyjson.com/users/filter?key=gender&value=${encodeURIComponent(gender)}&limit=1&skip=${offset}&select=firstName,lastName,username,gender`

  try {
    let upstreamJson = await fetchUpstreamJson(buildUrl(skip))
    let entry = upstreamJson?.users?.[0]
    if (!entry && skip > 0) {
      upstreamJson = await fetchUpstreamJson(buildUrl(0))
      entry = upstreamJson?.users?.[0]
    }
    return buildProfileResponse({
      first: entry?.firstName,
      last: entry?.lastName,
      username: entry?.username,
      provider: 'dummyjson'
    })
  } catch (error) {
    return buildUpstreamError(error)
  }
}

async function handleBeeceptor(request) {
  const methodRes = methodGuard(request)
  if (methodRes) return methodRes

  const upstreamUrl = 'https://fake-json-api.mock.beeceptor.com/users'

  try {
    const upstreamJson = await fetchUpstreamJson(upstreamUrl)
    const list = Array.isArray(upstreamJson) ? upstreamJson : []
    const entry = list.length ? pickOne(list) : null
    const { first, last } = splitFullName(entry?.name)
    return buildProfileResponse({
      first,
      last,
      username: entry?.username,
      provider: 'beeceptor'
    })
  } catch (error) {
    return buildUpstreamError(error)
  }
}

async function handleJsonFakery(request) {
  const methodRes = methodGuard(request)
  if (methodRes) return methodRes

  const upstreamUrl = 'https://jsonfakery.com/users/random'

  try {
    const upstreamJson = await fetchUpstreamJson(upstreamUrl)
    const entry = Array.isArray(upstreamJson) ? upstreamJson[0] : upstreamJson
    return buildProfileResponse({
      first: entry?.first_name || entry?.firstName,
      last: entry?.last_name || entry?.lastName,
      username: entry?.username,
      provider: 'jsonfakery'
    })
  } catch (error) {
    return buildUpstreamError(error)
  }
}

async function handleFakerApi(request, url) {
  const methodRes = methodGuard(request)
  if (methodRes) return methodRes

  const gender = parseGender(url.searchParams.get('gender'))
  const upstreamUrl = `https://fakerapi.it/api/v2/users?_quantity=1&_locale=en_US&_gender=${encodeURIComponent(gender)}`

  try {
    const upstreamJson = await fetchUpstreamJson(upstreamUrl)
    const record =
      (Array.isArray(upstreamJson?.data) ? upstreamJson.data[0] : null) ||
      upstreamJson?.data ||
      upstreamJson?.results?.[0] ||
      upstreamJson?.result
    const { first, last, username } = extractFakerUser(record)
    return buildProfileResponse({
      first,
      last,
      username,
      provider: 'fakerapi'
    })
  } catch (error) {
    return buildUpstreamError(error)
  }
}

const API_ROUTES = {
  '/api/randomuser': handleRandomUser,
  '/api/randomapi': handleRandomApi,
  '/api/dummyjson': handleDummyJson,
  '/api/beeceptor': handleBeeceptor,
  '/api/jsonfakery': handleJsonFakery,
  '/api/fakerapi': handleFakerApi
}

const APPLE_TOUCH_ICON_RE = /^\/apple-touch-icon(?:-[^/]+)?\.png$/i

function assetRequestForPath(request, url, pathname) {
  const nextUrl = new URL(url)
  nextUrl.pathname = pathname
  nextUrl.search = ''
  return new Request(nextUrl.toString(), request)
}

async function handleAppleTouchIcon(request, url, env) {
  const assetRes = await env.ASSETS.fetch(
    assetRequestForPath(request, url, '/apple-touch-icon.png')
  )
  if (!assetRes.ok) return assetRes
  const headers = new Headers(assetRes.headers)
  headers.set('Content-Type', 'image/png')
  headers.set('Cache-Control', 'public, max-age=604800')
  return new Response(request.method === 'HEAD' ? null : assetRes.body, {
    status: assetRes.status,
    statusText: assetRes.statusText,
    headers
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const normalizedPath = url.pathname.endsWith('/') && url.pathname.length > 1
      ? url.pathname.slice(0, -1)
      : url.pathname

    const apiHandler = API_ROUTES[normalizedPath]
    if (apiHandler) {
      return apiHandler(request, url)
    }

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: corsHeaders })
    }

    if (
      (request.method === 'GET' || request.method === 'HEAD') &&
      APPLE_TOUCH_ICON_RE.test(url.pathname)
    ) {
      return handleAppleTouchIcon(request, url, env)
    }

    if (url.pathname === '/') {
      return env.ASSETS.fetch(assetRequestForPath(request, url, '/index.html'))
    }

    const assetRes = await env.ASSETS.fetch(request)
    if (assetRes.status === 404 && !url.pathname.includes('.')) {
      return env.ASSETS.fetch(assetRequestForPath(request, url, '/index.html'))
    }
    return assetRes
  }
}
