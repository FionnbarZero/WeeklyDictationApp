import type { ForgeTarget } from '../runtime/contracts'

export const WEEK_17_SOURCE = {
  url: 'https://docs.google.com/spreadsheets/d/1lBWZeDhb_IIhBJ8SIzZts637JBS6HETh6uFblNNTOxA/edit?gid=968150633#gid=968150633',
  tab: 'Week 17 12/07',
  range: 'B5',
  weekOf: '2026-12-07',
  writingCharacters: ['木', '车'],
} as const

// Ordered stroke outlines and medians from Hanzi Writer Data 2.0.1.
// Each four-stroke target has four pieces; other targets may group strokes.
export const KINDER_WEEK_17 = [
  {
    id: 'kinder-week-17-wood',
    targetText: '木',
    word: '木',
    pinyin: 'mù',
    meaning: 'tree / wood',
    reward: 'bridge',
    audioSrc: new URL('../assets/mu.wav', import.meta.url).href,
    outlines: [
      'M 524 533 Q 537 536 755 560 Q 768 557 779 573 Q 780 586 754 600 Q 709 627 634 603 Q 526 582 524 580 L 479 572 Q 404 563 234 546 Q 200 542 226 521 Q 265 491 291 494 Q 309 503 446 521 L 524 533 Z',
      'M 524 580 Q 524 682 544 758 Q 559 783 532 802 Q 516 814 485 833 Q 460 851 439 834 Q 433 828 440 813 Q 474 762 476 711 Q 477 647 479 572 L 477 458 Q 474 208 466 155 Q 442 46 456 5 Q 460 -7 466 -21 Q 473 -40 481 -43 Q 488 -50 495 -41 Q 504 -37 514 -15 Q 524 10 523 44 Q 522 90 523 480 L 524 580 Z',
      'M 446 521 Q 368 337 127 132 Q 114 119 124 117 Q 134 113 146 119 Q 276 176 403 344 Q 472 450 477 458 C 528 538 464 563 446 521 Z',
      'M 523 480 Q 607 338 716 186 Q 737 159 774 157 Q 901 147 942 150 Q 954 151 957 157 Q 957 164 941 173 Q 773 251 721 302 Q 628 398 523 532 Q 523 533 524 533 L 524 533 C 506 558 508 506 523 480 Z',
    ],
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
    pieces: [
      {
        id: 'wood-piece-1',
        strokeIndices: [0],
        color: '#b77548',
      },
      {
        id: 'wood-piece-2',
        strokeIndices: [1],
        color: '#547f75',
      },
      {
        id: 'wood-piece-3',
        strokeIndices: [2],
        color: '#b5924e',
      },
      {
        id: 'wood-piece-4',
        strokeIndices: [3],
        color: '#7b809b',
      },
    ],
    source: {
      provider: 'Hanzi Writer Data',
      version: '2.0.1',
      url: 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/%E6%9C%A8.json',
    },
  },
  {
    id: 'kinder-week-17-car',
    targetText: '车',
    word: '车',
    pinyin: 'chē',
    meaning: 'car / vehicle',
    reward: 'car',
    audioSrc: new URL('../assets/che.wav', import.meta.url).href,
    outlines: [
      'M 452 611 Q 558 627 670 641 Q 737 651 748 660 Q 758 667 754 678 Q 747 693 715 703 Q 681 713 647 702 Q 569 680 486 666 Q 482 666 477 664 L 424 657 Q 357 651 286 648 Q 244 645 273 624 Q 318 591 384 603 Q 391 604 401 605 L 452 611 Z',
      'M 491 421 Q 433 414 370 405 Q 354 404 352 407 Q 351 410 358 423 Q 394 490 452 611 L 477 664 Q 510 742 539 762 Q 558 775 548 788 Q 497 842 471 841 Q 461 841 466 818 Q 473 776 424 657 L 401 605 Q 340 461 286 417 Q 264 401 276 352 Q 280 336 298 342 Q 370 366 492 379 L 538 385 Q 580 394 712 400 Q 754 401 756 414 Q 757 429 728 447 Q 704 462 638 447 Q 593 438 539 428 L 491 421 Z',
      'M 491 255 Q 460 255 287 234 Q 220 224 117 224 Q 102 224 100 212 Q 100 199 120 183 Q 138 170 172 156 Q 184 152 203 160 Q 219 166 292 177 Q 380 196 489 205 L 538 209 Q 754 227 853 215 Q 910 215 914 217 Q 914 218 915 218 Q 924 233 911 246 Q 833 316 770 291 Q 709 282 538 260 L 491 255 Z',
      'M 539 428 Q 540 461 544 480 Q 547 492 539 498 Q 515 519 496 528 Q 483 532 474 524 Q 468 520 476 510 Q 485 495 491 421 L 492 379 Q 493 330 492 268 Q 491 262 491 255 L 489 205 Q 480 69 474 51 Q 465 12 500 -39 Q 512 -58 520 -62 Q 532 -63 537 -50 Q 549 -17 545 13 Q 541 116 538 209 L 538 260 Q 538 323 538 385 L 539 428 Z',
    ],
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
    pieces: [
      {
        id: 'car-piece-1',
        strokeIndices: [0],
        color: '#b77548',
      },
      {
        id: 'car-piece-2',
        strokeIndices: [1],
        color: '#547f75',
      },
      {
        id: 'car-piece-3',
        strokeIndices: [2],
        color: '#b5924e',
      },
      {
        id: 'car-piece-4',
        strokeIndices: [3],
        color: '#7b809b',
      },
    ],
    source: {
      provider: 'Hanzi Writer Data',
      version: '2.0.1',
      url: 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1/%E8%BD%A6.json',
    },
  },
] as const satisfies readonly ForgeTarget[]
