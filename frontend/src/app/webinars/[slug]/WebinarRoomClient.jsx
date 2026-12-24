'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import '@livekit/components-styles';
import {
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useAudioPlayback,
  useChat,
  useConnectionState,
  useDataChannel,
  useLocalParticipant,
  useParticipants,
  useRoomContext,
  useTracks,
} from '@livekit/components-react';
import { ConnectionState, RoomEvent, Track } from 'livekit-client';
import {
  ArrowLeft,
  Broadcast,
  CalendarBlank,
  ChatCircleDots,
  Clock,
  CornersOut,
  CornersIn,
  Hand,
  Microphone,
  MicrophoneSlash,
  MonitorPlay,
  PaperPlaneTilt,
  PhoneDisconnect,
  ShieldCheck,
  Smiley,
  SpeakerHigh,
  SpeakerSlash,
  Users,
  VideoCamera,
  VideoCameraSlash,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../../../lib/auth-context';
import { apiRequest } from '../../../lib/api-client';
import HostProfileCard from '../../../components/HostProfileCard';
import styles from './page.module.css';

const REACTION_EMOJIS = ['👍', '👏', '❤️', '🔥', '🎯'];

function getInitials(name) {
  return (
    String(name || 'PD')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || '')
      .join('')
      .toUpperCase() || 'PD'
  );
}

function parseParticipantRole(participant) {
  try {
    const meta = participant?.metadata ? JSON.parse(participant.metadata) : null;
    if (meta?.role === 'host') return 'host';
  } catch {
    // Fallback to identity prefix check.
  }
  return String(participant?.identity || '').startsWith('host-') ? 'host' : 'viewer';
}

function formatTime(ts) {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatElapsed(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const rem = safe % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
}

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Direct LiveKit audio renderer replacing `<RoomAudioRenderer />`.
 * Avoids `display: none` throttling, enforces `setSubscribed(true)` on every remote
 * audio publication, retries `el.play()` on user gesture / unmute, and reports live
 * audio status (subscribed count, unmuted speakers, autoplay block) back to the UI.
 */
function LiveAudioEngine({ speakerMuted, unlockSignal, onStatus }) {
  const room = useRoomContext();
  const containerRef = useRef(null);
  const attachedRef = useRef(new Map());

  const retryPlayback = useCallback(() => {
    if (!room) return;
    room.startAudio().catch(() => {});
    for (const { el, track } of attachedRef.current.values()) {
      el.muted = speakerMuted;
      el.volume = speakerMuted ? 0 : 1;
      track.setVolume(speakerMuted ? 0 : 1);
      if (!speakerMuted) {
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      }
    }
  }, [room, speakerMuted]);

  useEffect(() => {
    if (unlockSignal > 0) {
      retryPlayback();
    }
  }, [unlockSignal, retryPlayback]);

  useEffect(() => {
    if (!room || !containerRef.current) return undefined;
    const container = containerRef.current;
    let disposed = false;

    const syncTracks = () => {
      if (disposed) return;
      const activeSids = new Set();
      let remoteAudioCount = 0;
      let unmutedRemoteCount = 0;
      let blocked = !room.canPlaybackAudio;

      for (const participant of room.remoteParticipants.values()) {
        for (const pub of participant.audioTrackPublications.values()) {
          if (pub.kind !== Track.Kind.Audio) continue;
          if (!pub.isSubscribed && typeof pub.setSubscribed === 'function') {
            try {
              pub.setSubscribed(true);
            } catch {
              // Ignore subscription permission errors cleanly.
            }
          }
          const track = pub.track;
          if (!track || !pub.isSubscribed) continue;

          remoteAudioCount += 1;
          if (!pub.isMuted) unmutedRemoteCount += 1;
          const sid = pub.trackSid || track.sid || `${participant.identity}-${pub.source}`;
          activeSids.add(sid);

          let entry = attachedRef.current.get(sid);
          if (!entry || entry.track !== track) {
            if (entry) {
              try {
                entry.track.detach(entry.el);
              } catch {
                // Ignore detach cleanup errors cleanly.
              }
              entry.el.remove();
            }
            const el = document.createElement('audio');
            el.autoplay = true;
            el.playsInline = true;
            el.setAttribute('playsinline', '');
            el.setAttribute('data-participant', participant.identity);
            el.muted = speakerMuted;
            el.volume = speakerMuted ? 0 : 1;
            container.appendChild(el);
            track.attach(el);
            track.setVolume(speakerMuted ? 0 : 1);
            entry = { el, track };
            attachedRef.current.set(sid, entry);
          } else {
            entry.el.muted = speakerMuted;
            entry.el.volume = speakerMuted ? 0 : 1;
            entry.track.setVolume(speakerMuted ? 0 : 1);
          }

          if (!speakerMuted && entry.el.paused) {
            const playPromise = entry.el.play();
            if (playPromise && typeof playPromise.then === 'function') {
              playPromise
                .then(() => {
                  if (!disposed) {
                    onStatus?.({
                      remoteAudioCount,
                      unmutedRemoteCount,
                      autoplayBlocked: !room.canPlaybackAudio,
                    });
                  }
                })
                .catch(() => {
                  blocked = true;
                  if (!disposed) {
                    onStatus?.({
                      remoteAudioCount,
                      unmutedRemoteCount,
                      autoplayBlocked: true,
                    });
                  }
                });
            }
          }
        }
      }

      for (const [sid, entry] of attachedRef.current.entries()) {
        if (!activeSids.has(sid)) {
          try {
            entry.track.detach(entry.el);
          } catch {
            // Ignore detach cleanup errors cleanly.
          }
          entry.el.remove();
          attachedRef.current.delete(sid);
        }
      }

      onStatus?.({
        remoteAudioCount,
        unmutedRemoteCount,
        autoplayBlocked: blocked,
      });
    };

    const events = [
      RoomEvent.Connected,
      RoomEvent.Reconnected,
      RoomEvent.ConnectionStateChanged,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackSubscriptionStatusChanged,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.AudioPlaybackStatusChanged,
    ];
    events.forEach((ev) => room.on(ev, syncTracks));
    syncTracks();

    return () => {
      disposed = true;
      events.forEach((ev) => room.off(ev, syncTracks));
      for (const entry of attachedRef.current.values()) {
        try {
          entry.track.detach(entry.el);
        } catch {
          // Ignore detach cleanup errors cleanly.
        }
        entry.el.remove();
      }
      attachedRef.current.clear();
    };
  }, [room, speakerMuted, onStatus]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        width: 0,
        height: 0,
        opacity: 0,
        overflow: 'hidden',
        pointerEvents: 'none',
      }}
    />
  );
}

/**
 * Full-screen Zoom-style interior rendered inside `<LiveKitRoom>`.
 */
