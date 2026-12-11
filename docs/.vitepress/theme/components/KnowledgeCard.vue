<script setup>
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { introductionHtml } from '../data/inline-markdown.js'

const props = defineProps({
  entry: { type: Object, required: true },
  readCount: { type: Number, default: 0 },
  headingLevel: { type: String, default: 'h3' }
})

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC'
})

// The published site only ships assets that Vite imported, so banners that
// live inside docs/knowledge-base are resolved through a glob map instead of
// being linked by their source path (which stays valid only on the dev
// server). Banners under docs/public are copied verbatim and need no mapping.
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
    const bundled = bundledBanners['../../../knowledge-base/' + relative]
    return withBase(bundled || value)
  }

  return withBase(value)
}

const categoryLabel = computed(() => (props.entry.categorySegments || []).join(' / ') || 'Unclassified')
const introHtml = computed(() => introductionHtml(props.entry.introduction || ''))
const bannerUrl = computed(() => resolveBannerUrl(props.entry.banner))
// Built routes are static files, so the href keeps the .html suffix: shared
// links then resolve on GitHub Pages as well as through the SPA router.
const routeUrl = computed(() => withBase(props.entry.route.replace(/\/$/, '') + '.html'))
const tagLinks = computed(() => (props.entry.tags || []).slice(0, 3).map((tag) => ({
  tag,
  href: withBase('/knowledge-base/_tags/' + tag.split(/[\\/]/).filter(Boolean).map(encodeURIComponent).join('/') + '/')
})))

// Fallback art for notes without a banner: the folder emoji plus the note
// number, so a bannerless card still reads as a designed tile.
const glyph = computed(() => {
  const folder = (props.entry.categorySegments || [])[0] || ''
  const emoji = [...folder].find((char) => char.codePointAt(0) > 0x2190)
  return emoji || '#'
})

const updatedLabel = computed(() => {
  if (!props.entry.updatedAt) return 'unpublished'
  const time = Date.parse(props.entry.updatedAt)
  return Number.isNaN(time) ? 'unpublished' : dateFormatter.format(time)
})
</script>

<template>
  <a class="kb-card" :class="{ 'kb-card--read': readCount > 0 }" :href="routeUrl">
    <div class="kb-card__media" :class="{ 'kb-card__media--art': !bannerUrl }">
      <img v-if="bannerUrl" :src="bannerUrl" alt="" loading="lazy" decoding="async" />
      <span v-else class="kb-card__glyph" aria-hidden="true">{{ glyph }}</span>
    </div>

    <div class="kb-card__body">
      <p class="kb-card__eyebrow">{{ categoryLabel }}</p>
      <component :is="headingLevel" class="kb-card__title">{{ entry.title }}</component>
      <p v-if="entry.introduction" class="kb-card__intro" v-html="introHtml"></p>

      <div class="kb-card__meta">
        <span class="kb-chip">{{ entry.readingMinutes }} min read</span>
        <span class="kb-chip kb-chip--ghost">{{ entry.words.toLocaleString('en-US') }} words</span>
        <span v-if="readCount > 0" class="kb-chip kb-chip--read">read {{ readCount }}x</span>
      </div>

      <div class="kb-card__footer">
        <span class="kb-card__updated">{{ updatedLabel }}</span>
        <span v-if="tagLinks.length" class="kb-card__tags">
          <span v-for="item in tagLinks" :key="item.tag" class="kb-card__tag">#{{ item.tag }}</span>
        </span>
      </div>
    </div>
  </a>
</template>
