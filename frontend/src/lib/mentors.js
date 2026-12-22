/**
 * Shared fallback mentor previews and deterministic portrait-slot helper for
 * the Practice Desk mentor carousel and educator profile views.
 */

export const SAMPLE_MENTORS = [
  {
    id: 'sample-1',
    fullName: 'Aarav Sharma',
    city: 'Bengaluru',
    focus: 'Intraday price action',
    years: 9,
    sebiRegistered: true,
    sebiRegistrationNo: 'INA000019482 (Sample)',
    headline: 'Opening-range liquidity, VWAP structure, and strict daily loss caps',
    biography:
      'Sample faculty preview demonstrating how Practice Desk displays verified independent educators. Focuses on intraday cash-market risk limits, session discipline, and avoiding overtrading.',
    teachingExperience:
      'Sample profile slot — independent intraday workshops and post-market chart teardown sessions.',
    specialisations: ['Intraday', 'Price action', 'Risk management'],
    methodSummary:
      'Wait for the first 15-minute cash range to settle, confirm volume expansion, define invalidation before entry, and halt trading after 2R daily drawdown.',
    certifications: ['NISM Series VIII Equity Derivatives', 'NISM Series V-A'],
    languages: ['English', 'Hindi'],
    ratingAvg: 4.8,
    ratingCount: 38,
    isSample: true,
  },
  {
    id: 'sample-2',
    fullName: 'Priya Nair',
    city: 'Kochi',
    focus: 'Swing trading, risk control',
    years: 7,
    sebiRegistered: true,
    sebiRegistrationNo: 'INH000014209 (Sample)',
    headline: 'Multi-day swing breakouts built around 1% per-trade risk sizing',
    biography:
      'Sample faculty preview illustrating swing-trading curriculum structure on NSE daily timeframes, emphasizing base quality and position-sizing math.',
    teachingExperience:
      'Sample profile slot — cohort-based swing review clinics and 5×20 rubric grading.',
    specialisations: ['Swing', 'Risk management', 'Volume structure'],
    methodSummary:
      'Top-down sector strength screen on weekend charts, daily tight-range breakout entries, and ATR-anchored stop-loss invalidation.',
    certifications: ['NISM Research Analyst XV'],
    languages: ['English', 'Malayalam', 'Hindi'],
    ratingAvg: 4.9,
    ratingCount: 51,
    isSample: true,
  },
  {
    id: 'sample-3',
    fullName: 'Rohan Kulkarni',
    city: 'Pune',
    focus: 'Technical analysis basics',
    years: 6,
    sebiRegistered: false,
    sebiRegistrationNo: null,
    headline: 'Candlestick anatomy, support/resistance zones, and moving-average context',
    biography:
      'Sample faculty preview focused on helping 18+ beginners read historical NSE and BSE daily charts cleanly without indicator overload.',
    teachingExperience:
      'Sample profile slot — introductory cash-equity walkthroughs and weekly Q&A.',
    specialisations: ['Technical analysis', 'Equity foundations'],
    methodSummary:
      'Keep charts uncluttered: mark weekly support/resistance, daily swing highs/lows, and relative volume before adding any oscillator.',
    certifications: ['NCFM Technical Analysis'],
    languages: ['English', 'Marathi', 'Hindi'],
    ratingAvg: 4.7,
    ratingCount: 29,
    isSample: true,
  },
  {
    id: 'sample-4',
    fullName: 'Meera Iyer',
    city: 'Chennai',
    focus: 'Trading psychology',
    years: 8,
    sebiRegistered: true,
    sebiRegistrationNo: 'INA000017811 (Sample)',
    headline: 'Journaling habits, rule adherence scores, and drawdown recovery plans',
    biography:
      'Sample faculty preview dedicated to the Review and Improve stages of the Practice Desk loop — turning emotional mistakes into measurable process fixes.',
    teachingExperience:
      'Sample profile slot — guided trade-journal audits and behavioural review workshops.',
    specialisations: ['Psychology', 'Journaling', 'Risk management'],
    methodSummary:
      'Separate process grade from trade outcome: tag impulsive entries, track rule-break cost over 20-trade blocks, and scale down after consecutive losses.',
    certifications: ['NISM Investment Adviser Level 1'],
    languages: ['English', 'Tamil'],
    ratingAvg: 4.85,
    ratingCount: 44,
    isSample: true,
  },
  {
    id: 'sample-5',
    fullName: 'Vikram Desai',
    city: 'Ahmedabad',
    focus: 'Long-term investing',
    years: 11,
    sebiRegistered: true,
    sebiRegistrationNo: 'INH000011054 (Sample)',
    headline: 'Cash-flow quality, capital allocation, and delivery equity positioning',
    biography:
      'Sample faculty preview covering multi-year NSE cash delivery study, financial statement red flags, and staged accumulation rules.',
    teachingExperience:
      'Sample profile slot — fundamental cash-equity cohorts and quarterly earnings reviews.',
    specialisations: ['Delivery', 'Fundamentals', 'Portfolio sizing'],
    methodSummary:
      'Combine balance-sheet resilience checks with weekly market-structure timing so long-term delivery entries avoid extended drawdowns.',
    certifications: ['NISM Research Analyst XV', 'CFA Level II Candidate'],
    languages: ['English', 'Gujarati', 'Hindi'],
    ratingAvg: 4.8,
    ratingCount: 33,
    isSample: true,
  },
];

/**
 * Resolves a deterministic portrait index (0..4) from a sample slot, query param, or mentor id.
 */
export function getPortraitIndex(id, explicitSlot = null) {
  if (explicitSlot !== null && explicitSlot !== undefined && explicitSlot !== '') {
    const parsed = Number(explicitSlot);
    if (Number.isFinite(parsed) && parsed >= 0) {
      return Math.floor(parsed) % 5;
    }
  }
  const str = String(id || '');
  const sampleMatch = str.match(/^sample-(\d+)$/);
  if (sampleMatch) {
    return (Number(sampleMatch[1]) - 1 + 5) % 5;
  }
  if (!str) return 0;
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 5;
}
