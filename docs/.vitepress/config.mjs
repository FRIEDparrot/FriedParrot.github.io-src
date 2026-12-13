import { defineConfig } from 'vitepress'
import { knowledgeBase, knowledgeBaseSidebar, postsSidebar } from './generated/content-data.mjs'
import equationCitatorMarkdownIt from '@friedparrot/equation-citator'
import markdownItFootnote from 'markdown-it-footnote'

const KNOWLEDGE_BASE_ROUTE_PREFIX = 'knowledge-base/'
const FRONTMATTER_BOUNDARY = '\n---\n'
const MARKDOWN_EXTENSION_PATTERN = /\.md$/i
const TOP_LEVEL_HEADING_PATTERN = /^#\s+\S/
const FENCE_MARKER_PATTERN = /^\s*(```|~~~)/
const NOTE_HEADER_COMPONENT = '<KnowledgeNoteHeader />'

function titleFromRelativePath(relativePath = '') {
  const filename = relativePath.split('/').pop() || ''
  return filename.replace(MARKDOWN_EXTENSION_PATTERN, '')
}

function splitFrontmatter(source) {
  if (!source.startsWith('---\n')) {
    return { frontmatter: '', body: source }
  }

  const end = source.indexOf(FRONTMATTER_BOUNDARY, 4)
  if (end < 0) {
    return { frontmatter: '', body: source }
  }

  return {
    frontmatter: source.slice(0, end + 5),
    body: source.slice(end + 5)
  }
}

function escapeHtmlAttribute(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function hasTopLevelHeading(source) {
  let inFence = false

  for (const line of source.split('\n')) {
    if (FENCE_MARKER_PATTERN.test(line)) {
      inFence = !inFence
      continue
    }

    if (!inFence && TOP_LEVEL_HEADING_PATTERN.test(line)) return true
  }

  return false
}

function insertAfterFirstTopLevelHeading(body, content) {
  const lines = body.split('\n')
  const headingIndex = lines.findIndex((line) => TOP_LEVEL_HEADING_PATTERN.test(line))
  if (headingIndex < 0) return body

  lines.splice(headingIndex + 1, 0, '', content.trimEnd())
  return lines.join('\n')
}

const knowledgeBaseByRoute = new Map(
  knowledgeBase.map((entry) => [entry.route.replace(/^\//, ''), entry])
)

/**
 * Knowledge base notes written in Obsidian usually start at "## section"
 * level and never declare a page title, so the missing heading is added here.
 * The article header itself (banner, introduction, note facts, tags) is the
 * KnowledgeNoteHeader component, which reads the same generated data.
 */
function ensureKnowledgeBaseTitle(source, relativePath = '') {
  if (!relativePath.startsWith(KNOWLEDGE_BASE_ROUTE_PREFIX) || relativePath.endsWith('/index.md')) {
    return source
  }

  const { frontmatter, body } = splitFrontmatter(source.replaceAll('\r\n', '\n'))

  if (hasTopLevelHeading(body)) {
    return `${frontmatter}${insertAfterFirstTopLevelHeading(body, NOTE_HEADER_COMPONENT)}`
  }

  const heading = `<h1 class="knowledge-page-title">${escapeHtmlAttribute(titleFromRelativePath(relativePath))}</h1>`
  return `${frontmatter}${heading}\n\n${NOTE_HEADER_COMPONENT}\n\n${body.trimStart()}`
}

/**
 * Sidebar for the DB-LSM project documentation.
 *
 * The API reference itself is a Sphinx build served as static files from
 * `docs/public/projects/DB-LSM/api`, so those entries carry
 * `target: '_self'`: the attribute makes VitePress skip its client-side
 * router (it only handles markdown routes) and lets the browser load the
 * static page normally.
 */
const DB_LSM_API = '/projects/DB-LSM/api'
const dbLsmApiLink = (page) => ({ text: page, link: `${DB_LSM_API}/${page}.html`, target: '_self' })

const dbLsmSidebar = [
  {
    text: 'Documentation',
    items: [
      { text: 'Overview', link: '/projects/DB-LSM/' },
      { text: 'All modules', link: `${DB_LSM_API}/modules.html`, target: '_self' }
    ]
  },
  {
    text: 'Core',
    collapsed: false,
    items: [
      dbLsmApiLink('cellgen'),
      dbLsmApiLink('cellgen.problems'),
      dbLsmApiLink('cellgen.drivers'),
      dbLsmApiLink('cellgen.schedulers'),
      dbLsmApiLink('cellgen.backend'),
      dbLsmApiLink('cellgen.top'),
      dbLsmApiLink('cellgen.filters'),
      dbLsmApiLink('cellgen.sdf')
    ]
  },
  {
    text: 'Numerics & data',
    collapsed: false,
    items: [
      dbLsmApiLink('cellgen.optim'),
      dbLsmApiLink('cellgen.metrics'),
      dbLsmApiLink('cellgen.utils'),
      dbLsmApiLink('cellgen.materials')
    ]
  },
  {
    text: 'Setup & output',
    collapsed: false,
    items: [
      dbLsmApiLink('cellgen.benchmarks'),
      dbLsmApiLink('cellgen.cells'),
      dbLsmApiLink('cellgen.homo'),
      dbLsmApiLink('cellgen.io'),
      dbLsmApiLink('cellgen.plot'),
      dbLsmApiLink('cellgen.postprocessing'),
      dbLsmApiLink('cellgen.interfaces'),
      dbLsmApiLink('cellgen.protocols')
    ]
  }
]

export default defineConfig({
  title: "FriedParrot's Website",
  description: 'Personal blog and project knowledge base',
  lastUpdated: true,
  base: '/',
  lang: 'en-US',
  appearance: true,
  head: [
    ['link', { rel: 'icon', type: 'image/png', href: '/favicon.png' }],
    ['link', { rel: 'apple-touch-icon', href: '/favicon.png' }]
  ],
  themeConfig: {
    nav: [
      { text: 'Knowledge Base', link: '/knowledge-base/' },
      { text: 'Posts', link: '/posts/' },
      { text: 'Projects', link: '/projects' },
      { text: 'Tools', link: '/tools/' },
      { text: 'About Me', link: '/about' }
    ],
    search: {
      provider: 'local'
    },
    outline: [1, 3],
    outlineTitle: 'Outline',
    sidebar: {
      '/knowledge-base/': knowledgeBaseSidebar,
      '/posts/': postsSidebar,
      '/projects/DB-LSM/': dbLsmSidebar
    },
    socialLinks: [{ icon: 'github', link: 'https://github.com/FRIEDparrot' }]
  },
  /**
   * Knowledge base notes often start at "## section" level, so VitePress has
   * no heading to derive a page title from. Take it from the generated entry
   * instead, and reuse the vault introduction as the meta description.
   */
  transformPageData(pageData) {
    const relativePath = (pageData.relativePath || '').replace(MARKDOWN_EXTENSION_PATTERN, '')
    const entry = knowledgeBaseByRoute.get(relativePath)
    if (!entry) return

    if (!pageData.title) pageData.title = entry.title
    if (!pageData.description && entry.introduction) pageData.description = entry.introduction
  },
  markdown: {
    lineNumbers: true,
    math: true,
    config(md) {
      md.use(markdownItFootnote)
      md.use(equationCitatorMarkdownIt, {
        enableObsidianCallouts: true,
        logEmbedLinkRemapping: false,
        useHeadingIdSlug: true,
        pathMapping: [{ '/knowledge-base': 'docs/knowledge-base' }],
      })
      md.core.ruler.before('inline', 'repo-markdown-path', (state) => {
        state.env.markdownPath = state.env.relativePath ? `docs/${state.env.relativePath}` : ''
      })
      md.core.ruler.before('normalize', 'knowledge-base-title', (state) => {
        state.src = ensureKnowledgeBaseTitle(state.src, state.env.relativePath, state.env.frontmatter)
      })
    }
  }
})
