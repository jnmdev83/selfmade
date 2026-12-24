'use client';

import Link from 'next/link';
import {
  ArrowRight,
  Broadcast,
} from '@phosphor-icons/react';
import TopBar from '../../components/TopBar';
import Footer from '../../components/Footer';
import BenefitsExpandingCarousel from './BenefitsExpandingCarousel';
import styles from './page.module.css';

const CMS_WEB_URL = (
  process.env.NEXT_PUBLIC_CMS_URL ||
  (process.env.NODE_ENV === 'production'
    ? 'https://selfmade-cms.vercel.app'
    : 'http://localhost:3001')
).replace(/\/+$/, '');

const STEPS = [
  {
    num: 'STEP 01',
    title: 'Set up your mentor card',
    text: 'Sign in to Studio CMS, complete your Mentor Profile (photo, headline, bio, experience, languages, and specialisations), and request verification.',
  },
  {
    num: 'STEP 02',
    title: 'Schedule your session',
    text: 'Open the Webinars tab in Studio CMS. Set your topic tag, cover image, date & time, duration, seat limit, and Free or ₹ INR ticket price.',
  },
  {
    num: 'STEP 03',
    title: 'Go live & grow cohorts',
    text: 'Share your direct webinar URL, walk learners through 30d+ historical charts with screen share & Q&A, and turn attendees into long-term students.',
  },
];

/**
 * Public landing page explaining benefits and workflow for hosting live webinars on LearnNEarn.
 */
export default function HostWebinarClient() {
  return (
    <div className={styles.page}>
      <TopBar />

      <main id="main-content" style={{ flex: 1 }}>
        <section className={styles.hero}>
          <div className={styles.wrap}>
            <div className={styles.heroInner}>
              <span className={styles.eyebrow}>
                <Broadcast size={13} weight="fill" aria-hidden="true" />
                For Mentors &amp; Educators
              </span>
              <h1 className={styles.heroTitle}>
                Host live market webinars that build trust &amp; revenue
              </h1>
              <p className={styles.heroSub}>
                Teach Indian equity structure, price action, risk management, and trade journaling
                live inside LearnNEarn. Get featured on our homepage, engage learners in a
                browser-based live room, and manage free or paid seats from one Studio dashboard.
              </p>

              <div className={styles.heroActions}>
                <a
                  href={`${CMS_WEB_URL}/webinars`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.primaryCta}
                >
                  <Broadcast size={17} weight="fill" aria-hidden="true" />
                  <span>Open Studio &amp; Schedule</span>
                  <ArrowRight size={15} weight="bold" aria-hidden="true" />
                </a>
                <a
                  href={`${CMS_WEB_URL}/?tab=signup`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.secondaryCta}
                >
                  <span>Apply as Verified Mentor</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        <BenefitsExpandingCarousel studioHref={`${CMS_WEB_URL}/webinars`} />

        <section className={`${styles.section} ${styles.sectionAlt}`}>
          <div className={styles.wrap}>
            <div className={styles.sectionHead}>
              <div className={styles.sectionEyebrow}>How it works</div>
              <h2 className={styles.sectionTitle}>Go live in three simple steps</h2>
              <p className={styles.sectionSub}>
                Whether you are hosting a free weekly chart clinic or a paid Saturday workshop, you
                can publish your session in minutes.
              </p>
            </div>

            <div className={styles.stepsGrid}>
              {STEPS.map((step) => (
                <div key={step.num} className={styles.stepCard}>
                  <span className={styles.stepNum}>{step.num}</span>
                  <h3 className={styles.stepTitle}>{step.title}</h3>
                  <p className={styles.stepText}>{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <div className={styles.wrap}>
            <div className={styles.ctaBanner}>
              <div>
                <h2 className={styles.ctaBannerTitle}>Ready to host your next live session?</h2>
                <p className={styles.ctaBannerSub}>
                  Keep sessions strictly educational using 30-day+ historical charts — no live buy/sell
                  calls or guaranteed return claims. Start scheduling directly in Studio CMS.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <a
                  href={`${CMS_WEB_URL}/webinars`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.primaryCta}
                >
                  <span>Host a Webinar Now</span>
                  <ArrowRight size={15} weight="bold" aria-hidden="true" />
                </a>
                <Link href="/" className={styles.secondaryCta}>
                  <span>Browse Upcoming</span>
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
