<script setup>
import { computed, onMounted, ref } from 'vue'
import { useData, withBase } from 'vitepress'
import { knowledgeBase } from '../../generated/content-data.mjs'
import { readHistory, normalizeContentPath } from '../data/reading-history.js'

/**
 * Extra content for the right rail of a knowledge base note. The outline is
 * rendered by VitePress above this panel; here we add related notes and the
 * device-local reading activity so the rail earns the width it occupies.
 */

const { page } = useData()

const entry = computed(() => {
  const relative = (page.value.relativePath || '').replace(/\.md$/i, '')
  return knowledgeBase.find((item) => item.route.replace(/^\//, '') === relative) || null
})

const relatedNotes = computed(() => {
  const current = entry.value
  if (!current) return []

  const folder = current.categorySegments[0] || ''
  const tags = new Set(current.tags || [])

  return knowledgeBase
    .filter((item) => item.route !== current.route)
    .map((item) => {
      const sharedTags = (item.tags || []).filter((tag) => tags.has(tag)).length
      const sameFolder = folder && item.categorySegments[0] === folder ? 1 : 0
      return { item, score: sharedTags * 2 + sameFolder }
    })
    .filter((candidate) => candidate.score > 0)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    .slice(0, 4)
    .map((candidate) => candidate.item)
})

const visits = ref(0)

onMounted(() => {
  const current = entry.value
  if (!current) return
  const record = readHistory()[normalizeContentPath(current.route)]
  visits.value = (record && record.visits) || 0
})
</script>

<template>
  <div v-if="entry" class="kb-note-rail">
    <section v-if="relatedNotes.length" class="kb-note-rail__block">
      <h3>Related notes</h3>
      <ul>
        <li v-for="note in relatedNotes" :key="note.route">
          <a :href="withBase(note.route + '.html')">{{ note.title }}</a>
          <span>{{ note.readingMinutes }} min</span>
        </li>
      </ul>
    </section>

    <section class="kb-note-rail__block kb-note-rail__activity">
      <h3>Your activity</h3>
      <p v-if="visits">{{ visits }} visit{{ visits === 1 ? '' : 's' }} on this device</p>
      <p v-else>Not opened yet on this device.</p>
    </section>
  </div>
</template>
