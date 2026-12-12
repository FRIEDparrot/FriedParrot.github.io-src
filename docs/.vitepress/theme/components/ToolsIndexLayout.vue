<template>
  <main class="tools-index-layout">
    <Content class="vp-doc tools-index-doc" />
  </main>
</template>

<style scoped>
.tools-index-layout {
  width: min(calc(100vw - 64px), calc(var(--vp-layout-max-width) - 64px));
  margin: 0 auto;
  padding: 48px 0 96px;
}

/* VitePress renders the markdown inside one wrapper div, so the page's own
   headings and paragraphs are grandchildren of the Content root. */
:deep(.tools-index-doc > div > :is(h1, h2, h3, h4, h5, h6, p)) {
  max-width: 760px;
}

:deep(.tools-index-doc > div > :is(h1, h2, h3, h4, h5, h6):first-child) {
  margin-top: 0;
  padding-top: 0;
  border-top: 0;
}

@media (max-width: 767px) {
  .tools-index-layout {
    width: calc(100vw - 40px);
    padding-top: 32px;
    padding-bottom: 64px;
  }
}
</style>
