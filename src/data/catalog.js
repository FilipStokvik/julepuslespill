export const PUZZLES = [
  {
    id: 'nieces-god-jul',
    title: 'God Jul — Our Nieces',
    subtitle: 'Christmas Family Photo',
    badge: 'Family Photo',
    image: './assets/puzzles/nieces-god-jul.jpg',
    recommendedSetting: 'winter-cabin',
    celebrationTheme: 'christmas',
    accent: '#c84b31',
  },
  {
    id: 'nordic-cabin',
    title: 'Nordic Aurora Cabin',
    subtitle: 'Winter Fjord & Northern Lights',
    badge: 'Winter Magic',
    image: './assets/puzzles/nordic-cabin.jpg',
    recommendedSetting: 'winter-cabin',
    celebrationTheme: 'aurora',
    accent: '#3b8c7d',
  },
  {
    id: 'cozy-kittens',
    title: 'Cozy Kittens',
    subtitle: 'Sunlit Basket & Yarn',
    badge: 'Kids Favorite',
    image: './assets/puzzles/cozy-kittens.jpg',
    recommendedSetting: 'floor',
    celebrationTheme: 'warm',
    accent: '#d07a45',
  },
  {
    id: 'enchanted-treehouse',
    title: 'Enchanted Treehouse',
    subtitle: 'Storybook Autumn Oak',
    badge: 'Storybook',
    image: './assets/puzzles/enchanted-treehouse.jpg',
    recommendedSetting: 'living-room',
    celebrationTheme: 'warm',
    accent: '#c98838',
  },
  {
    id: 'cinque-terre',
    title: 'Cinque Terre',
    subtitle: 'Golden Hour on the Coast',
    badge: 'Classic Scenic',
    image: './assets/puzzles/cinque-terre.jpg',
    recommendedSetting: 'dining-table',
    celebrationTheme: 'warm',
    accent: '#2e7d8b',
  },
  {
    id: 'sunrise-balloons',
    title: 'Sunrise Balloons',
    subtitle: 'Drifting Over Alpine Valleys',
    badge: 'Calm & Bright',
    image: './assets/puzzles/sunrise-balloons.jpg',
    recommendedSetting: 'mountain',
    celebrationTheme: 'warm',
    accent: '#d66853',
  },
  {
    id: 'coral-reef',
    title: 'Sunlit Coral Reef',
    subtitle: 'Sea Turtle & Reef Friends',
    badge: 'Ocean Fun',
    image: './assets/puzzles/coral-reef.jpg',
    recommendedSetting: 'dining-table',
    celebrationTheme: 'ocean',
    accent: '#248f9e',
  },
];

export const SIZES = [
  {
    id: 'little',
    count: 6,
    label: '6 pieces',
    tagline: 'Little hands · Quick & joyful',
    baseCols: 3,
    baseRows: 2,
  },
  {
    id: 'cozy',
    count: 12,
    label: '12 pieces',
    tagline: 'Great for playing together on iPhone',
    baseCols: 4,
    baseRows: 3,
  },
  {
    id: 'classic',
    count: 24,
    label: '24 pieces',
    tagline: 'Relaxing family session',
    baseCols: 6,
    baseRows: 4,
  },
  {
    id: 'detailed',
    count: 48,
    label: '48 pieces',
    tagline: 'Cozy afternoon challenge',
    baseCols: 8,
    baseRows: 6,
  },
  {
    id: 'master',
    count: 96,
    label: '96 pieces',
    tagline: 'Deep calm focus',
    baseCols: 12,
    baseRows: 8,
  },
];

export const DIFFICULTIES = [
  {
    id: 'relaxed',
    label: 'Relaxed',
    tagline: 'Upright pieces, gentle magnetic snap, soft picture guide on',
    allowRotation: false,
    snapMultiplier: 1.45,
    boardSnapMultiplier: 1.5,
    defaultGuide: true,
    edgeHighlight: true,
  },
  {
    id: 'classic',
    label: 'Classic',
    tagline: 'Upright pieces, crisp natural snap anywhere on the table',
    allowRotation: false,
    snapMultiplier: 1.08,
    boardSnapMultiplier: 1.05,
    defaultGuide: false,
    edgeHighlight: false,
  },
  {
    id: 'challenging',
    label: 'Challenging',
    tagline: 'Rotated pieces — tap any piece to turn 90°',
    allowRotation: true,
    snapMultiplier: 0.95,
    boardSnapMultiplier: 0.9,
    defaultGuide: false,
    edgeHighlight: false,
  },
  {
    id: 'expert',
    label: 'Expert',
    tagline: 'Rotated pieces, precision snap, pure cardboard feel',
    allowRotation: true,
    snapMultiplier: 0.72,
    boardSnapMultiplier: 0.68,
    defaultGuide: false,
    edgeHighlight: false,
  },
];

