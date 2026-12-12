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
  // Built from colorbar_ui.template.html in the color-map-generation project
  // (MultiLattice Diffusion repo); edit the template there, not this copy.
  {
    name: 'Colorbar Maker',
    description: 'Build a publication colour bar: pick a Matplotlib or scientific colormap, size it in millimetres, drag the bar and title, export PNG or SVG.',
    link: '/tools/ColorbarMaker/',
    tags: ['colour', 'matplotlib']
  },
  {
    name: 'Colormap Switcher',
    description: 'Extract a colormap from any image by drawing a line, then remap the image to a new colormap or single colour. Test value-range changes with the same palette.',
    link: '/tools/ColormapSwitcher/',
    tags: ['colour', 'image', 'mapping']
  }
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
