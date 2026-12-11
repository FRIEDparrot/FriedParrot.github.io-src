import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const repoRoot = process.cwd()
const docsRoot = path.join(repoRoot, 'docs')
const knowledgeBaseRoot = path.join(docsRoot, 'knowledge-base')
const postsRoot = path.join(docsRoot, 'posts')
const tagsRoot = path.join(docsRoot, 'tags')
const knowledgeBaseTagsRoot = path.join(knowledgeBaseRoot, '_tags')
const generatedDir = path.join(docsRoot, '.vitepress', 'generated')
const generatedModulePath = path.join(generatedDir, 'content-data.mjs')
const generatedListingMarker = '<!-- AUTO-GENERATED: content-listing -->'
const legacyKnowledgeBaseListingMarker = '<!-- AUTO-GENERATED: knowledge-base-listing -->'
const WORDS_PER_MINUTE = 180

fs.mkdirSync(generatedDir, { recursive: true })

function getMarkdownFiles(dir) {
  if (!fs.existsSync(dir)) return []

  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (['assets', '.obsidian', '.git', '_tags'].includes(entry.name)) continue
      files.push(...getMarkdownFiles(fullPath))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(fullPath)
    }
  }

  return files
}

function splitFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) {
    return { frontmatter: '', body: raw }
  }

  const end = normalized.indexOf('\n---\n', 4)
  if (end < 0) {
    return { frontmatter: '', body: raw }
  }

  return {
    frontmatter: normalized.slice(4, end),
    body: normalized.slice(end + 5)
  }
}

