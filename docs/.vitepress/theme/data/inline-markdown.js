/**
 * Introduction rendering for knowledge base notes.
 *
 * The vault frontmatter keeps the introduction as plain text - no markdown
 * markers are stored in the note - so the emphasis readers see is applied here,
 * at render time: the opening claim is bold, the closing usage note is italic,
 * and everything in between stays plain. Explicit markers are still honoured
 * when an author writes them.
 */

const INLINE_PATTERN = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|`[^`]+`)/g
const SENTENCE_START = /^\s+[A-Z("']/
const LEAD_SOFT_LIMIT = 130

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char])
}

export function parseInlineMarkdown(text = '') {
  const source = String(text || '')
  if (!source) return []

  const segments = []

  for (const chunk of source.split(INLINE_PATTERN)) {
    if (!chunk) continue

    if (chunk.startsWith('**') && chunk.endsWith('**') && chunk.length > 4) {
      segments.push({ text: chunk.slice(2, -2), strong: true, em: false, code: false })
    } else if (chunk.startsWith('__') && chunk.endsWith('__') && chunk.length > 4) {
      segments.push({ text: chunk.slice(2, -2), strong: true, em: false, code: false })
    } else if (chunk.startsWith('*') && chunk.endsWith('*') && chunk.length > 2) {
      segments.push({ text: chunk.slice(1, -1), strong: false, em: true, code: false })
    } else if (chunk.startsWith('_') && chunk.endsWith('_') && chunk.length > 2) {
      segments.push({ text: chunk.slice(1, -1), strong: false, em: true, code: false })
    } else if (chunk.startsWith('`') && chunk.endsWith('`') && chunk.length > 2) {
      segments.push({ text: chunk.slice(1, -1), strong: false, em: false, code: true })
    } else {
      segments.push({ text: chunk, strong: false, em: false, code: false })
    }
  }

  return segments
}

/**
 * Splits a paragraph into sentences without relying on lookbehind: a boundary
 * is sentence-ending punctuation followed by whitespace and a capital letter,
 * an opening quote or a bracket, or simply the end of the text.
 */
export function splitSentences(text = '') {
  const source = String(text || '')
  const sentences = []
  let current = ''

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    current += char

    if (!'.!?'.includes(char)) continue

    const rest = source.slice(index + 1)
    const boundary = SENTENCE_START.exec(rest)

    if (boundary) {
      sentences.push(current.trim())
      current = ''
      index += boundary[0].length - 1
    } else if (!rest.trim()) {
      sentences.push(current.trim())
      current = ''
    }
  }

  if (current.trim()) sentences.push(current.trim())
  return sentences
}

/**
 * Shortens an over-long opening sentence to its leading clause, so a one
 * sentence introduction does not become a wall of bold text.
 */
function leadClause(sentence, forceClause) {
  const shouldShorten = forceClause || sentence.length > LEAD_SOFT_LIMIT
  if (!shouldShorten) return sentence

  const commaIndex = sentence.indexOf(',')
  if (commaIndex < 24 || commaIndex > sentence.length - 12) return sentence

  return sentence.slice(0, commaIndex + 1)
}

/**
 * Builds the display segments of an introduction: plain text in, emphasised
 * segments out. Segments (rather than an HTML string) keep the typewriter
 * animation able to slice the text without breaking the emphasis spans.
 */
export function introductionSegments(text = '') {
  const source = String(text || '').trim()
  if (!source) return []

  const sentences = splitSentences(source)
  const closingIndex = sentences.length > 1 ? sentences.length - 1 : -1
  const chunks = []

  sentences.forEach((sentence, index) => {
    // Sentences are trimmed while splitting, so the separating space has to be
    // restored explicitly or the rendered text would read "line.Use them".
    if (index > 0) chunks.push({ text: ' ', strong: false })

    if (index === 0) {
      const lead = leadClause(sentence, sentences.length === 1)
      chunks.push({ text: lead, strong: true })
      const rest = sentence.slice(lead.length)
      if (rest) chunks.push({ text: rest, strong: false })
      return
    }

    chunks.push({ text: sentence, strong: false, em: index === closingIndex })
  })

  return chunks.flatMap((chunk) =>
    parseInlineMarkdown(chunk.text)
      .filter((segment) => segment.text)
      .map((segment) => ({
        ...segment,
        strong: segment.code ? false : segment.strong || Boolean(chunk.strong),
        em: segment.code ? false : segment.em || Boolean(chunk.em)
      }))
  )
}

export function renderSegments(segments = []) {
  return segments
    .map((segment) => {
      const escaped = escapeHtml(segment.text)
      if (segment.code) return '<code>' + escaped + '</code>'
      if (segment.strong && segment.em) return '<strong><em>' + escaped + '</em></strong>'
      if (segment.strong) return '<strong>' + escaped + '</strong>'
      if (segment.em) return '<em>' + escaped + '</em>'
      return escaped
    })
    .join('')
}

export function introductionHtml(text = '') {
  return renderSegments(introductionSegments(text))
}

export function renderInlineMarkdown(text = '') {
  return renderSegments(parseInlineMarkdown(text))
}
