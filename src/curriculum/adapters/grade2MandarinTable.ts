function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function nativeText(value: unknown): string[] {
  if (!isRecord(value)) return []
  if (Array.isArray(value.textElements)) {
    // A formatting run is not a word or line boundary. Only the teacher's
    // actual newlines delimit vocabulary (e.g. 湿 + 地 must remain 湿地).
    return [
      value.textElements
        .map((element) =>
          isRecord(element) && isRecord(element.textRun) && typeof element.textRun.content === 'string'
            ? element.textRun.content
            : '',
        )
        .join(''),
    ]
  }
  return ['shape', 'text', 'table', 'tableRows', 'tableCells', 'elementGroup', 'children'].flatMap((key) => {
    const child = value[key]
    return Array.isArray(child) ? child.flatMap(nativeText) : nativeText(child)
  })
}

export function projectGrade2CurriculumText(raw: string) {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  // Slides stores elements in creation order, which need not match the visual
  // columns. Locate the Mandarin heading before removing other subjects.
  const mandarin = lines.findIndex((line) => /^Mandarin\s*(?:[（(].*[）)])?\s*$/i.test(line.trim()))
  if (mandarin >= 0) {
    const end = lines.findIndex(
      (line, index) => index > mandarin && /^(?:ELA|Math|Science|Social Studies?)\s*$/i.test(line.trim()),
    )
    const heading = lines.find((line) => /^Week\b/i.test(line.trim()))
    return (
      [heading, ...lines.slice(mandarin, end < 0 ? undefined : end)]
        .filter((line) => line !== undefined)
        .join('\n')
        // A standalone tier label is unambiguous without a colon. Do not infer
        // vocabulary from a prose mention of a tier or from a review-week note.
        .replace(/^([ \t]*Tier[ \t]+[123])[ \t]*(?:stroke[ \t]+order[ \t]*)?$/gim, '$1:')
        .trim()
    )
  }
  const cutoff = lines.findIndex((line, index) => index > 0 && /^(?:ELA|Math)\s*$/i.test(line.trim()))
  return lines
    .slice(0, cutoff < 0 ? undefined : cutoff)
    .join('\n')
    .trim()
}

/** A separate text box on the slide explains the tiers in English. Its position
 * relative to subject tables is arbitrary. Only the Mandarin vocabulary cells
 * can supply targets. Repeated labels on review sheets belong to the same tier. */
export function grade2MandarinTable(elements: unknown[]) {
  const heading = elements
    .flatMap((e) => (isRecord(e) ? nativeText(e.shape) : []))
    .flatMap((text) => text.split('\n'))
    .find((line) => /^Week\b/i.test(line.trim()))
  if (!heading) return
  const tables = elements.flatMap((e) =>
    isRecord(e) && isRecord(e.table) && Array.isArray(e.table.tableRows)
      ? [
          e.table.tableRows.map((row: unknown) =>
            isRecord(row) && Array.isArray(row.tableCells)
              ? row.tableCells.map((cell: unknown) => nativeText(cell).join('').trim())
              : [],
          ),
        ]
      : [],
  )
  const table = tables.find((rows) => /^Mandarin(?:\s*[（(].*[）)])?$/i.test(rows[0]?.[0] || ''))
  if (!table) return
  const rows = table.filter(([label]) => /^Vocabulary\b/i.test(label))
  if (!rows.length) return projectGrade2CurriculumText([heading, ...table.flat()].join('\n'))
  const tiers: string[][] = [[], [], []]
  for (const row of rows) {
    let tier: string[] | undefined
    for (const line of row
      .slice(1)
      .join('\n')
      .split(/[\r\n\v]+/)) {
      const label = line
        .trim()
        .match(/^(?:tier\s*([123])|writing\s+vocab(?:ulary|ualry)?)(?:\s+stroke\s+order)?\s*(?:[:：]\s*(.*)|$)/i)
      if (label) tier = tiers[Number(label[1] || 1) - 1]
      // A parenthesized list can sit between words without a separator, as in
      // 年，（月，日）开始. Preserve each listed word and the adjacent word.
      const words = (label ? label[2] || '' : line)
        .replace(/[（(]\s*(\p{Script=Han}+(?:\s*[、,，;；]\s*\p{Script=Han}+)+)\s*[）)]/gu, '、$1、')
        .split(/[、,，;；]/)
      for (const value of words) {
        const word = value
          .trim()
          .replace(/\s+/gu, '')
          .replace(/[（(]动词[）)]$/u, '')
          .replace(/^[（(](.+)[）)]$/u, '$1')
          .replace(/[.。…]{2,}/gu, '…')
        if (tier && /^[\p{Script=Han}…]+$/u.test(word) && /\p{Script=Han}/u.test(word)) tier.push(word)
      }
    }
  }
  return [
    heading.trim(),
    table[0][0],
    ...tiers.flatMap((words, i) => (words.length ? [`Tier ${i + 1}: ${words.join('、')}`] : [])),
  ].join('\n')
}
