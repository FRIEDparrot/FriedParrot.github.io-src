/**
 * Page view counter for knowledge base notes.
 *
 * The site is fully static, so the totals come from a small public counter
 * service (abacus.jasoncameron.dev, a no-signup CountAPI replacement). Every
 * page load reads the current total, and the first load in a browser session
 * also increments it, so SPA navigation and refreshes inside one session do not
 * inflate the number. If the service is unreachable the device-local count is
 * shown instead, and the element title explains which number is on screen.
 */

const API_BASE = 'https://abacus.jasoncameron.dev'
const NAMESPACE = 'friedparrot-github-io'
const SESSION_PREFIX = 'friedparrot.viewed.'
const LOCAL_STORAGE_KEY = 'friedparrot.pageViews.v1'

function hasSession() {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined'
}

function hasLocal() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

/** Deterministic 32 bit FNV-1a hash, used to keep counter keys collision free. */
function hashString(value) {
  let hash = 0x811c9dc5

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }

  return hash.toString(36)
}

/**
 * Builds a stable, URL-safe counter key from a page path, for example
 * "advanced-mathematics-optimum-theories-2-kullback-leibler-divergence-1a2b3c".
 */
export function counterKeyFor(path = '') {
  const slug = decodeURIComponent(String(path))
    .replace(/^\//, '')
    .replace(/\.html$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-64)

  return (slug || 'root') + '-' + hashString(path)
}

function readLocalViews() {
  if (!hasLocal()) return {}

  try {
    const parsed = JSON.parse(window.localStorage.getItem(LOCAL_STORAGE_KEY) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function deviceViews(path = '') {
  return readLocalViews()[counterKeyFor(path)] || 0
}

function bumpDeviceViews(key) {
  if (!hasLocal()) return 0

  const views = readLocalViews()
  views[key] = (views[key] || 0) + 1

  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(views))
  } catch {
    // Storage may be unavailable; the remote total is still shown.
  }

  return views[key]
}

/**
 * Resolves the view total for a page. Returns an object with the number to
 * display and a flag telling whether it came from the public counter.
 */
export async function loadPageViews(path = '') {
  const key = counterKeyFor(path)
  const local = bumpDeviceViews(key)

  if (typeof fetch !== 'function') return { total: local, remote: false }

  const counted = hasSession() && window.sessionStorage.getItem(SESSION_PREFIX + key) === '1'
  const endpoint = API_BASE + '/' + (counted ? 'get' : 'hit') + '/' + NAMESPACE + '/' + key

  try {
    const response = await fetch(endpoint, { headers: { Accept: 'application/json' } })
    if (!response.ok) throw new Error('HTTP ' + response.status)

    const payload = await response.json()
    const total = Number(payload && payload.value)
    if (!Number.isFinite(total)) throw new Error('Unexpected payload')

    if (hasSession()) window.sessionStorage.setItem(SESSION_PREFIX + key, '1')
    return { total, remote: true }
  } catch {
    return { total: local, remote: false }
  }
}
