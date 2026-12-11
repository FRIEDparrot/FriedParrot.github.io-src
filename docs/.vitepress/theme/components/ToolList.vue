<template>
  <div class="tool-list">
    <a
      v-for="tool in tools"
      :key="`${tool.name}:${tool.link}`"
      class="tool-card"
      :href="withBase(tool.link)"
      :target="tool.external ? '_blank' : undefined"
      :rel="tool.external ? 'noopener noreferrer' : undefined"
    >
      <div class="tool-card-head">
        <h2 class="tool-card-name">
          {{ tool.name }}
          <span v-if="tool.external" class="visually-hidden">(opens in a new tab)</span>
        </h2>
        <span class="tool-card-arrow" aria-hidden="true">{{ tool.external ? '↗' : '→' }}</span>
      </div>

      <p v-if="tool.description" class="tool-card-desc">{{ tool.description }}</p>

      <div v-if="tool.tags.length" class="tool-card-tags">
        <span v-for="tag in tool.tags" :key="tag" class="tool-tag">{{ tag }}</span>
      </div>
    </a>

    <p v-if="!tools.length" class="tool-empty">No tools have been published yet.</p>
  </div>
</template>

<script setup>
import { data as toolData } from '../data/tools.data.js'
import { withBase } from 'vitepress'

const tools = toolData.tools
</script>

<style scoped>
.tool-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  margin-top: 28px;
}

.tool-card {
  display: flex;
  min-height: 168px;
  flex-direction: column;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  padding: 18px;
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
  text-decoration: none;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease,
    transform 0.2s ease;
}

.tool-card:hover {
  border-color: var(--vp-c-brand-1);
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(37, 99, 235, 0.1);
  text-decoration: none;
}

.tool-card:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.tool-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.tool-card-name {
  margin: 0;
  border-top: 0;
  padding-top: 0;
  color: var(--vp-c-brand-1);
  font-size: 16px;
  font-weight: 800;
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.tool-card-arrow {
  flex: 0 0 auto;
  color: var(--vp-c-text-3);
  font-size: 15px;
  line-height: 1.3;
  transition:
    color 0.2s ease,
    transform 0.2s ease;
}

.tool-card:hover .tool-card-arrow {
  color: var(--vp-c-brand-1);
  transform: translateX(2px);
}

.tool-card-desc {
  flex: 1;
  margin: 0 0 14px;
  color: var(--vp-c-text-2);
  font-size: 14px;
  line-height: 1.55;
}

.tool-card-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tool-tag {
  border-radius: 5px;
  padding: 2px 8px;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-alt);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.5;
}

.tool-empty {
  grid-column: 1 / -1;
  margin: 0;
  padding: 28px 0;
  color: var(--vp-c-text-2);
}

@media (max-width: 1160px) {
  .tool-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 620px) {
  .tool-list {
    grid-template-columns: 1fr;
  }
}
</style>
