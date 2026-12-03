/** The ellipsis in a teacher's sentence pattern marks a blank, not a pen stroke. */
export function writtenCharacters(text: string) {
  return [...text.replace(/…/gu, '')]
}
