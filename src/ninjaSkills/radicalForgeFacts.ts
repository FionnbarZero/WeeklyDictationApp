// Frozen with the owner-approved Radical Forge prototype, December 10, 2026.
// Keep scoring coordinates independent of the lazy graphical game bundle.
export const RADICAL_FORGE_FACTS = {
  木: {
    pinyin: 'mù',
    meaning: 'tree / wood',
    strokes: [
      [
        [22.8, 36.6],
        [28, 37.8],
        [69.5, 31.6],
        [72.8, 31.6],
        [76.6, 32.6],
      ],
      [
        [45.3, 7.5],
        [50.6, 12.9],
        [49.8, 68.2],
        [48.6, 92.9],
      ],
      [
        [47.4, 38.1],
        [45.9, 39.6],
        [44.7, 44],
        [40.4, 51.1],
        [33.2, 60.3],
        [24.4, 69.4],
        [17.9, 74.6],
        [13, 77.6],
      ],
      [
        [52.8, 38.7],
        [54.9, 43],
        [64.1, 55.6],
        [74.9, 68],
        [78.9, 70],
        [95.1, 74.1],
      ],
    ],
  },
  车: {
    pinyin: 'chē',
    meaning: 'car / vehicle',
    strokes: [
      [
        [27.6, 26.2],
        [34.6, 27.5],
        [47.1, 26.2],
        [68.1, 22.4],
        [74.1, 22.8],
      ],
      [
        [47.4, 6.9],
        [49.4, 9.8],
        [50.1, 12.3],
        [41.4, 32.1],
        [32.5, 48.5],
        [31.8, 51.2],
        [36.4, 51.8],
        [67.2, 47.4],
        [70.7, 47.3],
        [74.5, 48.3],
      ],
      [
        [11.3, 69],
        [18.1, 71],
        [37.2, 68.1],
        [79.6, 64.2],
        [87.2, 65.7],
        [90.1, 66.8],
        [91.1, 67.9],
      ],
      [
        [48.3, 38.2],
        [51.4, 42],
        [51.6, 63.2],
        [50.8, 86.8],
        [52.3, 95],
      ],
    ],
  },
} as const

export function supportedForgeWord(word: string) {
  const characters = Array.from(word)
  return (
    characters.length > 0 && characters.length <= 3 && characters.every((character) => character in RADICAL_FORGE_FACTS)
  )
}
