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

const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)]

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

async function fetchUpstreamJson(upstreamUrl) {
  const upstreamRes = await fetch(upstreamUrl, {
    headers: {
      Accept: 'application/json',
      'User-Agent': getRandomChromeUserAgent()
    }
  })
  if (!upstreamRes.ok) throw new UpstreamError(upstreamRes.status)
  return upstreamRes.json()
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

const cleanUsername = (value) => {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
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
  username: cleanUsername(
    record?.username ||
    record?.user_name ||
    record?.login?.username
  )
})

async function handleNameFake(request, url) {
  const methodRes = methodGuard(request)
  if (methodRes) return methodRes

  const gender = parseGender(url.searchParams.get('gender'))
  const upstreamUrl = `https://api.namefake.com/english-united-states/${encodeURIComponent(gender)}/`

  try {
    const upstreamJson = await fetchUpstreamJson(upstreamUrl)
    const username = cleanUsername(upstreamJson?.username || upstreamJson?.email_u)
    const first =
      upstreamJson?.first_name || upstreamJson?.firstname || upstreamJson?.first
    const last =
      upstreamJson?.last_name || upstreamJson?.lastname || upstreamJson?.last

    if (first && last) {
      return jsonResponse(
        { first, last, ...(username ? { username } : {}), provider: 'namefake' },
        { status: 200 }
      )
    }

    const full = upstreamJson?.name
    if (typeof full === 'string') {
      const parts = full.trim().split(/\s+/).filter(Boolean)
      if (parts.length >= 2) {
        return jsonResponse(
          {
            first: parts[0],
            last: parts[parts.length - 1],
            ...(username ? { username } : {}),
            provider: 'namefake'
          },
          { status: 200 }
        )
      }
    }

    return jsonResponse({ error: 'Invalid Upstream Response' }, { status: 502 })
  } catch (error) {
    return buildUpstreamError(error)
  }
}

async function handleRandomUser(request, url) {
  const methodRes = methodGuard(request)
  if (methodRes) return methodRes

  const gender = parseGender(url.searchParams.get('gender'))
  const upstreamUrl = `https://randomuser.me/api/?inc=name,login&noinfo&nat=us&gender=${encodeURIComponent(gender)}`

  try {
    const upstreamJson = await fetchUpstreamJson(upstreamUrl)
    const entry = upstreamJson?.results?.[0]
    const first = entry?.name?.first
    const last = entry?.name?.last
    const username = cleanUsername(entry?.login?.username)
    if (!first || !last) {
      return jsonResponse({ error: 'Invalid Upstream Response' }, { status: 502 })
    }
    return jsonResponse(
      { first, last, ...(username ? { username } : {}), provider: 'randomuser' },
      { status: 200 }
    )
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
    if (!first || !last) {
      return jsonResponse({ error: 'Invalid Upstream Response' }, { status: 502 })
    }
    return jsonResponse(
      { first, last, ...(username ? { username } : {}), provider: 'fakerapi' },
      { status: 200 }
    )
  } catch (error) {
    return buildUpstreamError(error)
  }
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

    if (url.pathname === '/api/namefake' || url.pathname === '/api/namefake/') {
      return handleNameFake(request, url)
    }
    if (url.pathname === '/api/randomuser' || url.pathname === '/api/randomuser/') {
      return handleRandomUser(request, url)
    }
    if (url.pathname === '/api/fakerapi' || url.pathname === '/api/fakerapi/') {
      return handleFakerApi(request, url)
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
