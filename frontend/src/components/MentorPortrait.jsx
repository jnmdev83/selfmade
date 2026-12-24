'use client';

/**
 * Vector portrait component shared by MentorCarousel and EducatorProfilePage
 * so each mentor shows a consistent portrait illustration or uploaded photo.
 */
export default function MentorPortrait({ slot = 0, name = 'Educator', photoUrl = null }) {
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={name}
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
      />
    );
  }

  const index = ((Number(slot) || 0) % 5 + 5) % 5;

  if (index === 0) {
    return (
      <svg viewBox="0 0 64 64" role="img" aria-label={name}>
        <rect width="64" height="64" fill="#2F6F9F" />
        <path d="M8 64c2-14 12-20 24-20s22 6 24 20z" fill="#1E3A52" />
        <circle cx="32" cy="28" r="13" fill="#C98E65" />
        <path d="M19 26c0-11 8-15 14-15s12 4 12 14c-3-5-8-7-13-7s-10 2-13 8z" fill="#1B1B1F" />
        <circle cx="27" cy="29" r="1.6" fill="#1B1B1F" />
        <circle cx="37" cy="29" r="1.6" fill="#1B1B1F" />
        <path d="M27 35q5 4 10 0" stroke="#6B3B25" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg viewBox="0 0 64 64" role="img" aria-label={name}>
        <rect width="64" height="64" fill="#B5703A" />
        <path d="M8 64c2-14 12-20 24-20s22 6 24 20z" fill="#7A2E3B" />
        <path d="M17 30c-2-14 6-20 15-20s17 6 15 20c0 10 2 16 4 20H13c2-4 4-10 4-20z" fill="#22140E" />
        <circle cx="32" cy="28" r="12" fill="#D9A07A" />
        <path d="M20 25c3-7 8-9 12-9s9 2 12 9c-4-3-8-4-12-4s-8 1-12 4z" fill="#22140E" />
        <circle cx="27.5" cy="29" r="1.6" fill="#22140E" />
        <circle cx="36.5" cy="29" r="1.6" fill="#22140E" />
        <path d="M27 34.5q5 4.5 10 0" stroke="#8E3B3B" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg viewBox="0 0 64 64" role="img" aria-label={name}>
        <rect width="64" height="64" fill="#4F7A4A" />
        <path d="M8 64c2-14 12-20 24-20s22 6 24 20z" fill="#E8E3D6" />
        <circle cx="32" cy="28" r="13" fill="#E0AC86" />
        <path d="M19 25c1-9 7-13 13-13s12 4 13 13c-4-3-8-4-13-4s-9 1-13 4z" fill="#5A3A22" />
        <g fill="none" stroke="#1B1B1F" strokeWidth="1.5">
          <rect x="22" y="25" width="8" height="7" rx="2" />
          <rect x="34" y="25" width="8" height="7" rx="2" />
          <path d="M30 28h4" />
        </g>
        <circle cx="26" cy="28.5" r="1.3" fill="#1B1B1F" />
        <circle cx="38" cy="28.5" r="1.3" fill="#1B1B1F" />
        <path d="M27.5 36q4.5 3 9 0" stroke="#7A3B2A" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (index === 3) {
    return (
      <svg viewBox="0 0 64 64" role="img" aria-label={name}>
        <rect width="64" height="64" fill="#8A3B4E" />
        <path d="M8 64c2-14 12-20 24-20s22 6 24 20z" fill="#2E3C5A" />
        <path d="M18 30c-3-15 5-21 14-21s17 6 14 21c-1 6-1 9 1 12H17c2-3 2-6 1-12z" fill="#2A1A14" />
        <circle cx="32" cy="29" r="12" fill="#C48A63" />
        <path d="M20 26c2-8 7-11 12-11s10 3 12 11c-4-4-8-5-12-5s-8 1-12 5z" fill="#2A1A14" />
        <circle cx="27.5" cy="30" r="1.6" fill="#2A1A14" />
        <circle cx="36.5" cy="30" r="1.6" fill="#2A1A14" />
        <circle cx="32" cy="23" r="1.4" fill="#C0392B" />
        <path d="M27 35.5q5 4 10 0" stroke="#7A2E2E" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label={name}>
      <rect width="64" height="64" fill="#2E7D7A" />
      <path d="M8 64c2-14 12-20 24-20s22 6 24 20z" fill="#33404F" />
      <circle cx="32" cy="28" r="13" fill="#B97D58" />
      <path d="M19 24c1-9 7-13 13-13s12 4 13 13c-4-3-8-4-13-4s-9 1-13 4z" fill="#B9BEC4" />
      <circle cx="27" cy="28" r="1.6" fill="#1B1B1F" />
      <circle cx="37" cy="28" r="1.6" fill="#1B1B1F" />
      <path d="M26 33c3-1 9-1 12 0-1 3-3 4-6 4s-5-1-6-4z" fill="#B9BEC4" />
      <path d="M28.5 38q3.5 2 7 0" stroke="#6B3B25" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}
