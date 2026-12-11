/**
 * Local reading statistics.
 *
 * The site is fully static (GitHub Pages), so there is no server that could
 * count views. Instead every article visit is recorded in localStorage and the
 * numbers are presented as device-local reading activity, which is what the
 * home page and the knowledge base cards display.
 */

const STORAGE_KEY = 'friedparrot.readingHistory.v1'
const MAX_ENTRIES = 400

function hasStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function normalizePath(path = '') {
  let value = path

  try {
    value = decodeURIComponent(value)
  } catch {
    // Keep the raw path when it is not valid percent-encoding.
  }

  value = value.split('#')[0].split('?')[0]

  // The VitePress router reports routes as "<name>.html"; content routes are
  // stored without the suffix so both forms resolve to the same entry.
  if (value.endsWith('/index.html')) value = value.slice(0, -'index.html'.length)
  else if (value.endsWith('.html')) value = value.slice(0, -'.html'.length)

  return value.length > 1 && value.endsWith('/') ? value.slice(0, -1) : value
}

export function readHistory() {
  if (!hasStorage()) return {}

  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeHistory(history) {
  if (!hasStorage()) return

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history))
  } catch {
    // Storage can be full or disabled; reading statistics are best-effort.
  }
}

/**
 * Records one visit to an article. The meta argument carries the display
 * title, reading minutes and section so the home page can show a history
 * without re-reading the content data.
 */
export function recordReading(path, meta = {}) {
  if (!hasStorage()) return

  const key = normalizePath(path)
  if (!key || key === '/' || key.startsWith('/knowledge-base/_tags')) return

  const history = readHistory()
  const previous = history[key] || { visits: 0, minutes: 0 }

  history[key] = {
    visits: previous.visits + 1,
    title: meta.title || previous.title || key.split('/').pop(),
    section: meta.section || previous.section || 'knowledge-base',
    minutes: meta.minutes || previous.minutes || 0,
    words: meta.words || previous.words || 0,
    lastReadAt: new Date().toISOString()
  }

  const keys = Object.keys(history)
  if (keys.length > MAX_ENTRIES) {
    keys
      .sort((a, b) => Date.parse(history[a].lastReadAt || 0) - Date.parse(history[b].lastReadAt || 0))
      .slice(0, keys.length - MAX_ENTRIES)
      .forEach((staleKey) => delete history[staleKey])
  }

  writeHistory(history)
}

export function clearHistory() {
  if (!hasStorage()) return

  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage failures.
  }
}

/**
 * Aggregates the stored history into the numbers shown on the home page:
 * distinct articles read, total visits and the summed estimated reading time
 * of the articles that were opened.
 */
export function summarizeHistory() {
  const history = readHistory()
  const entries = Object.entries(history).map(([path, value]) => ({ path, ...value }))
  entries.sort((a, b) => Date.parse(b.lastReadAt || 0) - Date.parse(a.lastReadAt || 0))

  return {
    entries,
    totalArticles: entries.length,
    totalVisits: entries.reduce((sum, entry) => sum + (entry.visits || 0), 0),
    totalMinutes: entries.reduce((sum, entry) => sum + (entry.minutes || 0), 0),
    lastRead: entries[0] || null,
    mostRead: [...entries].sort((a, b) => (b.visits || 0) - (a.visits || 0))[0] || null
  }
}

export function normalizeContentPath(path) {
  return normalizePath(path)
}

export function findContentEntry(contentEntries, path) {
  const key = normalizePath(path)
  return contentEntries.find((entry) => normalizePath(entry.route) === key) || null
}
