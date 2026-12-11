import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'
import SidebarCategorySearch from './components/SidebarCategorySearch.vue'
import WeatherHome from './components/WeatherHome.vue'
import HomeFeed from './components/HomeFeed.vue'
import ProjectList from './components/ProjectList.vue'
import ProjectIndexLayout from './components/ProjectIndexLayout.vue'
import ToolsIndexLayout from './components/ToolsIndexLayout.vue'
import ToolList from './components/ToolList.vue'
import KnowledgeIndexLayout from './components/KnowledgeIndexLayout.vue'
import KnowledgeCard from './components/KnowledgeCard.vue'
import KnowledgeNoteHeader from './components/KnowledgeNoteHeader.vue'
import NoteRail from './components/NoteRail.vue'
import { knowledgeBase, posts } from '../generated/content-data.mjs'
import { installEquationCitatorPreviews } from '@friedparrot/equation-citator/runtime'
import { recordReading, findContentEntry } from './data/reading-history.js'
import './custom.css'
import './knowledge-base.css'

const contentEntries = [...knowledgeBase, ...posts]

function redirectSlashNotFoundToIndex(router) {
  if (typeof window === 'undefined' || !router) return

  const previousRouteChanged = router.onAfterRouteChanged
  router.onAfterRouteChanged = (to) => {
    previousRouteChanged?.(to)

    const { pathname, search, hash } = window.location
    if (router.route.data?.isNotFound && pathname !== '/') {
      const newRoutePath = pathname + 'index.html'
      if(pathname.endsWith('/')) window.location.replace(newRoutePath + search + hash)
    }
  }
}

/**
 * Wraps the router callback so every visit to a note or post is stored in the
 * local reading history. Only routes that exist in the content data are
 * recorded, so listing pages do not pollute the statistics. The hook chains
 * the previous handler instead of replacing it, because VitePress only exposes
 * a single callback.
 */
function trackReadingHistory(router) {
  if (typeof window === 'undefined' || !router) return

  const previousRouteChanged = router.onAfterRouteChanged
  router.onAfterRouteChanged = (to) => {
    previousRouteChanged?.(to)

    const entry = findContentEntry(contentEntries, to)
    if (!entry) return

    recordReading(to, {
      title: entry.title,
      section: entry.section,
      minutes: entry.readingMinutes,
      words: entry.words
    })
  }
}

export default {
  extends: DefaultTheme,
  enhanceApp({ app, router }) {
    app.component('WeatherHome', WeatherHome)
    app.component('HomeFeed', HomeFeed)
    app.component('ProjectList', ProjectList)
    app.component('ProjectIndexLayout', ProjectIndexLayout)
    app.component('ToolsIndexLayout', ToolsIndexLayout)
    app.component('ToolList', ToolList)
    app.component('KnowledgeIndexLayout', KnowledgeIndexLayout)
    app.component('KnowledgeCard', KnowledgeCard)
    app.component('KnowledgeNoteHeader', KnowledgeNoteHeader)
    installEquationCitatorPreviews({ router })
    redirectSlashNotFoundToIndex(router)
    trackReadingHistory(router)
  },
  Layout() {
    return h(DefaultTheme.Layout, null, {
      'sidebar-nav-before': () => h(SidebarCategorySearch),
      'aside-outline-after': () => h(NoteRail)
    })
  }
}
