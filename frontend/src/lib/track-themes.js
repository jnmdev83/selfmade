// Shared Practice Desk flat editorial artwork & accent theme per learning path.
export const TRACK_THEMES = {
  'equity-foundations': {
    accent: '#14b57f',
    textAccent: '#0c7a53',
    bg: '#dff7ee',
    image: '/images/tracks/equity-foundations.jpg',
  },
  'technical-analysis': {
    accent: '#2563eb',
    textAccent: '#1d4ed8',
    bg: '#e3f0ff',
    image: '/images/tracks/technical-analysis.jpg',
  },
  'swing-and-delivery': {
    accent: '#d98e14',
    textAccent: '#9a5b00',
    bg: '#fff4dc',
    image: '/images/tracks/swing-and-delivery.jpg',
  },
  'risk-and-psychology': {
    accent: '#a83b54',
    textAccent: '#7d263b',
    bg: '#f8e9ee',
    image: '/images/tracks/risk-and-psychology.jpg',
  },
  'fundamental-analysis': {
    accent: '#e11d48',
    textAccent: '#be123c',
    bg: '#ffe4e9',
    image: '/images/tracks/fundamental-analysis.jpg',
  },
  'futures-and-derivatives': {
    accent: '#0d9488',
    textAccent: '#0f766e',
    bg: '#ddf7f4',
    image: '/images/tracks/futures-and-derivatives.jpg',
  },
  'options-trading': {
    accent: '#ea580c',
    textAccent: '#c2410c',
    bg: '#ffede2',
    image: '/images/tracks/options-trading.jpg',
  },
  'market-concepts-lab': {
    accent: '#0284c7',
    textAccent: '#0369a1',
    bg: '#e0f2fe',
    image: '/images/tracks/market-concepts-lab.jpg',
  },
};

export const FALLBACK_TRACK_THEMES = [
  TRACK_THEMES['equity-foundations'],
  TRACK_THEMES['technical-analysis'],
  TRACK_THEMES['swing-and-delivery'],
  TRACK_THEMES['risk-and-psychology'],
  TRACK_THEMES['fundamental-analysis'],
  TRACK_THEMES['futures-and-derivatives'],
  TRACK_THEMES['options-trading'],
  TRACK_THEMES['market-concepts-lab'],
];

export function getTrackTheme(slug, index = 0, overrides = {}) {
  const base =
    TRACK_THEMES[slug] || FALLBACK_TRACK_THEMES[Math.abs(index) % FALLBACK_TRACK_THEMES.length];
  const customImage = overrides?.imageUrl ? String(overrides.imageUrl).trim() : '';
  const customAccent = overrides?.accentColor ? String(overrides.accentColor).trim() : '';
  if (!customImage && !customAccent) {
    return base;
  }
  return {
    ...base,
    image: customImage || base.image,
    accent: customAccent || base.accent,
    textAccent: customAccent || base.textAccent,
  };
}
