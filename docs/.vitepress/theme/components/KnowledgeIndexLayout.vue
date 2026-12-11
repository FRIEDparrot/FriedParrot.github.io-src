<script setup>
import { computed, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { knowledgeBase, knowledgeBaseTagStats, contentStats } from '../../generated/content-data.mjs'
import { summarizeHistory, normalizeContentPath } from '../data/reading-history.js'
import KnowledgeCard from './KnowledgeCard.vue'

const { frontmatter } = useData()

const kind = computed(() => frontmatter.value.kbIndexKind || 'root')
const segments = computed(() => (Array.isArray(frontmatter.value.kbSegments) ? frontmatter.value.kbSegments : []))
const title = computed(() => frontmatter.value.title || 'Knowledge Base')
const description = computed(() => frontmatter.value.description || '')

const sortBy = ref('updated')
const query = ref('')
const readCounts = ref({})

onMounted(() => {
  const summary = summarizeHistory()
  readCounts.value = Object.fromEntries(summary.entries.map((entry) => [normalizeContentPath(entry.path), entry.visits || 0]))
})

function tagSegments(tag) {
  return tag.split(/[\\/]/).filter(Boolean)
}

function isUnderFolder(entry) {
  const prefix = segments.value
  return prefix.every((segment, index) => entry.categorySegments[index] === segment)
}

function isDirectChild(entry) {
  return entry.categorySegments.length === segments.value.length && isUnderFolder(entry)
}

function matchesTag(entry) {
  const prefix = segments.value
  if (!prefix.length) return true
  return entry.tags.some((tag) => prefix.every((segment, index) => tagSegments(tag)[index] === segment))
}

const subfolders = computed(() => {
  if (kind.value !== 'folder') return []

  const buckets = new Map()
  for (const entry of knowledgeBase) {
    if (!isUnderFolder(entry)) continue
    const next = entry.categorySegments[segments.value.length]
    if (!next) continue
    if (!buckets.has(next)) buckets.set(next, { name: next, count: 0, samples: [] })
    const bucket = buckets.get(next)
    bucket.count += 1
    if (bucket.samples.length < 3) bucket.samples.push(entry.title)
  }

  return [...buckets.values()]
    .map((bucket) => ({
      ...bucket,
      href: withBase('/knowledge-base/' + segments.value.concat(bucket.name).map(encodeURIComponent).join('/') + '/')
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
})

const rootFolders = computed(() => {
  if (kind.value !== 'root') return []

  const buckets = new Map()
  for (const entry of knowledgeBase) {
    const top = entry.categorySegments[0]
    if (!top) continue
    if (!buckets.has(top)) buckets.set(top, { name: top, count: 0, samples: [] })
    const bucket = buckets.get(top)
    bucket.count += 1
    if (bucket.samples.length < 3) bucket.samples.push(entry.title)
  }

  return [...buckets.values()]
    .map((bucket) => ({
      ...bucket,
      href: withBase('/knowledge-base/' + encodeURIComponent(bucket.name) + '/')
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
})

const folderTiles = computed(() => (kind.value === 'root' ? rootFolders.value : subfolders.value))

const recentlyUpdated = computed(() => knowledgeBase.slice(0, 3))

const notes = computed(() => {
  let list = []

  if (kind.value === 'root' || kind.value === 'tags-root') list = knowledgeBase
  else if (kind.value === 'folder') list = knowledgeBase.filter(isUnderFolder)
  else list = knowledgeBase.filter(matchesTag)

  const needle = query.value.trim().toLowerCase()
  if (needle) {
    list = list.filter((entry) =>
      (entry.title + ' ' + (entry.introduction || '') + ' ' + entry.tags.join(' ')).toLowerCase().includes(needle)
    )
  }

  return [...list].sort((a, b) => {
    if (sortBy.value === 'title') return a.title.localeCompare(b.title)
    if (sortBy.value === 'reading') return b.readingMinutes - a.readingMinutes
    return Date.parse(b.updatedAt || 0) - Date.parse(a.updatedAt || 0)
  })
})

const notesHeading = computed(() => {
  if (kind.value === 'root') return 'All notes'
  if (kind.value === 'tag') return 'Notes with this tag'
  if (kind.value === 'tags-root') return 'All notes'
  return 'Notes in this folder'
})

const tagsForCloud = computed(() =>
  kind.value === 'tag' || kind.value === 'folder' || kind.value === 'root'
    ? knowledgeBaseTagStats.slice(0, 24)
    : knowledgeBaseTagStats.slice(0, 24)
)

const breadcrumbs = computed(() => {
  const base = [{ label: 'Knowledge base', href: withBase('/knowledge-base/') }]

  if (kind.value === 'tags-root') return base.concat([{ label: 'Tags', href: withBase('/knowledge-base/_tags/') }])
  if (kind.value === 'tag') {
    return base.concat([
      { label: 'Tags', href: withBase('/knowledge-base/_tags/') },
      { label: segments.value.join('/'), href: '' }
    ])
  }

  return base.concat(
    segments.value.map((segment, index) => ({
      label: segment,
      href: withBase('/knowledge-base/' + segments.value.slice(0, index + 1).map(encodeURIComponent).join('/') + '/')
    }))
  )
})

const stats = computed(() => [
  { label: 'Notes', value: contentStats.notes },
  { label: 'Tags', value: contentStats.tags },
  { label: 'Folders', value: contentStats.folders },
  { label: 'Reading time', value: contentStats.readingMinutes + ' min' },
  { label: 'Words', value: contentStats.words.toLocaleString('en-US') }
])

function readCountFor(entry) {
  return readCounts.value[normalizeContentPath(entry.route)] || 0
}

const sortOptions = [
  { id: 'updated', label: 'Recently updated' },
  { id: 'title', label: 'Title' },
  { id: 'reading', label: 'Reading time' }
]
</script>

<template>
  <main class="kb-page">
    <nav v-if="kind !== 'root'" class="kb-breadcrumbs" aria-label="Breadcrumb">
      <template v-for="(crumb, index) in breadcrumbs" :key="crumb.label + index">
        <span v-if="index > 0" class="kb-breadcrumbs__sep">/</span>
        <a v-if="crumb.href && index < breadcrumbs.length - 1" :href="crumb.href">{{ crumb.label }}</a>
        <span v-else class="kb-breadcrumbs__current">{{ crumb.label }}</span>
      </template>
    </nav>

    <header class="kb-page__hero">
      <p class="kb-page__eyebrow">Knowledge base</p>
      <h1 class="kb-page__title">{{ title }}</h1>
      <p v-if="description" class="kb-page__description">{{ description }}</p>

      <ul v-if="kind === 'root'" class="kb-stats">
        <li v-for="stat in stats" :key="stat.label">
          <strong>{{ stat.value }}</strong>
          <span>{{ stat.label }}</span>
        </li>
      </ul>
    </header>

    <section v-if="kind === 'root'" class="kb-section">
      <div class="kb-section__head">
        <h2>Recently updated</h2>
        <span class="kb-section__hint">Straight from the note vault</span>
      </div>
      <div class="kb-grid kb-grid--feature">
        <KnowledgeCard v-for="entry in recentlyUpdated" :key="entry.route" :entry="entry" :read-count="readCountFor(entry)" heading-level="h3" />
      </div>
    </section>

    <section v-if="folderTiles.length" class="kb-section">
      <div class="kb-section__head">
        <h2>{{ kind === 'root' ? 'Folders' : 'Subfolders' }}</h2>
        <span class="kb-section__hint">{{ folderTiles.length }} folder{{ folderTiles.length === 1 ? '' : 's' }}</span>
      </div>
      <div class="kb-folder-grid">
        <a v-for="folder in folderTiles" :key="folder.name" class="kb-folder" :href="folder.href">
          <span class="kb-folder__name">{{ folder.name }}</span>
          <span class="kb-folder__count">{{ folder.count }} note{{ folder.count === 1 ? '' : 's' }}</span>
          <span class="kb-folder__samples">
            <span v-for="sample in folder.samples" :key="sample">{{ sample }}</span>
          </span>
        </a>
      </div>
    </section>

    <section v-if="kind === 'root' || kind === 'tags-root'" class="kb-section">
      <div class="kb-section__head">
        <h2>Tags</h2>
        <a class="kb-section__link" :href="withBase('/knowledge-base/_tags/')">All tags &rsaquo;</a>
      </div>
      <div class="kb-tag-cloud">
        <a
          v-for="item in tagsForCloud"
          :key="item.tag"
          class="kb-tag-chip"
          :href="withBase('/knowledge-base/_tags/' + item.tag.split(/[\\/]/).filter(Boolean).map(encodeURIComponent).join('/') + '/')"
        >
          <span>#{{ item.tag }}</span>
          <small>{{ item.count }}</small>
        </a>
      </div>
    </section>

    <section class="kb-section">
      <div class="kb-section__head">
        <h2>{{ notesHeading }}</h2>
        <div class="kb-tools">
          <label class="kb-search">
            <input v-model="query" type="search" placeholder="Filter notes, tags, keywords" />
          </label>
          <div class="kb-sort">
            <button
              v-for="option in sortOptions"
              :key="option.id"
              type="button"
              :class="{ active: sortBy === option.id }"
              @click="sortBy = option.id"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
      </div>

      <p v-if="!notes.length" class="kb-empty">No note matches this filter yet.</p>

      <div v-else class="kb-grid">
        <KnowledgeCard v-for="entry in notes" :key="entry.route" :entry="entry" :read-count="readCountFor(entry)" heading-level="h3" />
      </div>
    </section>
  </main>
</template>
