/**
 * Compact GitHub metadata loader for the home page project strip.
 *
 * The projects page uses a richer loader with stars, downloads and licenses;
 * this module only needs stars, language and the last push date, so it keeps
 * its own cache entry shape to avoid clobbering the projects page cache.
 * One GitHub owner listing covers every repo, with ungh.cc as a fallback when
 * the anonymous GitHub rate limit is exhausted.
 */

const CACHE_KEY = 'friedparrot.homeRepoMeta.v1'
const CACHE_TTL_MS = 12 * 60 * 60 * 1000
const OWNER = 'FRIEDparrot'
const CONCURRENCY = 3

function hasStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

export function readRepoCache() {
  if (!hasStorage()) return {}

  try {
    const parsed = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null')
    if (!parsed || typeof parsed !== 'object' || !parsed.data) return {}
    return parsed.data
  } catch {
    return {}
  }
}

function writeRepoCache(data) {
  if (!hasStorage()) return

  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ data }))
  } catch {
    // Cache writes are optional.
  }
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  return response.json()
}

function normalizeRepo(entry) {
  if (!entry) return null

  return {
    name: entry.name,
    description: entry.description || '',
    stars: typeof entry.stargazers_count === 'number' ? entry.stargazers_count : entry.stars ?? null,
    language: entry.language || null,
    pushedAt: entry.pushed_at || entry.pushedAt || entry.updated_at || entry.updatedAt || '',
    htmlUrl: entry.html_url || 'https://github.com/' + OWNER + '/' + entry.name,
    topics: Array.isArray(entry.topics) ? entry.topics : []
  }
}

async function loadFromGithub(projects) {
  const repos = await fetchJson('https://api.github.com/users/' + OWNER + '/repos?per_page=100&type=owner&sort=updated')
  if (!Array.isArray(repos)) throw new Error('Unexpected GitHub payload')

  const byName = new Map(repos.map((repo) => [String(repo.name).toLowerCase(), normalizeRepo(repo)]))
  return projects.map((project) => byName.get(project.name.toLowerCase()) || null)
}

async function loadFromUngh(projects, onResult) {
  for (let index = 0; index < projects.length; index += CONCURRENCY) {
    const batch = projects.slice(index, index + CONCURRENCY)

    await Promise.all(batch.map(async (project) => {
      try {
        const payload = await fetchJson('https://ungh.cc/repos/' + OWNER + '/' + project.name)
        onResult(project, normalizeRepo(payload && payload.repo))
      } catch {
        onResult(project, null)
      }
    }))
  }
}

/**
 * Resolves metadata for every registered project and reports each result as
 * soon as it is known. Cached values are emitted immediately so the strip can
 * render before the network settles, and lookups are skipped entirely while
 * the cache is still fresh.
 */
export async function loadProjectsMeta(projects, onResult) {
  const cache = readRepoCache()
  const pending = []

  projects.forEach((project) => {
    const cached = cache[project.name]
    if (cached && cached.cachedAt && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      onResult(project, cached)
    } else {
      pending.push(project)
    }
  })

  if (!pending.length) return

  const nextCache = { ...cache }
  const store = (project, meta) => {
    const value = meta
      ? { ...meta, cachedAt: Date.now() }
      : { name: project.name, htmlUrl: 'https://github.com/' + OWNER + '/' + project.name, cachedAt: Date.now() }
    nextCache[project.name] = value
    onResult(project, value)
  }

  try {
    const results = await loadFromGithub(pending)
    results.forEach((meta, index) => store(pending[index], meta))
  } catch {
    await loadFromUngh(pending, store)
  }

  writeRepoCache(nextCache)
}

export function formatCompactNumber(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '--'
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export function formatRelativeDate(value) {
  if (!value) return 'unknown'

  const time = Date.parse(value)
  if (Number.isNaN(time)) return 'unknown'

  const days = Math.round((Date.now() - time) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  if (days < 30) return days + ' days ago'
  if (days < 365) return Math.round(days / 30) + ' months ago'
  return Math.round(days / 365) + ' years ago'
}
