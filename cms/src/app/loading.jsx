import cms from '../styles/cms.module.css';

/**
 * Minimal neutral loading fallback for root `/` so signed-out visitors
 * never see the full Analytics Dashboard skeleton before the Sign in card.
 */
export default function Loading() {
  return (
    <div className={cms.container}>
      <div style={{ maxWidth: '580px', margin: '48px auto', textAlign: 'center' }}>
        <p className={cms.muted}>Loading Studio…</p>
      </div>
    </div>
  );
}
