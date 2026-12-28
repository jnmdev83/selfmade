import TopBar from '../../../components/TopBar';
import Footer from '../../../components/Footer';
import { Skeleton } from '../../../components/Skeleton';
import lobby from './WebinarLobby.module.css';

export default function WebinarLoading() {
  return (
    <div
      className={lobby.lobbyPage}
      role="status"
      aria-busy="true"
      aria-label="Loading live webinar"
      data-page-loading="true"
    >
      <TopBar />

      <section className={lobby.hero}>
        <div className={lobby.wrap}>
          <Skeleton width={220} height={16} radius={6} style={{ marginBottom: '24px', opacity: 0.2 }} />
          <div className={lobby.heroGrid}>
            <div className={lobby.heroContent}>
              <div className={lobby.badgeRow}>
                <Skeleton width={96} height={24} radius={999} style={{ opacity: 0.24 }} />
                <Skeleton width={112} height={24} radius={999} style={{ opacity: 0.24 }} />
              </div>
              <Skeleton width="90%" height={40} radius={10} style={{ opacity: 0.26 }} />
              <Skeleton width="66%" height={40} radius={10} style={{ opacity: 0.2 }} />
              <div className={lobby.heroPills}>
                <Skeleton width={160} height={36} radius={12} style={{ opacity: 0.18 }} />
                <Skeleton width={130} height={36} radius={12} style={{ opacity: 0.18 }} />
              </div>
              <Skeleton width={190} height={48} radius={999} style={{ opacity: 0.28 }} />
            </div>
            <Skeleton width="100%" height="auto" radius={20} style={{ aspectRatio: '16 / 9', opacity: 0.2 }} />
          </div>
        </div>
      </section>

      <main className={lobby.bodyMain}>
        <div className={`${lobby.wrap} ${lobby.contentGrid}`}>
          <div className={lobby.leftCol}>
            <div className={lobby.proseCard}>
              <Skeleton width={180} height={26} radius={8} style={{ marginBottom: '14px' }} />
              <Skeleton width="100%" height={16} radius={6} style={{ marginBottom: '8px' }} />
              <Skeleton width="86%" height={16} radius={6} />
            </div>
            <div className={lobby.mentorCard}>
              <div className={lobby.mentorIdentity}>
                <Skeleton width={68} height={68} radius={18} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <Skeleton width={180} height={20} radius={6} />
                  <Skeleton width={240} height={14} radius={6} />
                </div>
              </div>
            </div>
          </div>
          <aside className={lobby.sidebar}>
            <div className={lobby.sideCard}>
              <div className={lobby.sideCardPad}>
                <Skeleton width={120} height={14} radius={5} style={{ marginBottom: '16px' }} />
                <Skeleton width="100%" height={42} radius={10} style={{ marginBottom: '10px' }} />
                <Skeleton width="100%" height={42} radius={10} />
              </div>
            </div>
            <div className={lobby.sideCard}>
              <div className={lobby.sideCardPad}>
                <Skeleton width={100} height={34} radius={8} style={{ marginBottom: '14px' }} />
                <Skeleton width="100%" height={50} radius={12} />
              </div>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
