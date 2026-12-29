'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowDown,
  ArrowSquareOut,
  ArrowUp,
  Broadcast,
  Copy,
  Plus,
  StopCircle,
  Trash,
  UploadSimple,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import { TableSkeleton } from '../../components/Skeleton';
import Pagination, { usePagination } from '../../components/Pagination';
import DatePicker from '../../components/DatePicker';
import { useAuth } from '../../lib/auth-context';
import { apiRequest, uploadFileWithPresign } from '../../lib/api-client';
import cms from '../../styles/cms.module.css';

const PUBLIC_WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'http://localhost:3000';

function parseCsvList(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function toLocalDateTimeInput(isoStr) {
  const d = isoStr ? new Date(isoStr) : new Date(Date.now() + 2 * 60 * 60 * 1000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Studio CMS Live Webinars Manager (/webinars) for Educators & Admins.
 * Schedule free open or paid Razorpay webinars that auto-rotate on the homepage above "WHO IT'S FOR".
 */
export default function StudioWebinarsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const roles = user?.roles || [];
  const isAuthor = roles.includes('EDUCATOR') || roles.includes('ADMIN');

  const [webinars, setWebinars] = useState([]);
  const [livekitConfigured, setLivekitConfigured] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [launchingId, setLaunchingId] = useState('');
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [scheduleSort, setScheduleSort] = useState('desc');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState('');
  const [topicTag, setTopicTag] = useState('EQUITY');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [startsAtLocal, setStartsAtLocal] = useState('');
  const [durationMin, setDurationMin] = useState('60');
  const [priceInr, setPriceInr] = useState('0');
  const [capacity, setCapacity] = useState('200');
  const [status, setStatus] = useState('SCHEDULED');
  const [saving, setSaving] = useState(false);

  // Host Profile Card editor state
  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [editingHost, setEditingHost] = useState(null);
  const [hostFullName, setHostFullName] = useState('');
  const [hostCity, setHostCity] = useState('');
  const [hostHeadline, setHostHeadline] = useState('');
  const [hostBio, setHostBio] = useState('');
  const [hostExpYears, setHostExpYears] = useState('5');
  const [hostSpecsText, setHostSpecsText] = useState('');
  const [hostLangsText, setHostLangsText] = useState('');
  const [hostCertsText, setHostCertsText] = useState('');
  const [hostSebiRegistered, setHostSebiRegistered] = useState(false);
  const [hostSebiNo, setHostSebiNo] = useState('');
  const [hostWebsiteUrl, setHostWebsiteUrl] = useState('');
  const [hostPhotoS3Key, setHostPhotoS3Key] = useState(null);
  const [hostPhotoPreviewUrl, setHostPhotoPreviewUrl] = useState(null);
  const [uploadingHostPhoto, setUploadingHostPhoto] = useState(false);
  const [savingHost, setSavingHost] = useState(false);

  const isAdmin = roles.includes('ADMIN');

  const sortedWebinars = useMemo(() => {
    const list = [...webinars];
    list.sort((a, b) => {
      const aTime = new Date(a.startsAt).getTime() || 0;
      const bTime = new Date(b.startsAt).getTime() || 0;
      return scheduleSort === 'asc' ? aTime - bTime : bTime - aTime;
    });
    return list;
  }, [webinars, scheduleSort]);

  const webinarsPg = usePagination(sortedWebinars, {
    initialPageSize: 10,
    resetKey: scheduleSort,
  });

  const loadWebinars = useCallback(async () => {
    setFetching(true);
    setErrorMsg('');
    try {
      const res = await apiRequest('/webinars/manage/list', { fresh: true });
      setWebinars(res.webinars || []);
      setLivekitConfigured(Boolean(res.livekitConfigured));
    } catch (err) {
      setErrorMsg(err.message || 'Could not load webinars.');
    } finally {
      setFetching(false);
    }
  }, []);

  useEffect(() => {
    if (user && isAuthor) {
      loadWebinars();
    } else if (!loading) {
      setFetching(false);
      if (!user) {
        router.replace('/');
      }
    }
  }, [user, isAuthor, loading, loadWebinars, router]);

  function openCreate() {
    setEditing(null);
    setTitle('');
    setTopicTag('EQUITY');
    setDescription('');
    setCoverImageUrl('');
    setStartsAtLocal(toLocalDateTimeInput(null));
    setDurationMin('60');
    setPriceInr('0');
    setCapacity('200');
    setStatus('SCHEDULED');
    setModalOpen(true);
  }

  function openEdit(w) {
    setEditing(w);
    setTitle(w.title || '');
    setTopicTag(w.topicTag || 'EQUITY');
    setDescription(w.description || '');
    setCoverImageUrl(w.coverImageUrl || '');
    setStartsAtLocal(toLocalDateTimeInput(w.startsAt));
    setDurationMin(String(w.durationMin || 60));
    setPriceInr(String(w.priceInr || 0));
    setCapacity(w.capacity ? String(w.capacity) : '');
    setStatus(w.status || 'SCHEDULED');
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setNotice('');
    try {
      const isoStart = new Date(startsAtLocal).toISOString();
      const payload = {
        title: title.trim(),
        topicTag: topicTag.trim().toUpperCase() || 'EQUITY',
        description: description.trim(),
        coverImageUrl: coverImageUrl.trim() || null,
        startsAt: isoStart,
        durationMin: Number(durationMin),
        priceInr: Number(priceInr || 0),
        capacity: capacity ? Number(capacity) : null,
        status,
      };
      if (editing) {
        await apiRequest(`/webinars/${editing.id}`, { method: 'PATCH', body: payload });
        setNotice('Webinar updated.');
      } else {
        await apiRequest('/webinars', { method: 'POST', body: payload });
        setNotice('Webinar scheduled and live on the homepage upcoming strip.');
      }
      setModalOpen(false);
      await loadWebinars();
    } catch (err) {
      setErrorMsg(err.message || 'Could not save webinar.');
    } finally {
      setSaving(false);
    }
  }

  async function handleEndNow(w) {
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/webinars/${w.id}/end`, { method: 'POST' });
      setNotice(`Ended "${w.title}" — removed from homepage carousel.`);
      await loadWebinars();
    } catch (err) {
      setErrorMsg(err.message || 'Could not end webinar.');
    }
  }

  async function handleDelete(w) {
    setErrorMsg('');
    setNotice('');
    try {
      await apiRequest(`/webinars/${w.id}`, { method: 'DELETE' });
      setNotice(`Deleted "${w.title}".`);
      await loadWebinars();
    } catch (err) {
      setErrorMsg(err.message || 'Could not delete webinar.');
    }
  }

  async function handleLaunchHost(w) {
    setErrorMsg('');
    setNotice('');
    setLaunchingId(w.id);
    // Open synchronously on click so browsers never block the new tab.
    const hostTab = window.open('about:blank', '_blank');
    if (hostTab) {
      try {
        hostTab.document.title = `Launching ${w.title} as Host…`;
      } catch {
        // Ignore cross-origin document styling errors cleanly.
      }
    }
    try {
      const res = await apiRequest(`/webinars/${w.id}/host-launch-token`, {
        method: 'POST',
      });
      if (!res?.hostToken) {
        throw new Error('Could not generate host launch token.');
      }
      const targetUrl = `${PUBLIC_WEB_URL}/webinars/${encodeURIComponent(w.slug)}?hostToken=${encodeURIComponent(res.hostToken)}`;
      if (hostTab && !hostTab.closed) {
        hostTab.location.href = targetUrl;
      } else {
        window.location.href = targetUrl;
      }
      setNotice(`Launched "${w.title}" as Host (${res.hostName || 'verified'}).`);
    } catch (err) {
      if (hostTab && !hostTab.closed) {
        hostTab.close();
      }
      setErrorMsg(err.message || 'Could not launch webinar room as Host.');
    } finally {
      setLaunchingId('');
    }
  }

  async function copyRoomLink(slug) {
    const url = `${PUBLIC_WEB_URL}/webinars/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice(`Copied link: ${url}`);
    } catch {
      setNotice(url);
    }
  }

  function openHostEditor(host) {
    if (!host) return;
    setEditingHost(host);
    setHostFullName(host.name || '');
    setHostCity(host.city || '');
    setHostHeadline(host.headline || '');
    setHostBio(host.biography || '');
    setHostExpYears(
      host.tradingExperienceYears !== null && host.tradingExperienceYears !== undefined
        ? String(host.tradingExperienceYears)
        : '1'
    );
    setHostSpecsText((host.specialisations || []).join(', '));
    setHostLangsText((host.languages || []).join(', '));
    setHostCertsText((host.certifications || []).join(', '));
    setHostSebiRegistered(Boolean(host.sebiRegistered));
    setHostSebiNo(host.sebiRegistrationNo || '');
    setHostWebsiteUrl(host.websiteUrl || '');
    setHostPhotoS3Key(host.photoS3Key || null);
    setHostPhotoPreviewUrl(host.photoUrl || null);
    setErrorMsg('');
    setHostModalOpen(true);
  }

  async function handleHostPhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingHostPhoto(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadFileWithPresign(file, 'avatars');
      const key = uploaded?.s3Key || uploaded;
      if (!key) throw new Error('Upload succeeded without an object key.');
      setHostPhotoS3Key(key);
      setHostPhotoPreviewUrl(URL.createObjectURL(file));
      setNotice('Host portrait uploaded. Click Save Host Card to apply.');
    } catch (err) {
      setErrorMsg(err.message || 'Portrait upload failed.');
    } finally {
      setUploadingHostPhoto(false);
    }
  }

  async function handleSaveHost(e) {
    e.preventDefault();
    if (!editingHost) return;
    setSavingHost(true);
    setErrorMsg('');
    setNotice('');
    try {
      const payload = {
        fullName: hostFullName.trim(),
        city: hostCity.trim() || null,
        headline: hostHeadline.trim(),
        biography: hostBio.trim(),
        tradingExperienceYears: Number(hostExpYears || 0),
        specialisations: parseCsvList(hostSpecsText),
        languages: parseCsvList(hostLangsText),
        certifications: parseCsvList(hostCertsText),
        sebiRegistered: hostSebiRegistered,
        sebiRegistrationNo: hostSebiRegistered ? hostSebiNo.trim() || null : null,
        websiteUrl: hostWebsiteUrl.trim() || null,
        photoS3Key: hostPhotoS3Key || null,
      };
      await apiRequest(`/webinars/hosts/${editingHost.id}/profile`, {
        method: 'PATCH',
        body: payload,
      });
      setHostModalOpen(false);
      setNotice(`Updated hover profile card for ${hostFullName.trim()}.`);
      await loadWebinars();
    } catch (err) {
      setErrorMsg(err.message || 'Could not update host profile card.');
    } finally {
      setSavingHost(false);
    }
  }

  if (loading || !user) {
    return null;
  }

  if (!isAuthor) {
    return (
      <div className={cms.container}>
        <div className={cms.panel}>
          <h1 className={cms.pageTitle}>Live Webinars</h1>
          <p className={cms.muted}>
            Your account needs an Educator or Admin role to schedule live webinars.
          </p>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link href="/mentor-profile" className={`${cms.btn} ${cms.btnPrimary}`}>
              Go to Mentor Application
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cms.container}>
      <div className={cms.pageHead}>
        <div>
          <h1 className={cms.pageTitle}>Live Webinars</h1>
          <p className={cms.muted} style={{ marginBottom: 0 }}>
            Schedule free open or paid Razorpay webinars. Up to 10 upcoming cards auto-rotate above
            &ldquo;WHO IT&apos;S FOR&rdquo; and vanish automatically once ended.
          </p>
        </div>
        <button type="button" onClick={openCreate} className={`${cms.btn} ${cms.btnPrimary}`}>
          <Plus size={16} weight="bold" aria-hidden="true" />
          <span>Schedule Webinar</span>
        </button>
      </div>

      {!livekitConfigured && !fetching && !errorMsg && (
        <div className={cms.warnBox} role="status">
          <strong>LiveKit Cloud not configured yet.</strong> Add <code>LIVEKIT_URL</code>,{' '}
          <code>LIVEKIT_API_KEY</code>, and <code>LIVEKIT_API_SECRET</code> on Render /{' '}
          <code>backend/.env</code> to enable live video, mic, screen share, and chat inside the room.
        </div>
      )}

      {errorMsg && (
        <div className={cms.errorBox} role="alert">
          {errorMsg}
        </div>
      )}
      {notice && (
        <div
          className={cms.noticeBox}
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="Dismiss notice"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              display: 'inline-flex',
              padding: '2px',
              flexShrink: 0,
            }}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {fetching ? (
        <TableSkeleton columns={6} rows={6} />
      ) : webinars.length === 0 ? (
        <div className={cms.panel}>
          <p className={cms.muted} style={{ marginBottom: 0 }}>
            No webinars scheduled yet. Click <strong>Schedule Webinar</strong> to add your first live session.
          </p>
        </div>
      ) : (
        <div className={cms.panel}>
          <div className={cms.tableWrap}>
            <table className={cms.table}>
              <thead>
                <tr>
                  <th>Webinar</th>
                  <th
                    aria-sort={scheduleSort === 'asc' ? 'ascending' : 'descending'}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setScheduleSort((prev) => (prev === 'asc' ? 'desc' : 'asc'))
                      }
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        font: 'inherit',
                        fontWeight: 'inherit',
                        textTransform: 'inherit',
                        letterSpacing: 'inherit',
                        color: 'var(--color-primary)',
                        cursor: 'pointer',
                      }}
                      title={
                        scheduleSort === 'asc'
                          ? 'Sorted oldest to newest — click for newest first'
                          : 'Sorted newest to oldest — click for oldest first'
                      }
                    >
                      <span>Schedule</span>
                      {scheduleSort === 'asc' ? (
                        <ArrowUp size={13} weight="bold" aria-hidden="true" />
                      ) : (
                        <ArrowDown size={13} weight="bold" aria-hidden="true" />
                      )}
                    </button>
                  </th>
                  <th>Access</th>
                  <th>Status</th>
                  <th>Registered</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {webinarsPg.pageItems.map((w) => (
                  <tr key={w.id}>
                    <td>
                      <strong>{w.title}</strong>
                      <div className={cms.muted} style={{ fontSize: '0.78rem' }}>
                        {w.topicTag} · Host: {w.host?.name}
                      </div>
                    </td>
                    <td className="tabular" style={{ whiteSpace: 'nowrap' }}>
                      <div>
                        {new Date(w.startsAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </div>
                      <div className={cms.muted} style={{ fontSize: '0.76rem' }}>
                        {w.durationMin} min
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span
                        className={`${cms.badge} ${
                          w.isFree ? cms.badgeSuccess : cms.badgeWarn
                        }`}
                      >
                        {w.isFree ? 'FREE OPEN' : `₹${Number(w.priceInr).toLocaleString('en-IN')}`}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span
                        className={`${cms.badge} ${
                          w.liveState === 'LIVE'
                            ? cms.badgeDanger || cms.badgeWarn
                            : w.liveState === 'UPCOMING'
                            ? cms.badgeSuccess
                            : cms.badgeOutline
                        }`}
                      >
                        {w.liveState}
                      </span>
                    </td>
                    <td className="tabular">
                      {w.attendeeCount}
                      {w.capacity ? ` / ${w.capacity}` : ''}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'nowrap', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleLaunchHost(w)}
                          disabled={launchingId === w.id}
                          className={`${cms.btn} ${cms.btnPrimary} ${cms.btnSm}`}
                          style={{ whiteSpace: 'nowrap' }}
                          title="Open live room directly with Host permissions"
                        >
                          <Broadcast size={14} aria-hidden="true" />
                          <span>{launchingId === w.id ? 'Opening…' : 'Host'}</span>
                          <ArrowSquareOut size={12} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => copyRoomLink(w.slug)}
                          className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                          aria-label={`Copy link for ${w.title}`}
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(w)}
                          className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                        >
                          Edit
                        </button>
                        {(isAdmin || user?.id === w.host?.id) && (
                          <button
                            type="button"
                            onClick={() => openHostEditor(w.host)}
                            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                            aria-label={`Edit host card for ${w.host?.name}`}
                            title="Edit host hover profile card"
                          >
                            <UserCircle size={15} aria-hidden="true" />
                            <span>Host</span>
                          </button>
                        )}
                        {w.liveState !== 'ENDED' && (
                          <button
                            type="button"
                            onClick={() => handleEndNow(w)}
                            className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                            aria-label={`End ${w.title}`}
                            title="End now and remove from homepage"
                          >
                            <StopCircle size={14} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(w)}
                          className={`${cms.btn} ${cms.btnDanger} ${cms.btnSm}`}
                          aria-label={`Delete ${w.title}`}
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={webinarsPg.page}
            totalPages={webinarsPg.totalPages}
            totalItems={webinarsPg.totalItems}
            pageSize={webinarsPg.pageSize}
            pageSizeOptions={[10, 20, 40]}
            onPageChange={webinarsPg.setPage}
            onPageSizeChange={webinarsPg.setPageSize}
            itemLabel="webinars"
            idPrefix="webinars-pg"
          />
        </div>
      )}

      <Dialog.Root open={modalOpen} onOpenChange={setModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className={cms.dialogOverlay} />
          <Dialog.Content
            className={cms.dialogContent}
            style={{ width: 'min(620px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto' }}
          >
            <div className={cms.rowBetween} style={{ marginBottom: '14px' }}>
              <Dialog.Title style={{ margin: 0, fontSize: '1.25rem' }}>
                {editing ? 'Edit Webinar' : 'Schedule Live Webinar'}
              </Dialog.Title>
              <Dialog.Close asChild>
                <button type="button" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`} aria-label="Close">
                  <X size={15} />
                </button>
              </Dialog.Close>
            </div>

            <form onSubmit={handleSave}>
              <div className={cms.field}>
                <label htmlFor="wb-title">Webinar title</label>
                <input
                  id="wb-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Nifty 50 Price Action Live Clinic"
                  required
                />
              </div>

              <div className={cms.gridTwo}>
                <div className={cms.field}>
                  <label htmlFor="wb-topic">Topic tag</label>
                  <input
                    id="wb-topic"
                    type="text"
                    value={topicTag}
                    onChange={(e) => setTopicTag(e.target.value)}
                    placeholder="PRICE ACTION"
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="wb-status">Status</label>
                  <select id="wb-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="SCHEDULED">SCHEDULED</option>
                    <option value="LIVE">LIVE</option>
                    <option value="ENDED">ENDED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
                <div className={cms.field}>
                  <label htmlFor="wb-start">Start date &amp; time</label>
                  <DatePicker
                    id="wb-start"
                    withTime
                    value={startsAtLocal}
                    onChange={setStartsAtLocal}
                    placeholder="Select webinar date & time"
                    required
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="wb-dur">Duration (minutes)</label>
                  <input
                    id="wb-dur"
                    type="number"
                    min="15"
                    max="360"
                    value={durationMin}
                    onChange={(e) => setDurationMin(e.target.value)}
                    required
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="wb-price">Price INR (0 = Free open)</label>
                  <input
                    id="wb-price"
                    type="number"
                    min="0"
                    max="50000"
                    value={priceInr}
                    onChange={(e) => setPriceInr(e.target.value)}
                    required
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="wb-cap">Seat capacity (optional)</label>
                  <input
                    id="wb-cap"
                    type="number"
                    min="1"
                    max="5000"
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                  />
                </div>
              </div>

              <div className={cms.field}>
                <label htmlFor="wb-cover">Cover image URL (optional)</label>
                <input
                  id="wb-cover"
                  type="url"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  placeholder="https://images.pexels.com/..."
                />
              </div>

              <div className={cms.field}>
                <label htmlFor="wb-desc">Short description</label>
                <textarea
                  id="wb-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What attendees will learn in this live clinic (educational only)."
                  required
                />
              </div>

              <button type="submit" className={`${cms.btn} ${cms.btnPrimary}`} disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Publish Webinar'}
              </button>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <Dialog.Root open={hostModalOpen} onOpenChange={setHostModalOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className={cms.dialogOverlay} />
          <Dialog.Content
            className={cms.dialogContent}
            style={{ width: 'min(680px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto' }}
          >
            <div className={cms.rowBetween} style={{ marginBottom: '12px' }}>
              <div>
                <Dialog.Title style={{ margin: 0, fontSize: '1.25rem' }}>
                  Host Hover Profile Card
                </Dialog.Title>
                <p className={cms.muted} style={{ margin: '4px 0 0', fontSize: '0.82rem' }}>
                  Everything below appears when learners hover over the host name on the webinar page.
                </p>
              </div>
              <Dialog.Close asChild>
                <button type="button" className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`} aria-label="Close">
                  <X size={15} />
                </button>
              </Dialog.Close>
            </div>

            {/* Live Smoky-Glass Hover Card Preview */}
            <div
              style={{
                borderRadius: '20px',
                overflow: 'hidden',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                background:
                  'radial-gradient(240px 150px at 14% 0%, rgba(191, 80, 105, 0.3), transparent 62%), radial-gradient(220px 140px at 95% 24%, rgba(56, 189, 248, 0.18), transparent 64%), linear-gradient(155deg, rgba(24, 12, 18, 0.94) 0%, rgba(18, 9, 14, 0.92) 100%)',
                marginBottom: '18px',
                boxShadow: '0 22px 44px -18px rgba(15, 8, 12, 0.5)',
                color: '#f8fafc',
              }}
            >
              <div
                style={{
                  height: '58px',
                  background:
                    'radial-gradient(220px 100px at 85% 20%, rgba(56, 189, 248, 0.3), transparent 65%), linear-gradient(135deg, rgba(255,255,255,0.08) 0%, rgba(168, 59, 84,0.22) 56%, rgba(15,23,42,0.14) 100%)',
                  borderBottom: '1px solid rgba(255,255,255,0.09)',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  alignItems: 'flex-start',
                  padding: '10px 12px',
                  gap: '6px',
                }}
              >
                {editingHost?.verified && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: 'rgba(16,185,129,0.22)',
                      border: '1px solid rgba(110,231,183,0.42)',
                      color: '#ecfdf5',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                    }}
                  >
                    Verified Mentor
                  </span>
                )}
                {hostSebiRegistered && (
                  <span
                    style={{
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: 'rgba(245,158,11,0.25)',
                      border: '1px solid rgba(253,230,138,0.48)',
                      color: '#fef3c7',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                    }}
                  >
                    SEBI Reg.
                  </span>
                )}
              </div>
              <div style={{ padding: '0 16px 14px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                <div
                  style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '999px',
                    border: '3px solid rgba(255,255,255,0.88)',
                    boxShadow: '0 0 0 4px rgba(191, 80, 105,0.24)',
                    marginTop: '-28px',
                    background: 'linear-gradient(135deg, #a83b54 0%, #b8435e 55%, #38bdf8 100%)',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: '1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  {hostPhotoPreviewUrl ? (
                    <img
                      src={hostPhotoPreviewUrl}
                      alt={hostFullName || 'Host'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    (hostFullName || 'M').trim().charAt(0).toUpperCase()
                  )}
                </div>
                <div style={{ minWidth: 0, paddingTop: '6px', flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <strong style={{ color: '#ffffff' }}>{hostFullName || 'Host Name'}</strong>
                    {hostCity && (
                      <span style={{ fontSize: '0.75rem', color: 'rgba(226,232,240,0.72)' }}>· {hostCity}</span>
                    )}
                    {Number(hostExpYears) > 0 && (
                      <span style={{ fontSize: '0.75rem', color: '#f0c4ce', fontWeight: 700 }}>
                        · {hostExpYears}+ yrs exp
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#f0c4ce', fontWeight: 600, marginTop: '2px' }}>
                    {hostHeadline || 'Add a crisp mentor headline'}
                  </div>
                  {hostBio && (
                    <div style={{ fontSize: '0.76rem', color: 'rgba(241,245,249,0.8)', marginTop: '4px' }}>
                      {hostBio.slice(0, 140)}
                      {hostBio.length > 140 ? '…' : ''}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveHost}>
              <div className={cms.field}>
                <label htmlFor="hp-photo">Portrait photo (optional)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <label
                    htmlFor="hp-photo"
                    className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                    style={{ cursor: uploadingHostPhoto ? 'wait' : 'pointer', marginBottom: 0 }}
                  >
                    <UploadSimple size={15} aria-hidden="true" />
                    <span>{uploadingHostPhoto ? 'Uploading…' : 'Upload Portrait'}</span>
                  </label>
                  <input
                    id="hp-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleHostPhotoUpload}
                    disabled={uploadingHostPhoto}
                    style={{ display: 'none' }}
                  />
                  {hostPhotoS3Key && (
                    <button
                      type="button"
                      className={`${cms.btn} ${cms.btnSecondary} ${cms.btnSm}`}
                      onClick={() => {
                        setHostPhotoS3Key(null);
                        setHostPhotoPreviewUrl(null);
                      }}
                    >
                      Remove Photo
                    </button>
                  )}
                  <span className={cms.muted} style={{ fontSize: '0.76rem' }}>
                    JPEG, PNG, or WebP up to 5 MB
                  </span>
                </div>
              </div>

              <div className={cms.gridTwo}>
                <div className={cms.field}>
                  <label htmlFor="hp-name">Full name</label>
                  <input
                    id="hp-name"
                    type="text"
                    value={hostFullName}
                    onChange={(e) => setHostFullName(e.target.value)}
                    required
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="hp-city">City</label>
                  <input
                    id="hp-city"
                    type="text"
                    value={hostCity}
                    onChange={(e) => setHostCity(e.target.value)}
                    placeholder="Pune"
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="hp-exp">Experience (years)</label>
                  <input
                    id="hp-exp"
                    type="number"
                    min="0"
                    max="60"
                    value={hostExpYears}
                    onChange={(e) => setHostExpYears(e.target.value)}
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="hp-web">Website / LinkedIn (optional)</label>
                  <input
                    id="hp-web"
                    type="url"
                    value={hostWebsiteUrl}
                    onChange={(e) => setHostWebsiteUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
              </div>

              <div className={cms.field}>
                <label htmlFor="hp-headline">Headline</label>
                <input
                  id="hp-headline"
                  type="text"
                  value={hostHeadline}
                  onChange={(e) => setHostHeadline(e.target.value)}
                  placeholder="Price action, volume structure, and position sizing"
                  required
                />
              </div>

              <div className={cms.field}>
                <label htmlFor="hp-bio">Short biography</label>
                <textarea
                  id="hp-bio"
                  rows={3}
                  value={hostBio}
                  onChange={(e) => setHostBio(e.target.value)}
                  placeholder="Years of experience, trading focus, and teaching approach."
                  required
                />
              </div>

              <div className={cms.gridTwo}>
                <div className={cms.field}>
                  <label htmlFor="hp-specs">Specialisations (comma-separated)</label>
                  <input
                    id="hp-specs"
                    type="text"
                    value={hostSpecsText}
                    onChange={(e) => setHostSpecsText(e.target.value)}
                    placeholder="Delivery, Swing, Risk management"
                  />
                </div>
                <div className={cms.field}>
                  <label htmlFor="hp-langs">Languages (comma-separated)</label>
                  <input
                    id="hp-langs"
                    type="text"
                    value={hostLangsText}
                    onChange={(e) => setHostLangsText(e.target.value)}
                    placeholder="English, Hindi, Marathi"
                  />
                </div>
              </div>

              <div className={cms.field}>
                <label htmlFor="hp-certs">Certifications (comma-separated, optional)</label>
                <input
                  id="hp-certs"
                  type="text"
                  value={hostCertsText}
                  onChange={(e) => setHostCertsText(e.target.value)}
                  placeholder="NISM Series VIII, CFA Level II"
                />
              </div>

              <div className={cms.gridTwo}>
                <div className={cms.field}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hostSebiRegistered}
                      onChange={(e) => setHostSebiRegistered(e.target.checked)}
                    />
                    <span>Show SEBI Registered badge</span>
                  </label>
                </div>
                {hostSebiRegistered && (
                  <div className={cms.field}>
                    <label htmlFor="hp-sebi-no">SEBI registration no.</label>
                    <input
                      id="hp-sebi-no"
                      type="text"
                      value={hostSebiNo}
                      onChange={(e) => setHostSebiNo(e.target.value)}
                      placeholder="INH000000000"
                    />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '8px' }}>
                <Link href="/mentor-profile" className={cms.muted} style={{ fontSize: '0.8rem' }}>
                  Need verification documents? Open Mentor Profile →
                </Link>
                <button
                  type="submit"
                  className={`${cms.btn} ${cms.btnPrimary}`}
                  disabled={savingHost || uploadingHostPhoto}
                >
                  {savingHost ? 'Saving…' : 'Save Host Card'}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
