'use client';

import Link from 'next/link';
import { ArrowRight, Heart, ShieldCheck, Notebook, BookOpen } from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import styles from './page.module.css';

const PROMISES = [
  {
    icon: ShieldCheck,
    tag: 'ZERO LIVE TIPS',
    title: 'We will never sell you false certainty.',
    text: 'No Telegram pings. No screenshots of rented luxury. No “sure-shot” calls dressed up as wisdom. Every single chart inside Practice Desk uses 30-day+ historical market data — because real respect means teaching you to stand on your own judgment, not obey a stranger’s alert.',
  },
  {
    icon: BookOpen,
    tag: 'SAFE TO FAIL',
    title: 'Real discipline, without bleeding real money.',
    text: 'Surgeons train for years before touching a living heart. Pilots spend hundreds of hours inside a simulator before flying through a storm. Your savings deserve that exact same respect. Here, every painful lesson costs nothing but pride — so you can face fear, greed, and impatience before a single rupee goes on the line.',
  },
  {
    icon: Notebook,
    tag: 'HONESTY OVER EGO',
    title: 'The journal remembers what your pride tries to hide.',
    text: 'Most people don’t quit markets because they lack intelligence. They quit because they never stopped lying to themselves after a bad trade. Writing down why you acted — before knowing the outcome — is uncomfortable, humbling, and quietly life-changing. That is where backbone is built.',
  },
];

/**
 * Editorial About Us manifesto page articulating why Practice Desk exists.
 */
export default function AboutClient() {
  return (
    <div className={styles.page}>
      <TopBar />

      <main id="main-content" style={{ flex: 1 }}>
        {/* Hero */}
        <section className={styles.hero}>
          <div className={styles.wrap}>
            <div className={styles.heroInner}>
              <span className={styles.eyebrow}>
                <Heart size={13} weight="fill" aria-hidden="true" />
                About Us · Our Manifesto
              </span>
              <h1 className={styles.heroTitle}>
                Nobody should lose their peace of mind — or their family&apos;s savings — just to
                learn how markets work.
              </h1>
              <p className={styles.heroLead}>
                We built Practice Desk for every person who has ever stared at a red screen at
                2:00 AM, carrying a quiet weight in their chest they couldn&apos;t explain at the
                breakfast table.
              </p>
            </div>
          </div>
        </section>

        {/* Intense Editorial Letter */}
        <section className={styles.letterSection}>
          <div className={styles.letterWrap}>
            <article className={styles.letter}>
              <p className={styles.dropLine}>
                We didn&apos;t start this platform to chase a trend. We started it out of{' '}
                <strong>frustration — and stubborn, protective hope.</strong>
              </p>

              <p>
                Every single year, millions of people across India open a demat account carrying a
                dream that isn&apos;t greedy at all. It is deeply human. A little breathing room
                for their parents. A way to stop counting every rupee at the end of the month. The
                quiet pride of understanding money instead of fearing it.
              </p>

              <p>
                And every single year, the loudest corners of the internet turn that hope into bait.
                They dangle effortless profit screenshots. They disguise gambling as ambition. They
                hand complete beginners a live &ldquo;Buy&rdquo; button in ninety seconds — and when
                ten-hour shifts, skipped vacations, and months of hard-earned savings vanish in a
                single reckless week, they shrug and call the wreckage{' '}
                <em>&ldquo;tuition paid to the market.&rdquo;</em>
              </p>

              <p>
                <strong>Think about how cruel that sentence really is.</strong>
              </p>

              <p>
                We don&apos;t throw a student into an operating room on day one and tell them to
                learn from the damage. We don&apos;t strap a trainee pilot into a passenger plane
                during a monsoon and call the crash &ldquo;experience.&rdquo; Yet when it comes to
                a family&apos;s financial dignity, beginners are told to bleed first and figure out
                the rules later.
              </p>

              <p>
                That broke something in us. And it made one thing painfully clear:{' '}
                <strong>the world didn&apos;t need another signal group.</strong> It needed a quiet,
                honest desk where you can fail safely, review ruthlessly, and earn your composure
                before the real stakes ever begin.
              </p>

              <div className={styles.signatureBlock}>
                <p className={styles.signatureLine}>
                  So we built the room we wished someone had given us on day one.
                </p>
                <span className={styles.signatureMeta}>— Practice Desk</span>
              </div>
            </article>
          </div>
        </section>

        {/* Full-bleed Burgundy Pull-Quote */}
        <section className={styles.quoteBand} aria-label="Core belief">
          <div className={styles.quoteWrap}>
            <blockquote className={styles.quote}>
              &ldquo;The goal was never to catch one lucky move and brag about it. The goal is to
              still be standing — calm, disciplined, and proud of how you think — long after the
              noise moves on.&rdquo;
            </blockquote>
          </div>
        </section>

        {/* Three Non-Negotiable Promises */}
        <section className={styles.promisesSection}>
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionEyebrow}>What we refuse to compromise</div>
              <h2 className={styles.sectionTitle}>Three promises we owe you</h2>
            </div>

            <div className={styles.promisesGrid}>
              {PROMISES.map(({ icon: Icon, tag, title, text }) => (
                <article key={tag} className={styles.promiseCard}>
                  <div className={styles.promiseTop}>
                    <span className={styles.iconTile} aria-hidden="true">
                      <Icon size={22} weight="duotone" />
                    </span>
                    <span className={styles.tagPill}>{tag}</span>
                  </div>
                  <h3 className={styles.promiseTitle}>{title}</h3>
                  <p className={styles.promiseText}>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Closing Intense CTA */}
        <section className={styles.ctaSection}>
          <div className={styles.wrap}>
            <div className={styles.ctaBanner}>
              <div className={styles.ctaCopy}>
                <h2 className={styles.ctaTitle}>
                  You worked too hard for that money to gamble it on guesswork.
                </h2>
                <p className={styles.ctaSub}>
                  Not loud. Not rushed. Not alone. Show up, learn one concept at a time, test it
                  honestly on past charts, and earn your confidence the only way that actually
                  lasts.
                </p>
              </div>
              <div className={styles.ctaActions}>
                <Link href="/programmes" className={styles.primaryCta}>
                  <span>Explore Programmes</span>
                  <ArrowRight size={15} weight="bold" aria-hidden="true" />
                </Link>
                <Link href="/educators" className={styles.secondaryCta}>
                  <span>Meet Verified Mentors</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
