/**
 * Tool registry for the /tools/ hub.
 *
 * Every utility is declared here, in the order it should appear on the hub.
 * A tool is one self-contained page, addressed by its folder:
 *
 *   - '/tools/<slug>/' built from docs/tools/<slug>/index.md (VitePress page)
 *   - '/tools/<slug>/' served from docs/public/tools/<slug>/index.html
 *     (plain static page, copied verbatim into the build)
 *   - 'https://...' hosted elsewhere, opened in a new tab
 *
 * Fields: name and link are required, description and tags are optional.
 */

const tools = [
  { name: 'Probe Static', description: 'Temporary static tool used to verify the hub.', link: '/tools/probe-static/', tags: ['probe', 'static'] },
  { name: 'Probe Page', description: 'Temporary VitePress page used to verify the hub.', link: '/tools/probe-page/', tags: ['probe'] },
  { name: 'Probe External', description: 'Temporary external tool used to verify the hub.', link: 'https://example.com/' }
]

function normalizeTool(tool) {
  return {
    name: tool.name,
    description: tool.description || '',
    link: tool.link,
    tags: Array.isArray(tool.tags) ? tool.tags.filter(Boolean) : [],
    external: /^https?:\/\//i.test(tool.link)
  }
}

export default {
  load() {
    const validTools = tools.filter((tool) => tool?.name && tool?.link)

    for (const tool of tools) {
      if (!validTools.includes(tool)) console.warn('[tools] skipped entry without a name and link:', tool)
    }

    return {
      tools: validTools.map(normalizeTool)
    }
  }
}