function ZoomWebinarInterior({
  webinar,
  roomSession,
  initialMicOn = false,
  initialVideoOn = false,
  initialDeviceError = '',
  onLeave,
  onEndAll,
  endingWebinar,
}) {
  const isHost = roomSession.role === 'host';
  const room = useRoomContext();
  const connectionState = useConnectionState();
  const { canPlayAudio, startAudio } = useAudioPlayback(room);
  const participants = useParticipants();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();
  const { chatMessages, send, isSending } = useChat();

  const [panelOpen, setPanelOpen] = useState(true);
  const [activeTab, setActiveTab] = useState('chat');
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [draft, setDraft] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [raisedHands, setRaisedHands] = useState({});
  const [reactions, setReactions] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaError, setMediaError] = useState(initialDeviceError);
  const [audioStatus, setAudioStatus] = useState({
    remoteAudioCount: 0,
    unmutedRemoteCount: 0,
    autoplayBlocked: false,
  });
  const [audioUnlockTick, setAudioUnlockTick] = useState(0);

  const rootRef = useRef(null);
  const chatEndRef = useRef(null);
  const lastSeenMsgCountRef = useRef(0);
  const autoMediaStartedRef = useRef(false);

  useEffect(() => {
    if (initialDeviceError) setMediaError(initialDeviceError);
  }, [initialDeviceError]);

  // Enable mic and camera independently after connecting based on pre-join choices,
  // so a missing/busy webcam can never block microphone audio from broadcasting.
  useEffect(() => {
    if (connectionState !== ConnectionState.Connected || !localParticipant) {
      return;
    }
    if (autoMediaStartedRef.current) return;
    autoMediaStartedRef.current = true;

    if (!initialMicOn && !initialVideoOn) return;

    (async () => {
      const errors = [];
      if (initialMicOn) {
        try {
          await localParticipant.setMicrophoneEnabled(true, {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          });
        } catch (err) {
          errors.push(`Microphone: ${err?.message || 'permission denied or unavailable'}`);
        }
      }
      if (initialVideoOn) {
        try {
          await localParticipant.setCameraEnabled(true);
        } catch (err) {
          errors.push(`Camera: ${err?.message || 'permission denied or unavailable'}`);
        }
      }
      if (errors.length > 0) {
        setMediaError(errors.join(' · '));
      }
    })();
  }, [connectionState, localParticipant, initialMicOn, initialVideoOn]);

  // Attempt to unlock audio playback whenever a connected user interacts anywhere in the room.
  const ensureAudioPlayback = useCallback(() => {
    if (!canPlayAudio || audioStatus.autoplayBlocked) {
      startAudio().catch(() => {});
      setAudioUnlockTick((n) => n + 1);
    }
  }, [canPlayAudio, audioStatus.autoplayBlocked, startAudio]);

  const handleManualUnlockAudio = useCallback(() => {
    setSpeakerMuted(false);
    startAudio().catch(() => {});
    setAudioUnlockTick((n) => n + 1);
  }, [startAudio]);

  // Track elapsed time since entering the live room
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-collapse side drawer on small viewports initially so the stage breathes
  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 900) {
      setPanelOpen(false);
    }
  }, []);

  // Keep chat scrolled to newest message and track unread badge when closed
  useEffect(() => {
    if (panelOpen && activeTab === 'chat') {
      lastSeenMsgCountRef.current = chatMessages.length;
      setUnreadCount(0);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    } else if (chatMessages.length > lastSeenMsgCountRef.current) {
      setUnreadCount(chatMessages.length - lastSeenMsgCountRef.current);
    }
  }, [chatMessages.length, panelOpen, activeTab]);

  // Real-time reactions & raised hands over LiveKit DataChannel
  const onDataMessage = useCallback((msg) => {
    try {
      const text = new TextDecoder().decode(msg.payload);
      const data = JSON.parse(text);
      if (data.type === 'reaction' && data.emoji) {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        setReactions((prev) => [
          ...prev.slice(-6),
          { id, emoji: data.emoji, name: data.name || 'Guest' },
        ]);
        setTimeout(() => {
          setReactions((prev) => prev.filter((item) => item.id !== id));
        }, 3300);
      } else if (data.type === 'hand' && data.identity) {
        setRaisedHands((prev) => {
          const next = { ...prev };
          if (data.raised) {
            next[data.identity] = data.name || 'Guest';
          } else {
            delete next[data.identity];
          }
          return next;
        });
      }
    } catch {
      // Ignore malformed data packets.
    }
  }, []);

  const { send: sendSignal } = useDataChannel('pd-signals', onDataMessage);

  const localIdentity = localParticipant?.identity || '';
  const myHandRaised = Boolean(localIdentity && raisedHands[localIdentity]);

  const publishReaction = (emoji) => {
    setPickerOpen(false);
    const name = roomSession.participantName || 'Guest';
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setReactions((prev) => [...prev.slice(-6), { id, emoji, name }]);
    setTimeout(() => {
      setReactions((prev) => prev.filter((item) => item.id !== id));
    }, 3300);
    const payload = new TextEncoder().encode(JSON.stringify({ type: 'reaction', emoji, name }));
    sendSignal(payload, { reliable: true }).catch(() => {});
  };

  const toggleRaiseHand = () => {
    if (!localIdentity) return;
    const nextRaised = !myHandRaised;
    const name = roomSession.participantName || 'Guest';
    setRaisedHands((prev) => {
      const next = { ...prev };
      if (nextRaised) next[localIdentity] = name;
      else delete next[localIdentity];
      return next;
    });
    const payload = new TextEncoder().encode(
      JSON.stringify({
        type: 'hand',
        identity: localIdentity,
        name,
        raised: nextRaised,
      })
    );
    sendSignal(payload, { reliable: true }).catch(() => {});
  };

  const toggleMic = async () => {
    setMediaError('');
    try {
      const nextEnabled = !isMicrophoneEnabled;
      const pub = await localParticipant?.setMicrophoneEnabled(
        nextEnabled,
        nextEnabled
          ? {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : undefined
      );
      if (nextEnabled) {
        const trackState = pub?.track?.mediaStreamTrack?.readyState;
        if (trackState === 'ended') {
          setMediaError('Microphone stream ended. Check your headset or OS microphone settings.');
        }
      }
      setAudioUnlockTick((n) => n + 1);
    } catch (err) {
      setMediaError(err?.message || 'Could not access microphone.');
    }
  };

  const toggleCamera = async () => {
    setMediaError('');
    try {
      await localParticipant?.setCameraEnabled(!isCameraEnabled);
    } catch (err) {
      setMediaError(err?.message || 'Could not access camera.');
    }
  };

  const toggleScreenShare = async () => {
    setMediaError('');
    try {
      await localParticipant?.setScreenShareEnabled(!isScreenShareEnabled, {
        audio: false,
      });
    } catch (err) {
      setMediaError(err?.message || 'Screen share was cancelled or blocked.');
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await rootRef.current?.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignore unsupported fullscreen errors.
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setDraft('');
    try {
      await send(trimmed);
    } catch {
      setDraft(trimmed);
    }
  };

  const openPanelTab = (tab) => {
    if (panelOpen && activeTab === tab) {
      setPanelOpen(false);
    } else {
      setActiveTab(tab);
      setPanelOpen(true);
    }
  };

  // Only actual published video/screen tracks go on the spotlight stage
  const publishedTracks = useTracks(
    [
      { source: Track.Source.ScreenShare, withPlaceholder: false },
      { source: Track.Source.Camera, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  );

  const activeVideoTracks = publishedTracks.filter(
    (ref) => isTrackReference(ref) && ref.publication && !ref.publication.isMuted
  );

  const screenTrack = activeVideoTracks.find(
    (ref) => ref.source === Track.Source.ScreenShare
  );
  const spotlightTrack = screenTrack || activeVideoTracks[0] || null;
  const secondaryTracks = spotlightTrack
    ? activeVideoTracks.filter(
        (ref) =>
          ref.publication?.trackSid !== spotlightTrack.publication?.trackSid
      )
    : [];

  const hostParticipant = participants.find((p) => parseParticipantRole(p) === 'host');
  const sortedParticipants = useMemo(() => {
    const list = [...participants];
    list.sort((a, b) => {
      const aHost = parseParticipantRole(a) === 'host' ? 1 : 0;
      const bHost = parseParticipantRole(b) === 'host' ? 1 : 0;
      if (aHost !== bHost) return bHost - aHost;
      const aHand = raisedHands[a.identity] ? 1 : 0;
      const bHand = raisedHands[b.identity] ? 1 : 0;
      if (aHand !== bHand) return bHand - aHand;
      return (a.name || '').localeCompare(b.name || '');
    });
    return list;
  }, [participants, raisedHands]);

  const hostsList = sortedParticipants.filter((p) => parseParticipantRole(p) === 'host');
  const viewersList = sortedParticipants.filter((p) => parseParticipantRole(p) !== 'host');
  const raisedHandNames = Object.values(raisedHands);
  const isConnected = connectionState === ConnectionState.Connected;

  const spotlightIsScreen = spotlightTrack?.source === Track.Source.ScreenShare;
  const spotlightName = spotlightTrack?.participant?.name || webinar.host?.name || 'Host';
  const spotlightIsHost = parseParticipantRole(spotlightTrack?.participant) === 'host';

  return (
    <div ref={rootRef} className={styles.lkRoot} onClickCapture={ensureAudioPlayback}>
      <LiveAudioEngine
        speakerMuted={speakerMuted}
        unlockSignal={audioUnlockTick}
        onStatus={setAudioStatus}
      />

      {/* Top Zoom Header */}
      <header className={styles.zoomHeader}>
        <div className={styles.zoomHeaderLeft}>
          <Link href="/" className={styles.zoomBackBtn}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Home</span>
          </Link>
          <h1 className={styles.zoomTitle}>{webinar.title}</h1>
          <span className={styles.livePill}>
            <span className={styles.liveDot} aria-hidden="true" />
            LIVE
          </span>
          <span className={styles.timerChip}>{formatElapsed(elapsedSec)}</span>
        </div>

        <div className={styles.zoomHeaderRight}>
          <span
            className={`${styles.connChip} ${!isConnected ? styles.connChipWarn : ''}`}
          >
            <span className={styles.connDot} aria-hidden="true" />
            {isConnected ? 'Connected' : String(connectionState)}
          </span>
          {isConnected && audioStatus.unmutedRemoteCount > 0 && !speakerMuted && (
            <span className={styles.connChip} title="Receiving live remote audio stream(s)">
              <SpeakerHigh size={13} aria-hidden="true" />
              <span>{audioStatus.unmutedRemoteCount} live</span>
            </span>
          )}
          <span className={styles.zoomNotice}>30d+ historical charts · Education only</span>
          <button
            type="button"
            className={styles.headerIconBtn}
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? <CornersIn size={16} /> : <CornersOut size={16} />}
          </button>
        </div>
      </header>

      {/* Main Stage + Right Panel */}
      <div className={styles.zoomWorkspace}>
        <section className={styles.stageColumn} aria-label="Live webinar stage">
          {(!canPlayAudio || audioStatus.autoplayBlocked) && (
            <button
              type="button"
              onClick={handleManualUnlockAudio}
              className={styles.enableAudioBanner}
            >
              <SpeakerHigh size={16} weight="fill" aria-hidden="true" />
              <span>Sound is paused by your browser — click here to enable live audio</span>
            </button>
          )}

          {isConnected && isHost && !isMicrophoneEnabled && !mediaError && (
            <div className={styles.micOffBanner} role="status">
              <MicrophoneSlash size={15} aria-hidden="true" />
              <span>Your microphone is muted — attendees cannot hear you yet.</span>
            </div>
          )}

          {raisedHandNames.length > 0 && (
            <div className={styles.handBanner} role="status">
              <Hand size={15} weight="fill" aria-hidden="true" />
              <span>
                {raisedHandNames.length === 1
                  ? `${raisedHandNames[0]} raised their hand`
                  : `${raisedHandNames.length} participants raised their hand`}
              </span>
            </div>
          )}

          {mediaError && (
            <div className={styles.errBox} role="alert" style={{ marginBottom: 0 }}>
              {mediaError}
            </div>
          )}

          {spotlightTrack ? (
            <div className={styles.spotlightFrame}>
              <div className={styles.videoBadgeTopLeft}>
                {spotlightIsScreen ? (
                  <>
                    <MonitorPlay size={14} color="#34d399" aria-hidden="true" />
                    <span>{spotlightName} is sharing screen</span>
                  </>
                ) : (
                  <>
                    <Broadcast size={14} color="#e8a8b7" aria-hidden="true" />
                    <span>Active speaker</span>
                  </>
                )}
              </div>

              <VideoTrack
                trackRef={spotlightTrack}
                className={
                  spotlightIsScreen ? styles.spotlightVideoScreen : styles.spotlightVideoCam
                }
              />

              <div className={styles.videoNameplate}>
                <span>
                  {spotlightName}
                  {spotlightTrack?.participant?.identity === localIdentity ? ' (You)' : ''}
                </span>
                {spotlightIsHost && <span className={styles.hostTagSmall}>HOST</span>}
              </div>

              {secondaryTracks.length > 0 && (
                <div className={styles.filmstrip}>
                  {secondaryTracks.map((ref) => {
                    const refIsSelf = ref.participant?.identity === localIdentity;
                    return (
                      <div key={ref.publication?.trackSid || ref.participant?.identity} className={styles.pipTile}>
                        <VideoTrack trackRef={ref} className={styles.pipVideo} />
                        <span className={styles.pipLabel}>
                          {ref.participant?.name || 'Guest'}
                          {refIsSelf ? ' (You)' : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className={styles.waitingStage}>
              <div className={styles.hostOrbWrap}>
                <div
                  className={`${styles.hostOrbRing} ${
                    hostParticipant?.isSpeaking ? styles.hostOrbRingSpeaking : ''
                  }`}
                  aria-hidden="true"
                />
                <div className={styles.hostOrb}>
                  {webinar.host?.photoUrl ? (
                    <img
                      src={webinar.host.photoUrl}
                      alt={webinar.host.name}
                      className={styles.hostOrbImg}
                    />
                  ) : (
                    getInitials(webinar.host?.name || webinar.title)
                  )}
                </div>
              </div>

              <span className={styles.waitingEyebrow}>
                {isHost
                  ? 'You are live as host'
                  : hostParticipant
                  ? 'Host is in the room'
                  : 'Waiting for host to broadcast'}
              </span>

              <h2 className={styles.waitingTitle}>
                {isHost
                  ? 'Share your screen or camera to begin'
                  : hostParticipant
                  ? `${webinar.host?.name || 'Host'} hasn't turned on video yet`
                  : `${webinar.host?.name || 'The host'} will start shortly`}
              </h2>

              <p className={styles.waitingSub}>
                {isHost
                  ? 'Use the controls below to start your microphone, show/hide video, or share NSE/BSE 30d+ historical charts.'
                  : 'Two-way audio & video are ready — unmute to speak or show/hide your video anytime from the controls below.'}
              </p>

              {isHost && (
                <div className={styles.hostQuickActions}>
                  <button
                    type="button"
                    onClick={toggleCamera}
                    className={`${styles.stageActionBtn} ${styles.stageActionBtnPrimary}`}
                  >
                    <VideoCamera size={17} aria-hidden="true" />
                    <span>{isCameraEnabled ? 'Stop Camera' : 'Start Camera'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={toggleScreenShare}
                    className={styles.stageActionBtn}
                  >
                    <MonitorPlay size={17} aria-hidden="true" />
                    <span>{isScreenShareEnabled ? 'Stop Share' : 'Share Screen'}</span>
                  </button>
                </div>
              )}

              {sortedParticipants.length > 0 && (
                <div className={styles.audienceStrip} aria-label="Participants in room">
                  {sortedParticipants.slice(0, 8).map((p) => {
                    const pName = p.name || 'Guest';
                    const isSelf = p.identity === localIdentity;
                    const pHost = parseParticipantRole(p) === 'host';
                    const pHand = Boolean(raisedHands[p.identity]);
                    return (
                      <div
                        key={p.identity}
                        className={`${styles.audienceChip} ${
                          pHand ? styles.audienceChipRaised : ''
                        }`}
                      >
                        <span
                          className={`${styles.audienceAvatar} ${
                            pHost ? styles.msgAvatarHost : ''
                          }`}
                        >
                          {getInitials(pName)}
                        </span>
                        <span>
                          {pName}
                          {isSelf ? ' (You)' : ''}
                        </span>
                        {pHost && <span className={styles.hostTagSmall}>HOST</span>}
                        {pHand && (
                          <Hand size={13} weight="fill" color="#fcd34d" aria-hidden="true" />
                        )}
                      </div>
                    );
                  })}
                  {sortedParticipants.length > 8 && (
                    <div className={styles.audienceChip}>
                      +{sortedParticipants.length - 8} more
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Floating live emoji reactions */}
          {reactions.length > 0 && (
            <div className={styles.reactionsOverlay} aria-hidden="true">
              {reactions.map((r) => (
                <div key={r.id} className={styles.reactionBubble}>
                  <span className={styles.reactionEmoji}>{r.emoji}</span>
                  <span>{r.name}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right Side Panel (Chat / Participants) */}
        {panelOpen && (
          <aside className={styles.sidePanel} aria-label="Webinar panel">
            <div className={styles.panelHeader}>
              <div className={styles.panelTabs} role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'chat'}
                  className={`${styles.panelTab} ${
                    activeTab === 'chat' ? styles.panelTabActive : ''
                  }`}
                  onClick={() => setActiveTab('chat')}
                >
                  <ChatCircleDots size={15} aria-hidden="true" />
                  <span>Chat</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'participants'}
                  className={`${styles.panelTab} ${
                    activeTab === 'participants' ? styles.panelTabActive : ''
                  }`}
                  onClick={() => setActiveTab('participants')}
                >
                  <Users size={15} aria-hidden="true" />
                  <span>People</span>
                  <span className={styles.panelTabBadge}>{participants.length}</span>
                </button>
              </div>
              <button
                type="button"
                className={styles.panelCloseBtn}
                onClick={() => setPanelOpen(false)}
                aria-label="Close panel"
              >
                <X size={16} />
              </button>
            </div>

            {activeTab === 'chat' ? (
              <>
                <div className={styles.chatMessages}>
                  {chatMessages.length === 0 ? (
                    <div className={styles.chatEmpty}>
                      <div className={styles.chatEmptyIcon}>
                        <ChatCircleDots size={22} aria-hidden="true" />
                      </div>
                      <strong style={{ color: '#e2e8f0', display: 'block', marginBottom: '4px' }}>
                        Live Q&amp;A Chat
                      </strong>
                      Say hello or post your chart questions here. Messages are visible to everyone
                      in the room.
                    </div>
                  ) : (
                    chatMessages.map((msg) => {
                      const sender = msg.from;
                      const senderName = sender?.name || 'Guest';
                      const isSelf = sender?.identity === localIdentity;
                      const isSenderHost = parseParticipantRole(sender) === 'host';
                      return (
                        <div key={msg.id || `${msg.timestamp}-${senderName}`} className={styles.msgRow}>
                          <span
                            className={`${styles.msgAvatar} ${
                              isSenderHost ? styles.msgAvatarHost : ''
                            }`}
                          >
                            {getInitials(senderName)}
                          </span>
                          <div className={styles.msgContent}>
                            <div className={styles.msgMeta}>
                              <span className={styles.msgAuthor}>
                                {isSelf ? 'You' : senderName}
                              </span>
                              {isSenderHost && <span className={styles.hostTagSmall}>HOST</span>}
                              <span className={styles.msgTime}>{formatTime(msg.timestamp)}</span>
                            </div>
                            <div
                              className={`${styles.msgBubble} ${
                                isSelf ? styles.msgBubbleSelf : ''
                              }`}
                            >
                              {msg.message}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form className={styles.chatComposer} onSubmit={handleSendChat}>
                  <input
                    id="webinar-chat-input"
                    name="message"
                    type="text"
                    className={styles.chatInput}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Ask a question or message everyone…"
                    maxLength={500}
                    aria-label="Send a chat message"
                  />
                  <button
                    type="submit"
                    className={styles.sendBtn}
                    disabled={!draft.trim() || isSending}
                    aria-label="Send message"
                  >
                    <PaperPlaneTilt size={17} weight="fill" aria-hidden="true" />
                  </button>
                </form>
              </>
            ) : (
              <div className={styles.rosterList}>
                {hostsList.length > 0 && (
                  <>
                    <div className={styles.rosterSectionLabel}>
                      Host ({hostsList.length})
                    </div>
                    {hostsList.map((p) => (
                      <div key={p.identity} className={styles.rosterRow}>
                        <span className={`${styles.msgAvatar} ${styles.msgAvatarHost}`}>
                          {getInitials(p.name || 'Host')}
                        </span>
                        <div className={styles.rosterNameWrap}>
                          <div className={styles.rosterName}>
                            {p.name || 'Host'}
                            {p.identity === localIdentity ? ' (You)' : ''}
                          </div>
                          <div className={styles.rosterMeta}>
                            <span className={styles.hostTagSmall}>HOST</span>
                          </div>
                        </div>
                        <div className={styles.rosterIcons}>
                          {p.isMicrophoneEnabled ? (
                            <Microphone size={15} color="#34d399" />
                          ) : (
                            <MicrophoneSlash size={15} color="#f87171" />
                          )}
                          {p.isCameraEnabled ? (
                            <VideoCamera size={15} color="#34d399" />
                          ) : (
                            <VideoCameraSlash size={15} color="#94a3b8" />
                          )}
                        </div>
                      </div>
                    ))}
                  </>
                )}

                <div className={styles.rosterSectionLabel}>
                  Attendees ({viewersList.length})
                </div>
                {viewersList.length === 0 ? (
                  <p style={{ padding: '8px 10px', fontSize: '0.82rem', color: '#94a3b8', margin: 0 }}>
                    No viewers have joined yet.
                  </p>
                ) : (
                  viewersList.map((p) => {
                    const pHand = Boolean(raisedHands[p.identity]);
                    return (
                      <div key={p.identity} className={styles.rosterRow}>
                        <span className={styles.msgAvatar}>{getInitials(p.name || 'Guest')}</span>
                        <div className={styles.rosterNameWrap}>
                          <div className={styles.rosterName}>
                            {p.name || 'Guest'}
                            {p.identity === localIdentity ? ' (You)' : ''}
                          </div>
                          <div className={styles.rosterMeta}>
                            <span className={styles.rosterRolePill}>
                              {pHand ? 'Hand raised' : 'Attendee'}
                            </span>
                          </div>
                        </div>
                        <div className={styles.rosterIcons}>
                          {pHand && <Hand size={15} weight="fill" color="#fcd34d" />}
                          {p.isMicrophoneEnabled ? (
                            <Microphone size={15} color="#34d399" />
                          ) : (
                            <MicrophoneSlash size={15} color="#f87171" />
                          )}
                          {p.isCameraEnabled ? (
                            <VideoCamera size={15} color="#34d399" />
                          ) : (
                            <VideoCameraSlash size={15} color="#94a3b8" />
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Pinned Zoom Bottom Control Dock */}
      <footer className={styles.zoomDock} aria-label="Meeting controls">
        <div className={styles.dockLeft}>
          <button
            type="button"
            className={`${styles.dockBtn} ${speakerMuted ? styles.dockBtnMuted : ''}`}
            onClick={() => {
              const next = !speakerMuted;
              setSpeakerMuted(next);
              if (!next) {
                startAudio().catch(() => {});
                setAudioUnlockTick((n) => n + 1);
              }
            }}
            title={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
          >
            {speakerMuted ? <SpeakerSlash size={19} /> : <SpeakerHigh size={19} />}
            <span>{speakerMuted ? 'Audio Off' : 'Audio On'}</span>
          </button>
          <span className={styles.roleChip}>
            {roomSession.participantName} · {isHost ? 'Host' : 'Viewer'}
          </span>
        </div>

        <div className={styles.dockCenter}>
          <button
            type="button"
            className={`${styles.dockBtn} ${!isMicrophoneEnabled ? styles.dockBtnMuted : ''}`}
            onClick={toggleMic}
            title={isMicrophoneEnabled ? 'Mute microphone' : 'Unmute microphone to speak'}
          >
            {isMicrophoneEnabled ? <Microphone size={19} /> : <MicrophoneSlash size={19} />}
            <span>{isMicrophoneEnabled ? 'Mute' : 'Unmute'}</span>
          </button>

          <button
            type="button"
            className={`${styles.dockBtn} ${!isCameraEnabled ? styles.dockBtnMuted : ''}`}
            onClick={toggleCamera}
            title={isCameraEnabled ? 'Hide your video from everyone' : 'Show your video'}
          >
            {isCameraEnabled ? <VideoCamera size={19} /> : <VideoCameraSlash size={19} />}
            <span>{isCameraEnabled ? 'Hide Video' : 'Show Video'}</span>
          </button>

          {isHost && (
            <button
              type="button"
              className={`${styles.dockBtn} ${
                isScreenShareEnabled ? styles.dockBtnShareActive : ''
              }`}
              onClick={toggleScreenShare}
            >
              <MonitorPlay size={19} />
              <span>{isScreenShareEnabled ? 'Stop Share' : 'Share'}</span>
            </button>
          )}

          <button
            type="button"
            className={`${styles.dockBtn} ${myHandRaised ? styles.dockBtnHandActive : ''}`}
            onClick={toggleRaiseHand}
          >
            <Hand size={19} weight={myHandRaised ? 'fill' : 'regular'} />
            <span>{myHandRaised ? 'Lower' : 'Hand'}</span>
          </button>

          <div className={styles.reactionWrap}>
            {pickerOpen && (
              <div className={styles.reactionPicker} role="menu" aria-label="Send reaction">
                {REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className={styles.reactionOption}
                    onClick={() => publishReaction(emoji)}
                    aria-label={`React with ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              className={`${styles.dockBtn} ${pickerOpen ? styles.dockBtnActive : ''}`}
              onClick={() => setPickerOpen((v) => !v)}
            >
              <Smiley size={19} />
              <span>React</span>
            </button>
          </div>

          <button
            type="button"
            className={`${styles.dockBtn} ${
              panelOpen && activeTab === 'participants' ? styles.dockBtnActive : ''
            }`}
            onClick={() => openPanelTab('participants')}
          >
            <Users size={19} />
            <span className={styles.dockBtnCount}>{participants.length}</span>
            <span>People</span>
          </button>

          <button
            type="button"
            className={`${styles.dockBtn} ${
              panelOpen && activeTab === 'chat' ? styles.dockBtnActive : ''
            }`}
            onClick={() => openPanelTab('chat')}
          >
            <ChatCircleDots size={19} />
            {unreadCount > 0 && <span className={styles.dockUnreadDot} aria-hidden="true" />}
            <span>Chat</span>
          </button>
        </div>

        <div className={styles.dockRight}>
          {isHost && (
            <button
              type="button"
              className={styles.endAllBtn}
              onClick={onEndAll}
              disabled={endingWebinar}
            >
              {endingWebinar ? 'Ending…' : 'End for All'}
            </button>
          )}
          <button type="button" className={styles.leaveBtn} onClick={onLeave}>
            <PhoneDisconnect size={17} weight="fill" aria-hidden="true" />
            <span>Leave</span>
          </button>
        </div>
      </footer>
    </div>
  );
}

/**
 * Zoom-like LiveKit webinar room supporting:
 * - Free open webinars (guest enters display name, no login required)
 * - Paid webinars (Razorpay checkout + server-verified LiveKit JWT token)
 * - Host controls (cam, mic, screen share, chat, reactions, Raise Hand, End Webinar)
 */
export default function WebinarRoomClient({ slug, initialWebinar = null, initialError = '' }) {
  const { user, loading: authLoading } = useAuth();
  const [webinar, setWebinar] = useState(initialWebinar);
  const [loadError, setLoadError] = useState(initialError);
  const [displayName, setDisplayName] = useState('');
  const [joining, setJoining] = useState(false);
  const [paying, setPaying] = useState(false);
  const [endingWebinar, setEndingWebinar] = useState(false);
  const [sandboxOrder, setSandboxOrder] = useState(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [roomSession, setRoomSession] = useState(null);
  const [joinMicOn, setJoinMicOn] = useState(null);
  const [joinVideoOn, setJoinVideoOn] = useState(null);
  const [deviceError, setDeviceError] = useState('');
  const [endedByHost, setEndedByHost] = useState(false);
  const [hostToken, setHostToken] = useState('');
  const [hostTokenChecked, setHostTokenChecked] = useState(false);
  const hostNameAppliedRef = useRef(false);

  // Read optional signed host launch token from `?hostToken=...` (CMS Host button),
  // keep it in sessionStorage for reload convenience, and scrub the URL immediately
  // so sharing the address bar never leaks host privileges.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const storageKey = `pd_webinar_host_token:${slug}`;
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get('hostToken')?.trim() || '';
    if (urlToken) {
      try {
        window.sessionStorage.setItem(storageKey, urlToken);
      } catch {
        // Ignore storage restrictions cleanly.
      }
      setHostToken(urlToken);
      params.delete('hostToken');
      const nextSearch = params.toString();
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`
      );
    } else {
      try {
        const stored = window.sessionStorage.getItem(storageKey) || '';
        if (stored) setHostToken(stored);
      } catch {
        // Ignore storage restrictions cleanly.
      }
    }
    setHostTokenChecked(true);
  }, [slug]);

  useEffect(() => {
    if (webinar?.hostLaunchActive && webinar?.hostLaunchName && !hostNameAppliedRef.current) {
      hostNameAppliedRef.current = true;
      setDisplayName(webinar.hostLaunchName);
      return;
    }
    if (user?.fullName && !displayName) {
      setDisplayName(user.fullName);
    } else if (user?.email && !displayName) {
      setDisplayName(user.email.split('@')[0]);
    }
  }, [webinar?.hostLaunchActive, webinar?.hostLaunchName, user, displayName]);

  useEffect(() => {
    if (!hostTokenChecked) return;
    if (!user && !hostToken && initialWebinar) return;
    let active = true;
    const detailPath = `/webinars/${encodeURIComponent(slug)}`;
    apiRequest(detailPath, {
      fresh: true,
      ...(hostToken ? { headers: { 'X-Webinar-Host-Token': hostToken } } : {}),
    })
      .then((res) => {
        if (active && res?.webinar) {
          setWebinar(res.webinar);
          setLoadError('');
          if (hostToken && !res.webinar.hostLaunchActive) {
            setHostToken('');
            try {
              window.sessionStorage.removeItem(`pd_webinar_host_token:${slug}`);
            } catch {
              // Ignore storage cleanup errors cleanly.
            }
          }
        }
      })
      .catch((err) => {
        if (active && !initialWebinar) {
          setLoadError(err.message || 'Could not load webinar.');
        }
      });
    return () => {
      active = false;
    };
  }, [slug, user, hostToken, hostTokenChecked, initialWebinar]);

  const isEnded = useMemo(() => {
    if (endedByHost || !webinar) return endedByHost;
    return (
      webinar.status === 'ENDED' ||
      webinar.status === 'CANCELLED' ||
      new Date(webinar.endsAt).getTime() <= Date.now()
    );
  }, [webinar, endedByHost]);

  const isLiveNow = useMemo(() => {
    if (!webinar || isEnded) return false;
    return (
      webinar.status === 'LIVE' ||
      new Date(webinar.startsAt).getTime() <= Date.now()
    );
  }, [webinar, isEnded]);

  async function handleJoin(e) {
    if (e) e.preventDefault();
    setJoining(true);
    setActionError('');
    setNotice('');
    try {
      const res = await apiRequest(`/webinars/${encodeURIComponent(slug)}/join-token`, {
        method: 'POST',
        body: {
          displayName: displayName.trim() || undefined,
          ...(hostToken ? { hostToken } : {}),
        },
      });
      setRoomSession(res);
    } catch (err) {
      setActionError(err.message || 'Could not join webinar.');
    } finally {
      setJoining(false);
    }
  }

  async function handleStartCheckout() {
    setPaying(true);
    setActionError('');
    setNotice('');
    try {
      const res = await apiRequest(`/webinars/${encodeURIComponent(slug)}/checkout`, {
        method: 'POST',
      });
      if (res.checkout?.mode === 'live' && res.checkout?.keyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded) {
          throw new Error('Could not load Razorpay Checkout SDK.');
        }
        const rzp = new window.Razorpay({
          key: res.checkout.keyId,
          amount: res.order.amountPaise,
          currency: 'INR',
          name: 'Practice Desk',
          description: res.order.webinarTitle,
          order_id: res.order.razorpayOrderId,
          prefill: { name: displayName, email: user?.email || '' },
          handler: async (resp) => {
            try {
              await apiRequest(`/webinars/${encodeURIComponent(slug)}/verify-payment`, {
                method: 'POST',
                body: {
                  razorpayOrderId: resp.razorpay_order_id,
                  razorpayPaymentId: resp.razorpay_payment_id,
                  razorpaySignature: resp.razorpay_signature,
                },
              });
              const updated = await apiRequest(`/webinars/${encodeURIComponent(slug)}`, {
                fresh: true,
              });
              setWebinar(updated.webinar);
              setNotice('Payment verified! You can now enter the live room.');
            } catch (err) {
              setActionError(err.message || 'Payment verification failed.');
            }
          },
        });
        rzp.open();
      } else {
        setSandboxOrder(res.order);
      }
    } catch (err) {
      setActionError(err.message || 'Could not initialize payment.');
    } finally {
      setPaying(false);
    }
  }

  async function handleSandboxConfirm() {
    if (!sandboxOrder) return;
    setPaying(true);
    setActionError('');
    try {
      await apiRequest(`/webinars/${encodeURIComponent(slug)}/dev-confirm-payment`, {
        method: 'POST',
        body: { razorpayOrderId: sandboxOrder.razorpayOrderId },
      });
      setSandboxOrder(null);
      const updated = await apiRequest(`/webinars/${encodeURIComponent(slug)}`, {
        fresh: true,
      });
      setWebinar(updated.webinar);
      setNotice('Test payment confirmed! Click Join Live Room below.');
    } catch (err) {
      setActionError(err.message || 'Could not confirm test payment.');
    } finally {
      setPaying(false);
    }
  }

  async function handleEndWebinar() {
    if (!webinar) return;
    setEndingWebinar(true);
    setActionError('');
    try {
      await apiRequest(`/webinars/${webinar.id}/end`, {
        method: 'POST',
        body: {
          ...(roomSession?.hostEndToken ? { hostEndToken: roomSession.hostEndToken } : {}),
          ...(hostToken ? { hostToken } : {}),
        },
      });
      try {
        window.sessionStorage.removeItem(`pd_webinar_host_token:${slug}`);
      } catch {
        // Ignore storage cleanup errors cleanly.
      }
      setHostToken('');
      setRoomSession(null);
      setEndedByHost(true);
      setWebinar((prev) => (prev ? { ...prev, status: 'ENDED' } : prev));
    } catch (err) {
      setActionError(err.message || 'Could not end webinar.');
    } finally {
      setEndingWebinar(false);
    }
  }

  if (!webinar) {
    return (
      <div className={styles.page}>
        <header className={styles.topBar}>
          <Link href="/" className={styles.backLink}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </header>
        <div className={styles.setupStage}>
          <h1 className={styles.h1}>Webinar unavailable</h1>
          <p className={styles.desc}>{loadError || 'This webinar could not be found.'}</p>
          <Link href="/" className={styles.primaryBtn} style={{ maxWidth: '220px' }}>
            Explore Home
          </Link>
        </div>
      </div>
    );
  }

  const needsPayment = !webinar.isFree && !webinar.isRegistered && !webinar.isHost;
  const effectiveJoinMicOn = joinMicOn !== null ? joinMicOn : Boolean(webinar.isHost);
  const effectiveJoinVideoOn = joinVideoOn !== null ? joinVideoOn : Boolean(webinar.isHost);
  const isInLiveRoom = Boolean(
    roomSession?.configured && roomSession?.token && roomSession?.serverUrl
  );

  const livekitOptions = useMemo(
    () => ({
      adaptiveStream: true,
      dynacast: true,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    }),
    []
  );

  // Full-screen Zoom live room
  if (isInLiveRoom) {
    return (
      <div className={`${styles.page} ${styles.pageRoom}`} data-lk-theme="default">
        <LiveKitRoom
          token={roomSession.token}
          serverUrl={roomSession.serverUrl}
          connect={true}
          video={false}
          audio={false}
          options={livekitOptions}
          onMediaDeviceFailure={(failure, kind) => {
            setDeviceError(
              `Could not start ${kind || 'media device'} (${failure}). Check browser mic/camera permissions.`
            );
          }}
          onError={(err) => {
            if (err?.message) setDeviceError(err.message);
          }}
          onDisconnected={() => {
            setDeviceError('');
            setRoomSession(null);
          }}
          style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}
        >
          <ZoomWebinarInterior
            webinar={webinar}
            roomSession={roomSession}
            initialMicOn={effectiveJoinMicOn}
            initialVideoOn={effectiveJoinVideoOn}
            initialDeviceError={deviceError}
            onLeave={() => {
              setDeviceError('');
              setRoomSession(null);
            }}
            onEndAll={handleEndWebinar}
            endingWebinar={endingWebinar}
          />
        </LiveKitRoom>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.roomMeta}>
          <Link href="/" className={styles.backLink}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Home</span>
          </Link>
          <h1 className={styles.roomTitle}>{webinar.title}</h1>
          {isLiveNow && !isEnded && (
            <span className={styles.livePill}>
              <span className={styles.liveDot} aria-hidden="true" />
              LIVE
            </span>
          )}
          <span className={styles.noticePill}>30d+ historical charts · Education only</span>
        </div>

        <div className={styles.roomMeta}>
          {webinar.isHost && !isEnded && (
            <button type="button" onClick={handleEndWebinar} className={styles.endBtn}>
              End Webinar for All
            </button>
          )}
        </div>
      </header>

      {roomSession ? (
        <div className={styles.setupStage}>
          <div className={styles.setupCard}>
            <div className={styles.warnBox}>
              <strong>LiveKit Cloud credentials are not configured yet.</strong>
              <br />
              Your access check passed as <strong>{roomSession.role.toUpperCase()}</strong> (
              {roomSession.participantName}), and the room{' '}
              <code>{roomSession.roomName}</code> is ready. Add{' '}
              <code>LIVEKIT_URL</code>, <code>LIVEKIT_API_KEY</code>, and{' '}
              <code>LIVEKIT_API_SECRET</code> to Render / <code>backend/.env</code> to enable
              live video, audio, screen share, and chat.
            </div>
            <button
              type="button"
              onClick={() => setRoomSession(null)}
              className={styles.secondaryBtn}
              style={{ maxWidth: '220px' }}
            >
              Back to Lobby
            </button>
          </div>
        </div>
      ) : (
        <main id="main-content" className={styles.lobbyWrap}>
          <section className={styles.previewCard}>
            <div className={styles.previewMedia}>
              {webinar.coverImageUrl ? (
                <img
                  src={webinar.coverImageUrl}
                  alt={webinar.title}
                  className={styles.previewImg}
                />
              ) : null}
              <div className={styles.mediaOverlayBadges}>
                <span className={`${styles.tag} ${styles.tagTopicGlass}`}>
                  {webinar.topicTag}
                </span>
                {isLiveNow && !isEnded && (
                  <span className={styles.livePill}>
                    <span className={styles.liveDot} aria-hidden="true" />
                    LIVE NOW
                  </span>
                )}
              </div>
            </div>

            <div className={styles.previewBody}>
              <div className={styles.tagRow}>
                <span className={`${styles.tag} ${webinar.isFree ? styles.tagFree : styles.tagPaid}`}>
                  {webinar.isFree
                    ? 'FREE OPEN WEBINAR'
                    : `₹${Number(webinar.priceInr).toLocaleString('en-IN')}`}
                </span>
                {isEnded && <span className={styles.tag}>ENDED</span>}
              </div>

              <h2 className={styles.h1}>{webinar.title}</h2>
              <p className={styles.desc}>{webinar.description}</p>

              <div className={styles.metaList}>
                <span className={styles.metaChip} suppressHydrationWarning>
                  <CalendarBlank size={16} color="var(--color-primary)" aria-hidden="true" />
                  {new Date(webinar.startsAt).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })} IST
                </span>
                <span className={styles.metaChip}>
                  <Clock size={16} color="var(--color-primary)" aria-hidden="true" />
                  {webinar.durationMin} minutes
                </span>
                <HostProfileCard host={webinar.host} />
              </div>
            </div>
          </section>

          <aside className={styles.joinCard}>
            <div className={styles.joinAccent} aria-hidden="true" />
            <div className={styles.joinInner}>
              <span className={styles.joinEyebrow}>
                {isEnded ? 'Session Closed' : isLiveNow ? 'Happening Now' : 'Upcoming Session'}
              </span>
              <h3 className={styles.joinHeading}>
                {isEnded
                  ? 'This webinar has ended'
                  : webinar.isHost
                  ? 'Start hosting live'
                  : needsPayment
                  ? `Register for ₹${Number(webinar.priceInr).toLocaleString('en-IN')}`
                  : 'Join live room'}
              </h3>
              <p className={styles.joinSub}>
                {isEnded
                  ? 'This session is finished and no longer appears in the upcoming strip.'
                  : webinar.isHost
                  ? 'You have Host permissions: camera, mic, screen share, and End Webinar.'
                  : needsPayment
                  ? 'Paid seats receive a private, non-shareable LiveKit room token once verified.'
                  : 'Open to anyone — enter your display name to join with live video & chat.'}
              </p>

              {actionError && (
                <div role="alert" className={styles.errBox}>
                  {actionError}
                </div>
              )}
              {notice && (
                <div role="status" className={styles.okBox}>
                  {notice}
                </div>
              )}

              {isEnded ? (
                <Link href="/" className={styles.primaryBtn}>
                  Browse Upcoming Webinars
                </Link>
              ) : needsPayment ? (
                authLoading ? (
                  <p className={styles.joinSub}>Checking account…</p>
                ) : !user ? (
                  <Link
                    href={`/login?next=${encodeURIComponent(`/webinars/${slug}`)}`}
                    className={styles.primaryBtn}
                  >
                    Sign in to Register (₹{Number(webinar.priceInr).toLocaleString('en-IN')})
                  </Link>
                ) : sandboxOrder ? (
                  <>
                    <div className={styles.warnBox}>
                      <strong>Sandbox Payment Mode</strong> (Razorpay live keys not set yet). Order{' '}
                      <code>{sandboxOrder.razorpayOrderId}</code> created for ₹
                      {(sandboxOrder.amountPaise / 100).toLocaleString('en-IN')}.
                    </div>
                    <button
                      type="button"
                      onClick={handleSandboxConfirm}
                      disabled={paying}
                      className={styles.primaryBtn}
                    >
                      {paying ? 'Confirming…' : 'Confirm Test Payment'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSandboxOrder(null)}
                      className={styles.secondaryBtn}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartCheckout}
                    disabled={paying}
                    className={styles.primaryBtn}
                  >
                    {paying
                      ? 'Starting Checkout…'
                      : `Pay ₹${Number(webinar.priceInr).toLocaleString('en-IN')} with Razorpay`}
                  </button>
                )
              ) : (
                <form onSubmit={handleJoin}>
                  <label htmlFor="webinar-display-name" className={styles.fieldLabel}>
                    Display name shown in chat &amp; room
                  </label>
                  <input
                    id="webinar-display-name"
                    type="text"
                    className={styles.textInput}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your name"
                    required
                    maxLength={60}
                  />
                  <div className={styles.prejoinToggles} role="group" aria-label="Audio and video settings before joining">
                    <button
                      type="button"
                      onClick={() => setJoinMicOn(!effectiveJoinMicOn)}
                      aria-pressed={effectiveJoinMicOn}
                      className={`${styles.prejoinToggleBtn} ${
                        effectiveJoinMicOn ? styles.prejoinToggleOn : styles.prejoinToggleOff
                      }`}
                    >
                      {effectiveJoinMicOn ? (
                        <Microphone size={16} weight="fill" aria-hidden="true" />
                      ) : (
                        <MicrophoneSlash size={16} aria-hidden="true" />
                      )}
                      <span>{effectiveJoinMicOn ? 'Mic On' : 'Mic Off'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setJoinVideoOn(!effectiveJoinVideoOn)}
                      aria-pressed={effectiveJoinVideoOn}
                      className={`${styles.prejoinToggleBtn} ${
                        effectiveJoinVideoOn ? styles.prejoinToggleOn : styles.prejoinToggleOff
                      }`}
                    >
                      {effectiveJoinVideoOn ? (
                        <VideoCamera size={16} weight="fill" aria-hidden="true" />
                      ) : (
                        <VideoCameraSlash size={16} aria-hidden="true" />
                      )}
                      <span>{effectiveJoinVideoOn ? 'Video On' : 'Video Off'}</span>
                    </button>
                  </div>
                  <button type="submit" disabled={joining} className={styles.primaryBtn}>
                    <Broadcast size={18} weight="fill" aria-hidden="true" />
                    <span>
                      {joining
                        ? 'Connecting…'
                        : webinar.isHost
                        ? 'Enter as Host'
                        : 'Join Live Webinar'}
                    </span>
                  </button>
                </form>
              )}

              <ul className={styles.perks}>
                <li className={styles.perkItem}>
                  <MonitorPlay size={16} color="var(--color-primary)" aria-hidden="true" />
                  <span>Join straight in your browser — no download needed</span>
                </li>
                <li className={styles.perkItem}>
                  <ChatCircleDots size={16} color="var(--color-primary)" aria-hidden="true" />
                  <span>Interactive live Q&amp;A chat with mentor screen share</span>
                </li>
                <li className={styles.perkItem}>
                  <ShieldCheck size={16} color="var(--color-primary)" aria-hidden="true" />
                  <span>Historical 30d+ chart education only</span>
                </li>
              </ul>
            </div>
          </aside>
        </main>
      )}
    </div>
  );
}