export const SETTINGS = [
  {
    id: 'winter-cabin',
    label: 'Winter Cabin',
    tagline: 'Timber table by a warm Christmas hearth',
    surface: 'cabin-timber',
    backdrop: './assets/environments/winter-cabin.jpg',
    ambientSound: 'hearth',
    themeColor: '#2a1c15',
    bgGradient: 'radial-gradient(circle at 50% 30%, #4b2d1c 0%, #1d120d 100%)',
    matColor: '#3a4a3e',
    matBorderColor: '#5c412d',
    lightColor: 0xffe2be,
    fillColor: 0x7da0c4,
    fogColor: 0x221510,
  },
  {
    id: 'living-room',
    label: 'Living Room',
    tagline: 'Walnut coffee table in soft afternoon glow',
    surface: 'walnut',
    backdrop: './assets/environments/living-room.jpg',
    ambientSound: 'room',
    themeColor: '#382b20',
    bgGradient: 'radial-gradient(circle at 50% 30%, #5c4533 0%, #241a13 100%)',
    matColor: '#ded6c7',
    matBorderColor: '#6d4c34',
    lightColor: 0xfff0d8,
    fillColor: 0xc2d5e8,
    fogColor: 0x31251c,
  },
  {
    id: 'floor',
    label: 'Living Room Floor',
    tagline: 'Plush Scandinavian wool rug on oak planks',
    surface: 'wool-rug',
    backdrop: './assets/environments/floor-room.jpg',
    ambientSound: 'room',
    themeColor: '#3f362c',
    bgGradient: 'radial-gradient(circle at 50% 30%, #6d5f4f 0%, #2a231c 100%)',
    matColor: '#eae3d4',
    matBorderColor: '#b9aa92',
    lightColor: 0xfff5e3,
    fillColor: 0xd0dfed,
    fogColor: 0x3b3329,
  },
  {
    id: 'dining-table',
    label: 'Sunny Table',
    tagline: 'Pale farmhouse oak in bright morning light',
    surface: 'pale-oak',
    backdrop: './assets/environments/dining-room.jpg',
    ambientSound: 'morning',
    themeColor: '#484035',
    bgGradient: 'radial-gradient(circle at 50% 30%, #867a69 0%, #3a342c 100%)',
    matColor: '#f0ece2',
    matBorderColor: '#b69d7e',
    lightColor: 0xfffaf0,
    fillColor: 0xd4e6f5,
    fogColor: 0x4b463d,
  },
  {
    id: 'mountain',
    label: 'Mountain Overlook',
    tagline: 'Cedar lodge deck facing alpine peaks',
    surface: 'cedar',
    backdrop: './assets/environments/mountain-overlook.jpg',
    ambientSound: 'breeze',
    themeColor: '#2c3944',
    bgGradient: 'radial-gradient(circle at 50% 30%, #597288 0%, #212c36 100%)',
    matColor: '#cfd5d8',
    matBorderColor: '#7a5a3e',
    lightColor: 0xffead2,
    fillColor: 0xa7cbe8,
    fogColor: 0x455a6e,
  },
];

/**
 * Computes balanced grid dimensions (cols, rows) matching an image's natural aspect ratio
 * so individual puzzle pieces remain nicely proportioned squares even for custom uploads.
 */
export function computeGridForAspect(targetCount, aspectRatio) {
  const safeAspect = Math.max(0.5, Math.min(2.4, aspectRatio || 1.5));
  let best = { cols: 4, rows: 3, score: Infinity };

  const minDim = targetCount <= 6 ? 2 : 3;
  const maxDim = Math.ceil(Math.sqrt(targetCount * 2.5)) + 2;

  for (let cols = minDim; cols <= maxDim; cols++) {
    for (let rows = minDim; rows <= maxDim; rows++) {
      const total = cols * rows;
      const countDiff = Math.abs(total - targetCount) / targetCount;
      if (countDiff > 0.25) continue;
      const pieceAspect = (safeAspect / cols) * rows; // closer to 1.0 = square piece
      const shapePenalty = Math.abs(Math.log(pieceAspect));
      const score = shapePenalty * 1.8 + countDiff * 1.1;
      if (score < best.score) {
        best = { cols, rows, score };
      }
    }
  }
  return { cols: best.cols, rows: best.rows };
}
