<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useData, withBase } from 'vitepress'
import { knowledgeBase } from '../../generated/content-data.mjs'
import { introductionSegments } from '../data/inline-markdown.js'
import { loadPageViews } from '../data/page-views.js'

/**
 * Article header for knowledge base notes: banner, introduction and the note
 * facts in a single block. The introduction is typed out on first paint; the
 * server-rendered markup already contains the full text, so the animation only
 * replaces it after hydration and never hides content from readers without JS.
 */

const { page } = useData()

const bundledBanners = import.meta.glob('../../../knowledge-base/**/*.{png,jpg,jpeg,webp,gif,svg}', {
  eager: true,
  query: '?url',
  import: 'default'
})

function resolveBannerUrl(value) {
  if (!value) return ''
  if (/^https?:/i.test(value) || value.startsWith('data:')) return value

  if (value.startsWith('/knowledge-base/')) {
    const relative = decodeURIComponent(value.slice('/knowledge-base/'.length))
    return withBase(bundledBanners['../../../knowledge-base/' + relative] || value)
  }

  return withBase(value)
}

const entry = computed(() => {
  const relative = (page.value.relativePath || '').replace(/\.md$/i, '')
  return knowledgeBase.find((item) => item.route.replace(/^\//, '') === relative) || null
})

const bannerUrl = computed(() => resolveBannerUrl(entry.value && entry.value.banner))
// Emphasis (bold lead, italic closing note) is a rendering effect: the note
// frontmatter stays plain text.
const segments = computed(() => introductionSegments((entry.value && entry.value.introduction) || ''))
const totalCharacters = computed(() => segments.value.reduce((sum, segment) => sum + segment.text.length, 0))

const revealed = ref(totalCharacters.value)
const typing = ref(false)

let timer = null

// Reveal the introduction segment by segment: emphasis spans stay intact
// because each segment is sliced on its own text.
const visibleSegments = computed(() => {
  let budget = revealed.value
  const output = []

  for (const segment of segments.value) {
    if (budget <= 0) break
    const text = budget >= segment.text.length ? segment.text : segment.text.slice(0, budget)
    budget -= text.length
    output.push({ ...segment, text })
  }

  return output
})

const viewTotal = ref(null)
const viewTotalIsRemote = ref(false)

const facts = computed(() => {
  const item = entry.value
  if (!item) return []

  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  })
  const time = item.updatedAt ? Date.parse(item.updatedAt) : Number.NaN
  const items = [
    { label: 'Reading time', value: item.readingMinutes + ' min' },
    { label: 'Length', value: item.words.toLocaleString('en-US') + ' words' }
  ]

  if (!Number.isNaN(time)) items.push({ label: 'Updated', value: dateFormatter.format(time) })

  items.push({
    label: 'Total views',
    value: viewTotal.value === null ? '--' : viewTotal.value.toLocaleString('en-US'),
    title: viewTotalIsRemote.value
      ? 'Total page views counted across all readers'
      : 'Views on this device; the public counter was unreachable'
  })

  return items
})

const tagLinks = computed(() => ((entry.value && entry.value.tags) || []).map((tag) => ({
  tag,
  href: withBase('/knowledge-base/_tags/' + tag.split(/[\\/]/).filter(Boolean).map(encodeURIComponent).join('/') + '/')
})))

/**
 * Reads the public counter for the open note. The first load in a session
 * increments it, later loads only read the total.
 */
async function refreshViews() {
  const path = entry.value && entry.value.route
  if (!path) return

  const result = await loadPageViews(path)
  viewTotal.value = result.total
  viewTotalIsRemote.value = result.remote
}

watch(() => entry.value && entry.value.route, () => {
  viewTotal.value = null
  refreshViews()
})

/** Ends the animation at once, used when the reader clicks the block. */
function finishTyping() {
  if (timer) {
    window.clearInterval(timer)
    timer = null
  }

  revealed.value = totalCharacters.value
  typing.value = false
}

onMounted(() => {
  refreshViews()

  const total = totalCharacters.value
  if (!total) return
  if (typeof window === 'undefined') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  revealed.value = 0
  typing.value = true

  // Roughly 30 characters per second, close to reading speed so the sentence
  // can be followed as it appears. Very long introductions reveal a few
  // characters per tick to keep the whole animation under about ten seconds.
  const step = Math.max(1, Math.ceil(total / 320))

  timer = window.setInterval(() => {
    revealed.value = Math.min(total, revealed.value + step)
    if (revealed.value >= total) finishTyping()
  }, 32)
})

onUnmounted(() => {
  if (timer) window.clearInterval(timer)
})
</script>

<template>
  <section v-if="entry" class="kb-note-hero" @click="typing && finishTyping()">
    <figure v-if="bannerUrl" class="kb-note-hero__media">
      <img :src="bannerUrl" alt="" loading="eager" decoding="async" />
    </figure>

    <div class="kb-note-hero__body">
      <p v-if="segments.length" class="kb-note-intro" :class="{ 'kb-note-intro--typing': typing }">
        <template v-for="(segment, index) in visibleSegments" :key="index">
          <strong v-if="segment.strong && segment.em"><em>{{ segment.text }}</em></strong>
          <strong v-else-if="segment.strong">{{ segment.text }}</strong>
          <em v-else-if="segment.em">{{ segment.text }}</em>
          <code v-else-if="segment.code">{{ segment.text }}</code>
          <template v-else>{{ segment.text }}</template>
        </template>
        <span v-if="typing" class="kb-note-caret" aria-hidden="true"></span>
      </p>

      <dl class="kb-note-facts">
        <div v-for="fact in facts" :key="fact.label" class="kb-note-fact">
          <dt>{{ fact.label }}</dt>
          <dd :title="fact.title || undefined">{{ fact.value }}</dd>
        </div>
      </dl>

      <div v-if="tagLinks.length" class="kb-note-hero__tags">
        <a v-for="item in tagLinks" :key="item.tag" class="kb-chip kb-chip--tag" :href="item.href">#{{ item.tag }}</a>
      </div>
    </div>
  </section>
</template>
