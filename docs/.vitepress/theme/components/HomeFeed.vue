<script setup>
import { computed, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'
import { data as projectData } from '../data/projects.data.js'
import { latestKnowledgeBase, latestPosts, contentStats } from '../../generated/content-data.mjs'
import { summarizeHistory, clearHistory, normalizeContentPath } from '../data/reading-history.js'
import { loadProjectsMeta, formatCompactNumber, formatRelativeDate } from '../data/repo-meta.js'
import KnowledgeCard from './KnowledgeCard.vue'

const projects = projectData.projects

const latest = computed(() => latestKnowledgeBase.filter((entry) => entry.introduction !== null).slice(0, 3))
const recentList = computed(() => latestKnowledgeBase.slice(0, 6))
const posts = computed(() => latestPosts.slice(0, 3))

const history = ref({ entries: [], totalArticles: 0, totalVisits: 0, totalMinutes: 0, lastRead: null, mostRead: null })

function refreshHistory() {
  history.value = summarizeHistory()
}

onMounted(refreshHistory)

function resetHistory() {
  clearHistory()
  refreshHistory()
}

const progress = computed(() => {
  if (!contentStats.notes) return 0
  return Math.min(100, Math.round((history.value.totalArticles / contentStats.notes) * 100))
})

const libraryStats = computed(() => [
  { label: 'Notes', value: contentStats.notes },
  { label: 'Words', value: contentStats.words.toLocaleString('en-US') },
  { label: 'Reading time', value: contentStats.readingMinutes + ' min' },
  { label: 'Tags', value: contentStats.tags }
])

const projectMeta = ref({})

onMounted(() => {
  loadProjectsMeta(projects, (project, meta) => {
    projectMeta.value = { ...projectMeta.value, [project.name]: meta }
  }).catch(() => {})
})

const enrichedProjects = computed(() =>
  projects.map((project) => ({ ...project, ...(projectMeta.value[project.name] || {}) }))
)

const trendingProjects = computed(() =>
  [...enrichedProjects.value]
    .sort((a, b) => (b.stars ?? -1) - (a.stars ?? -1) || a.name.localeCompare(b.name))
    .slice(0, 4)
)

const activeProjects = computed(() =>
  [...enrichedProjects.value]
    .filter((project) => project.pushedAt)
    .sort((a, b) => Date.parse(b.pushedAt) - Date.parse(a.pushedAt))
    .slice(0, 5)
)

const totalStars = computed(() =>
  enrichedProjects.value.reduce((sum, project) => sum + (project.stars || 0), 0)
)

function readCountFor(entry) {
  const key = normalizeContentPath(entry.route)
  const record = history.value.entries.find((item) => normalizeContentPath(item.path) === key)
  return record ? record.visits || 0 : 0
}

function formatHistoryDate(value) {
  if (!value) return '--'
  const time = Date.parse(value)
  if (Number.isNaN(time)) return '--'
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(time)
}
</script>

<template>
  <section class="home-feed" aria-label="Latest activity">
    <div class="home-feed__inner">
      <header class="home-feed__intro">
        <p class="home-feed__eyebrow">Latest activity</p>
        <h2>Freshly updated notes, posts and projects</h2>
        <p class="home-feed__lede">
          The knowledge base is written in Obsidian and published here; every card shows its estimated reading time and
          last update.
        </p>
      </header>

      <div class="home-feed__section">
        <div class="home-feed__head">
          <h3>Latest from the knowledge base</h3>
          <a class="home-feed__link" :href="withBase('/knowledge-base/')">Browse all {{ contentStats.notes }} notes &rsaquo;</a>
        </div>
        <div class="kb-grid kb-grid--feature">
          <KnowledgeCard v-for="entry in latest" :key="entry.route" :entry="entry" :read-count="readCountFor(entry)" heading-level="h4" />
        </div>
      </div>

      <div class="home-feed__columns">
        <div class="home-feed__column">
          <div class="home-feed__head">
            <h3>Recently updated</h3>
            <span class="home-feed__hint">newest first</span>
          </div>
          <ol class="home-feed__timeline">
            <li v-for="entry in recentList" :key="entry.route">
              <a :href="withBase(entry.route + '.html')">
                <span class="home-feed__timeline-title">{{ entry.title }}</span>
                <span class="home-feed__timeline-meta">
                  {{ entry.readingMinutes }} min &middot; {{ entry.categorySegments[0] || 'Unclassified' }}
                </span>
              </a>
            </li>
          </ol>
        </div>

        <div class="home-feed__column">
          <div class="home-feed__head">
            <h3>Your reading statistics</h3>
            <button class="home-feed__reset" type="button" @click="resetHistory">Reset</button>
          </div>

          <div class="home-feed__reading">
            <div class="home-feed__progress">
              <span class="home-feed__progress-value">{{ history.totalArticles }}<small>/{{ contentStats.notes }}</small></span>
              <span class="home-feed__progress-label">notes opened on this device ({{ progress }}%)</span>
              <span class="home-feed__progress-bar"><span :style="{ width: progress + '%' }"></span></span>
            </div>

            <ul class="home-feed__reading-stats">
              <li><strong>{{ history.totalVisits }}</strong><span>article visits</span></li>
              <li><strong>{{ history.totalMinutes }}</strong><span>minutes of reading</span></li>
              <li><strong>{{ history.mostRead ? history.mostRead.visits : 0 }}</strong><span>visits on top note</span></li>
            </ul>

            <p v-if="history.lastRead" class="home-feed__last-read">
              Last read:
              <a :href="withBase(history.lastRead.path)">{{ history.lastRead.title }}</a>
              <span>({{ formatHistoryDate(history.lastRead.lastReadAt) }})</span>
            </p>
            <p v-else class="home-feed__last-read">Open any note and it will be tracked here.</p>
          </div>

          <ul class="home-feed__library">
            <li v-for="stat in libraryStats" :key="stat.label">
              <strong>{{ stat.value }}</strong>
              <span>{{ stat.label }}</span>
            </li>
          </ul>
        </div>
      </div>

      <div v-if="posts.length" class="home-feed__section">
        <div class="home-feed__head">
          <h3>Latest posts</h3>
          <a class="home-feed__link" :href="withBase('/posts/')">All posts &rsaquo;</a>
        </div>
        <div class="kb-grid">
          <KnowledgeCard v-for="entry in posts" :key="entry.route" :entry="entry" :read-count="readCountFor(entry)" heading-level="h4" />
        </div>
      </div>

      <div class="home-feed__section">
        <div class="home-feed__head">
          <h3>Projects</h3>
          <a class="home-feed__link" :href="withBase('/projects')">
            All projects &middot; {{ formatCompactNumber(totalStars) }} stars &rsaquo;
          </a>
        </div>

        <div class="home-feed__projects">
          <a
            v-for="project in trendingProjects"
            :key="project.name"
            class="home-project"
            :href="project.htmlUrl || 'https://github.com/FRIEDparrot/' + project.name"
            target="_blank"
            rel="noreferrer"
          >
            <span class="home-project__head">
              <span class="home-project__name">{{ project.name }}</span>
              <span class="home-project__stars">
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M8 .25l2.36 4.78 5.27.77-3.82 3.72.9 5.25L8 12.29l-4.71 2.48.9-5.25L.37 5.8l5.27-.77z"/></svg>
                {{ project.stars === null || project.stars === undefined ? '--' : formatCompactNumber(project.stars) }}
              </span>
            </span>
            <span class="home-project__desc">{{ project.description || 'Repository on GitHub' }}</span>
            <span class="home-project__meta">
              <span v-if="project.language">{{ project.language }}</span>
              <span>pushed {{ formatRelativeDate(project.pushedAt) }}</span>
            </span>
          </a>
        </div>

        <div class="home-feed__active">
          <span class="home-feed__active-label">Recently pushed</span>
          <ul>
            <li v-for="project in activeProjects" :key="project.name">
              <a :href="project.htmlUrl || 'https://github.com/FRIEDparrot/' + project.name" target="_blank" rel="noreferrer">
                {{ project.name }}
              </a>
              <span>{{ formatRelativeDate(project.pushedAt) }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>