function cleanTag(tag = '') {
  return tag.trim().replace(/^['"]|['"]$/g, '').replace(/^#/, '')
}

function parseTags(frontmatter, body) {
  const tags = new Set()
  const frontmatterTags = frontmatter.match(/(?:^|\n)tags:\s*\[([^\]]*)\]/m)
  if (frontmatterTags?.[1]) {
    for (const tag of frontmatterTags[1].split(',')) {
      const cleaned = cleanTag(tag)
      if (cleaned) tags.add(cleaned)
    }
  }

  const blockTags = frontmatter.match(/(?:^|\n)tags:\s*\n((?:\s+-\s*.+(?:\n|$))+)/m)
  if (blockTags?.[1]) {
    for (const tag of blockTags[1].split('\n')) {
      const cleaned = cleanTag(tag.replace(/^\s+-\s*/, ''))
      if (cleaned) tags.add(cleaned)
    }
  }

  const hashtagMatches = body.match(/(^|\s)#([A-Za-z][\w-]*)/g) || []
  for (const match of hashtagMatches) {
    const tag = match.trim().slice(1)
    if (tag) tags.add(tag)
  }

  return [...tags].sort((a, b) => a.localeCompare(b))
}

function parseTitle(frontmatter, body, filename) {
  return filename.replace(/\.md$/, '')
}

/**
 * Reads a single-line frontmatter value, tolerating quoted strings.
 * Returns null when the key is absent or empty.
 */
function frontmatterValue(frontmatter, key) {
  if (!frontmatter) return null
  const pattern = new RegExp('(?:^|\n)' + key + ':[ \t]*(.+?)[ \t]*(?:\n|$)')
  const match = pattern.exec(frontmatter)
  if (!match) return null
  const value = match[1].trim().replace(/^['"]|['"]$/g, '').trim()
  return value || null
}

/**
 * Strips markdown noise so the remaining text can be counted or previewed.
 * Fenced code, inline code, html tags, image embeds and link targets are
 * removed; link labels and math bodies stay because they carry meaning.
 */
function stripMarkdownNoise(body) {
  return body
    .replace(/`{3}[\s\S]*?`{3}/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/!\[\[[^\]]*\]\]/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]|]*)(?:\|[^\]]*)?\]\]/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`[^`\n]*`/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, ' ')
    .replace(/^\s*>\s?/gm, ' ')
    .replace(/^\s*[-*+]\s+/gm, ' ')
    .replace(/^\s*\d+\.\s+/gm, ' ')
}

function countWords(body) {
  const cleaned = stripMarkdownNoise(body)
  return cleaned.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length
}

function readingMinutesFor(words) {
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE))
}

function firstParagraph(body) {
  const cleaned = stripMarkdownNoise(body)
  for (const block of cleaned.split(/\n{2,}/)) {
    const text = block.replace(/\s+/g, ' ').trim()
    if (text.length < 40) continue
    if (/^[|\-+:=]/.test(text)) continue
    return text.length > 240 ? text.slice(0, 237).trimEnd() + '...' : text
  }
  return null
}

/**
 * Resolves a banner frontmatter value into a browser URL.
 * Supported forms: an Obsidian wikilink (path relative to the knowledge base
 * root), a site-absolute path served from docs/public, or a path relative to
 * the note folder. Returns null when the referenced file does not exist, so a
 * card never renders a broken image.
 */
function resolveBanner(rawValue, noteAbsolutePath) {
  if (!rawValue) return null

  let value = String(rawValue).trim().replace(/^['"]|['"]$/g, '')
  const wikiLink = /^\[\[(.+?)(?:\|.*)?\]\]$/.exec(value)
  if (wikiLink) value = wikiLink[1].trim()
  if (!value) return null
  if (/^https?:\/\//i.test(value) || value.startsWith('data:')) return value

  if (value.startsWith('/')) {
    const published = path.join(docsRoot, 'public', value.replace(/^\//, ''))
    return fs.existsSync(published) ? value : null
  }

  const candidates = [
    path.join(knowledgeBaseRoot, value),
    path.join(path.dirname(noteAbsolutePath), value)
  ]

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue
    const relative = path.relative(docsRoot, candidate).replace(/\\/g, '/')
    return '/' + relative.split('/').map((segment) => encodeURIComponent(segment)).join('/')
  }

  return null
}

/**
 * Builds a map of repo-relative posix path -> ISO date of the last commit that
 * touched it. One git call covers the whole tree; without git (or for files
 * that are still untracked) callers fall back to the file mtime.
 */
function readGitDates() {
  const dates = new Map()

  try {
    const stdout = execFileSync(
      'git',
      ['-c', 'core.quotePath=false', 'log', '--format=commit:%cI', '--name-only'],
      { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
    )

    let current = null
    for (const line of stdout.split('\n')) {
      if (line.startsWith('commit:')) {
        current = line.slice('commit:'.length).trim()
        continue
      }

      const file = line.trim()
      if (!current || !file || dates.has(file)) continue
      dates.set(file, current)
    }
  } catch {
    // Git metadata is optional: the mtime fallback keeps the build working.
  }

  return dates
}

function fileModifiedAt(absolutePath) {
  try {
    return fs.statSync(absolutePath).mtime.toISOString()
  } catch {
    return null
  }
}

const gitDates = readGitDates()

/**
 * Optional path to the Obsidian vault that feeds docs/knowledge-base. When it
 * exists (local authoring machine) the note mtime is the true "last edited"
 * time; on CI the directory is absent and commit dates are used instead.
 */
function resolveKnowledgeBaseSourceRoot() {
  const candidates = [
    process.env.KB_SOURCE_VAULT,
    path.join(repoRoot, '..', 'FriedParrot.github.io-markdown', 'knowledge-base')
  ].filter(Boolean)

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate
  }

  return null
}

const knowledgeBaseSourceRoot = resolveKnowledgeBaseSourceRoot()

function sourceModifiedAt(sourceRoot, relativePath) {
  if (!sourceRoot) return null
  const sourceFile = path.join(sourceRoot, relativePath)
  return fs.existsSync(sourceFile) ? fileModifiedAt(sourceFile) : null
}

function collectMarkdownEntries(rootDir, section, sourceRoot = null) {
  const files = getMarkdownFiles(rootDir).filter((file) => path.basename(file) !== 'index.md')
  const entries = []

  for (const file of files) {
    const originalRaw = fs.readFileSync(file, 'utf8')
    if (originalRaw.startsWith(generatedListingMarker)) continue

    const rel = path.relative(docsRoot, file).replace(/\\/g, '/')

    const { frontmatter, body } = splitFrontmatter(originalRaw)
    const route = '/' + rel.replace(/\.md$/, '')

    const tags = parseTags(frontmatter, body)
    const title = parseTitle(frontmatter, body, path.basename(file))

    const relativeToRoot = path.relative(rootDir, file)
    const folderPath = path.dirname(relativeToRoot)
    const categorySegments = folderPath === '.' ? [] : folderPath.split(path.sep)
    const categories =
      categorySegments.length === 0
        ? ['Unclassified']
        : categorySegments.map((segment) => segment.replace(/[-_]/g, ' '))

    const words = countWords(body)
    const introduction =
      frontmatterValue(frontmatter, 'introduction') ||
      frontmatterValue(frontmatter, 'summary') ||
      firstParagraph(body)

    entries.push({
      title,
      route,
      tags,
      categories,
      categorySegments,
      section,
      introduction,
      banner: resolveBanner(
        frontmatterValue(frontmatter, 'banner') || frontmatterValue(frontmatter, 'thumbnail'),
        file
      ),
      updatedAt: sourceModifiedAt(sourceRoot, relativeToRoot) || gitDates.get(rel) || fileModifiedAt(file),
      words,
      readingMinutes: readingMinutesFor(words)
    })
  }

  entries.sort((a, b) => a.title.localeCompare(b.title))
  return entries
}

const knowledgeBase = collectMarkdownEntries(knowledgeBaseRoot, 'knowledge-base', knowledgeBaseSourceRoot)
const posts = collectMarkdownEntries(postsRoot, 'posts')

const tagsMap = new Map()

for (const entry of knowledgeBase) {
  for (const tag of entry.tags) {
    if (!tagsMap.has(tag)) tagsMap.set(tag, [])
    tagsMap.get(tag).push(entry)
  }
}

function folderRoute(routeRoot, segments) {
  const encodedSegments = segments.map((segment) => encodeURIComponent(segment)).join('/')
  return encodedSegments ? routeRoot + '/' + encodedSegments + '/' : routeRoot + '/'
}

function markdownLinkTarget(link) {
  return link.split('/').map((segment) => encodeURIComponent(segment)).join('/')
}

function tagLabel(segments) {
  const joined = segments.join('/')
  return joined.startsWith('#') ? joined : '#' + joined
}

function makeSidebar(postsList, routeRoot) {
  const root = {}

  for (const post of postsList) {
    let categoryNode = root
    for (const [index, category] of post.categories.entries()) {
      if (!categoryNode[category]) {
        categoryNode[category] = {
          children: {},
          link: post.categorySegments.length
            ? folderRoute(routeRoot, post.categorySegments.slice(0, index + 1))
            : undefined
        }
      }
      categoryNode = categoryNode[category].children
    }
    categoryNode.__posts = categoryNode.__posts || []
    categoryNode.__posts.push({ text: post.title, link: post.route })
  }

  function buildItems(treeNode) {
    const items = []

    for (const [name, value] of Object.entries(treeNode)) {
      if (name === '__posts') continue

      const nestedItems = buildItems(value.children)
      const directPosts = value.children.__posts || []

        items.push({
          text: name,
          link: value.link,
          collapsed: true,
          items: [...directPosts.sort((a, b) => a.text.localeCompare(b.text)), ...nestedItems]
        })
    }

    return items.sort((a, b) => a.text.localeCompare(b.text))
  }

  return buildItems(root)
}

function makeTagSidebar(postsList, tagRouteRoot = '/knowledge-base/_tags') {
  const root = {}

  for (const post of postsList) {
    for (const tag of post.tags) {
      const segments = tag.split(/[\\/]/).filter(Boolean)
      if (!segments.length) continue

      let tagNode = root
        for (const [index, segment] of segments.entries()) {
          if (!tagNode[segment]) {
            tagNode[segment] = {
              children: {},
              link: tagRouteRoot ? folderRoute(tagRouteRoot, segments.slice(0, index + 1)) : undefined
            }
          }
          tagNode = tagNode[segment].children
        }

      tagNode.__posts = tagNode.__posts || []
      tagNode.__posts.push({ text: post.title, link: post.route })
    }
  }

  return makeSidebarFromTree(root)
}

function makeSidebarFromTree(root) {
  function buildItems(treeNode) {
    const items = []

    for (const [name, value] of Object.entries(treeNode)) {
      if (name === '__posts') continue

      const nestedItems = buildItems(value.children)
      const directPosts = value.children.__posts || []

      items.push({
        text: name,
        link: value.link,
        collapsed: true,
        items: [...directPosts.sort((a, b) => a.text.localeCompare(b.text)), ...nestedItems]
      })
    }

    return items.sort((a, b) => a.text.localeCompare(b.text))
  }

  return buildItems(root)
}

const knowledgeBaseSidebar = makeSidebar(knowledgeBase, '/knowledge-base')
const knowledgeBaseTagSidebar = makeTagSidebar(knowledgeBase)
const postsSidebar = makeSidebar(posts, '/posts')
const postsTagSidebar = makeTagSidebar(posts, null)

for (const [tag, list] of tagsMap.entries()) {
  list.sort((a, b) => a.title.localeCompare(b.title))
}

const allTags = [...tagsMap.keys()].sort((a, b) => a.localeCompare(b))

const knowledgeBaseTagStats = allTags
  .map((tag) => ({ tag, count: tagsMap.get(tag).length }))
  .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))

/**
 * Newest-first view used by the home page feed and the index layouts.
 * Entries without date information sort last, then by title.
 */
function byRecency(list) {
  return [...list].sort((a, b) => {
    const left = a.updatedAt ? Date.parse(a.updatedAt) : 0
    const right = b.updatedAt ? Date.parse(b.updatedAt) : 0
    return right - left || a.title.localeCompare(b.title)
  })
}

const latestKnowledgeBase = byRecency(knowledgeBase)
const latestPosts = byRecency(posts)

const knowledgeBaseFolders = new Set()
for (const entry of knowledgeBase) {
  for (let index = 1; index <= entry.categorySegments.length; index += 1) {
    knowledgeBaseFolders.add(entry.categorySegments.slice(0, index).join('/'))
  }
}

const contentStats = {
  generatedAt: new Date().toISOString(),
  notes: knowledgeBase.length,
  posts: posts.length,
  folders: knowledgeBaseFolders.size,
  tags: allTags.length,
  words: knowledgeBase.reduce((sum, entry) => sum + entry.words, 0),
  readingMinutes: knowledgeBase.reduce((sum, entry) => sum + entry.readingMinutes, 0),
  bannerCount: knowledgeBase.filter((entry) => entry.banner).length,
  introductionCount: knowledgeBase.filter((entry) => entry.introduction).length,
  latestUpdate: latestKnowledgeBase[0]?.updatedAt || null
}

function writeIfGeneratedOrMissing(filePath, content) {
  if (fs.existsSync(filePath)) {
    const existing = fs.readFileSync(filePath, 'utf8')
    if (!isGeneratedListing(existing)) return
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, content)
}

function isGeneratedListing(content) {
  return content.includes(generatedListingMarker) || content.includes(legacyKnowledgeBaseListingMarker)
}

// Remove generated folder landing pages before rebuilding them so deleted notes cannot leave stale routes behind.
function removeIndexPages(rootDir) {
  if (!fs.existsSync(rootDir)) return

  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const fullPath = path.join(rootDir, entry.name)

    if (entry.isDirectory()) {
      if (['assets', '.obsidian', '.git'].includes(entry.name)) continue
      removeIndexPages(fullPath)
    } else if (entry.isFile() && entry.name === 'index.md') {
      fs.rmSync(fullPath, { force: true })
    }
  }
}

function listDirectCategoryPosts(postsList, segments) {
  return postsList.filter((post) =>
    post.categorySegments.length === segments.length &&
    segments.every((segment, index) => post.categorySegments[index] === segment)
  )
}

function listDirectCategorySubfolders(postsList, segments) {
  const folders = new Set()

  for (const post of postsList) {
    if (!segments.every((segment, index) => post.categorySegments[index] === segment)) continue
    const nextSegment = post.categorySegments[segments.length]
    if (nextSegment) folders.add(nextSegment)
  }

  return [...folders].sort((a, b) => a.localeCompare(b))
}

/**
 * Knowledge base index pages carry frontmatter only: KnowledgeIndexLayout
 * renders the folder/tag cards from generated data, so no markdown list is
 * emitted (it would duplicate the cards).
 */
function renderKnowledgeIndexPage({ title, description, kind, segments }) {
  const frontmatter = [
    '---',
    'layout: KnowledgeIndexLayout',
    'kbIndexKind: ' + JSON.stringify(kind),
    'kbSegments: ' + JSON.stringify(segments),
    'title: ' + JSON.stringify(title),
    'description: ' + JSON.stringify(description),
    'aside: false',
    '---'
  ].join('\n')

  return frontmatter + '\n' + generatedListingMarker + '\n'
}

function writeFolderPages(postsList, rootDir) {
  const folderKeys = new Set()

  for (const post of postsList) {
    for (let index = 1; index <= post.categorySegments.length; index += 1) {
      folderKeys.add(post.categorySegments.slice(0, index).join('/'))
    }
  }

  for (const key of folderKeys) {
    const segments = key.split('/').filter(Boolean)
    const title = segments.at(-1).replace(/[-_]/g, ' ')
    const pagePath = path.join(rootDir, ...segments, 'index.md')

    if (rootDir === knowledgeBaseRoot) {
      writeIfGeneratedOrMissing(
        pagePath,
        renderKnowledgeIndexPage({
          title,
          description: 'Notes filed under ' + segments.join(' / ') + '.',
          kind: 'folder',
          segments
        })
      )
      continue
    }

    const subfolders = listDirectCategorySubfolders(postsList, segments)
    const posts = listDirectCategoryPosts(postsList, segments).sort((a, b) => a.title.localeCompare(b.title))
    const lines = [generatedListingMarker, '# ' + title, '']

    if (subfolders.length) {
      lines.push('## Folders', '')
      for (const folder of subfolders) {
        lines.push('- [' + folder.replace(/[-_]/g, ' ') + '](' + markdownLinkTarget(folder + '/') + ')')
      }
      lines.push('')
    }

    if (posts.length) {
      lines.push('## Notes', '')
      for (const post of posts) {
        lines.push('- [' + post.title + '](' + markdownLinkTarget(post.route) + ')')
      }
      lines.push('')
    }

    writeIfGeneratedOrMissing(pagePath, lines.join('\n') + '\n')
  }
}

function writeSectionIndex(postsList, rootDir, title, description) {
  if (rootDir === knowledgeBaseRoot) {
    fs.writeFileSync(
      path.join(rootDir, 'index.md'),
      renderKnowledgeIndexPage({ title, description, kind: 'root', segments: [] })
    )
    return
  }

  const subfolders = listDirectCategorySubfolders(postsList, [])
  const unclassifiedPosts = postsList
    .filter((post) => post.categorySegments.length === 0)
    .sort((a, b) => a.title.localeCompare(b.title))
  const lines = [
    generatedListingMarker,
    '# ' + title,
    '',
    description,
    ''
  ]

  if (subfolders.length) {
    lines.push('## Folders', '')
    for (const folder of subfolders) {
      lines.push('- [' + folder.replace(/[-_]/g, ' ') + '](' + markdownLinkTarget(folder + '/') + ')')
    }
    lines.push('')
  }

  if (unclassifiedPosts.length) {
    lines.push('## unclassified', '')
    for (const post of unclassifiedPosts) {
      lines.push('- [' + post.title + '](' + markdownLinkTarget(post.route) + ')')
    }
    lines.push('')
  }

  fs.writeFileSync(path.join(rootDir, 'index.md'), lines.join('\n') + '\n')
}

function tagSegments(tag) {
  return tag.split(/[\\/]/).filter(Boolean)
}

function listDirectTagSubfolders(tagsList, segments) {
  const folders = new Set()

  for (const tag of tagsList) {
    const segmentsForTag = tagSegments(tag)
    if (!segments.every((segment, index) => segmentsForTag[index] === segment)) continue
    const nextSegment = segmentsForTag[segments.length]
    if (nextSegment) folders.add(nextSegment)
  }

  return [...folders].sort((a, b) => a.localeCompare(b))
}

function writeKnowledgeBaseTagPages() {
  fs.rmSync(knowledgeBaseTagsRoot, { recursive: true, force: true })
  fs.mkdirSync(knowledgeBaseTagsRoot, { recursive: true })

  fs.writeFileSync(
    path.join(knowledgeBaseTagsRoot, 'index.md'),
    renderKnowledgeIndexPage({
      title: 'Tags',
      description: 'Every tag used across the knowledge base.',
      kind: 'tags-root',
      segments: []
    })
  )

  const tagKeys = new Set()

  for (const tag of allTags) {
    const segments = tagSegments(tag)
    for (let index = 1; index <= segments.length; index += 1) {
      tagKeys.add(segments.slice(0, index).join('/'))
    }
  }

  for (const key of tagKeys) {
    const segments = key.split('/').filter(Boolean)
    const pagePath = path.join(knowledgeBaseTagsRoot, ...segments, 'index.md')
    fs.mkdirSync(path.dirname(pagePath), { recursive: true })
    fs.writeFileSync(
      pagePath,
      renderKnowledgeIndexPage({
        title: tagLabel(segments),
        description: 'Notes tagged ' + tagLabel(segments) + '.',
        kind: 'tag',
        segments
      })
    )
  }
}

function removeGeneratedTagPages() {
  fs.rmSync(tagsRoot, { recursive: true, force: true })
}

removeGeneratedTagPages()
removeIndexPages(knowledgeBaseRoot)
removeIndexPages(postsRoot)
writeSectionIndex(knowledgeBase, knowledgeBaseRoot, 'Knowledge Base', 'Browse knowledge base notes from the left sidebar by folder or tag.')
writeFolderPages(knowledgeBase, knowledgeBaseRoot)
writeSectionIndex(posts, postsRoot, 'Posts', 'Browse posts from the left sidebar by folder or tag.')
writeFolderPages(posts, postsRoot)
writeKnowledgeBaseTagPages()

const moduleContent = [
  'export const knowledgeBase = ' + JSON.stringify(knowledgeBase, null, 2),
  'export const knowledgeBaseSidebar = ' + JSON.stringify(knowledgeBaseSidebar, null, 2),
  'export const knowledgeBaseTagSidebar = ' + JSON.stringify(knowledgeBaseTagSidebar, null, 2),
  'export const posts = ' + JSON.stringify(posts, null, 2),
  'export const postsSidebar = ' + JSON.stringify(postsSidebar, null, 2),
  'export const postsTagSidebar = ' + JSON.stringify(postsTagSidebar, null, 2),
  'export const tags = ' + JSON.stringify(allTags, null, 2),
  'export const knowledgeBaseTagStats = ' + JSON.stringify(knowledgeBaseTagStats, null, 2),
  'export const latestKnowledgeBase = ' + JSON.stringify(latestKnowledgeBase, null, 2),
  'export const latestPosts = ' + JSON.stringify(latestPosts, null, 2),
  'export const contentStats = ' + JSON.stringify(contentStats, null, 2)
].join('\n\n') + '\n'

fs.writeFileSync(generatedModulePath, moduleContent)
