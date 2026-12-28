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
  ArrowRight,
  Broadcast,
  CalendarBlank,
  CaretRight,
  ChatCircleDots,
  CheckCircle,
  Clock,
  CornersOut,
  CornersIn,
  DotsThree,
  Globe,
  Hand,
  MapPin,
  Microphone,
  MicrophoneSlash,
  MonitorPlay,
  PaperPlaneTilt,
  PhoneDisconnect,
  SealCheck,
  ShieldCheck,
  SlidersHorizontal,
  Smiley,
  SpeakerHigh,
  SpeakerSlash,
  Star,
  Translate,
  Users,
  VideoCamera,
  VideoCameraSlash,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../../../lib/auth-context';
import { apiRequest } from '../../../lib/api-client';
import TopBar from '../../../components/TopBar';
import Footer from '../../../components/Footer';
import styles from './page.module.css';
import lobby from './WebinarLobby.module.css';

const REACTION_EMOJIS = ['👍', '👏', '❤️', '🔥', '🎯'];

const LIVEKIT_OPTIONS = {
  adaptiveStream: true,
  dynacast: true,
  audioCaptureDefaults: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
};

const MIC_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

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

function formatEventDateShort(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatEventDateFull(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatEventTimeRange(startIso, endIso) {
  if (!startIso) return '';
  const fmt = (iso) =>
    new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
    });
  return endIso ? `${fmt(startIso)} – ${fmt(endIso)} IST` : `${fmt(startIso)} IST`;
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
 * Keeps elements in a non-zero fixed layer (prevents mobile throttling), forces
 * `setSubscribed(true)` on every remote audio publication, exposes a synchronous
 * `unlockRef` so `el.play()` runs INSIDE the browser user-gesture turn, and tracks
 * real `<audio>` element `.paused` state so subsequent room events never hide an
 * active autoplay block.
 */
function LiveAudioEngine({ speakerMuted, unlockRef, onStatus }) {
  const room = useRoomContext();
  const containerRef = useRef(null);
  const attachedRef = useRef(new Map());
  const speakerMutedRef = useRef(speakerMuted);
  const blockedSidsRef = useRef(new Set());
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;
  speakerMutedRef.current = speakerMuted;

  const computeAndEmitStatus = useCallback(() => {
    if (!room) return;
    let remoteAudioCount = 0;
    let unmutedRemoteCount = 0;
    let playingRemoteCount = 0;
    let pausedRemoteCount = 0;
    const muted = speakerMutedRef.current;

    for (const participant of room.remoteParticipants.values()) {
      for (const pub of participant.audioTrackPublications.values()) {
        if (pub.kind !== Track.Kind.Audio) continue;
        const track = pub.track;
        if (!track || !pub.isSubscribed) continue;
        remoteAudioCount += 1;
        if (pub.isMuted) continue;
        unmutedRemoteCount += 1;
        const sid = pub.trackSid || track.sid || `${participant.identity}-${pub.source}`;
        const entry = attachedRef.current.get(sid);
        const isPaused = !entry || entry.el.paused || entry.el.ended;
        if (isPaused) {
          pausedRemoteCount += 1;
        } else {
          blockedSidsRef.current.delete(sid);
          playingRemoteCount += 1;
        }
      }
    }

    const autoplayBlocked =
      !muted &&
      (!room.canPlaybackAudio ||
        blockedSidsRef.current.size > 0 ||
        (pausedRemoteCount > 0 && unmutedRemoteCount > 0));

    onStatusRef.current?.({
      remoteAudioCount,
      unmutedRemoteCount,
      playingRemoteCount,
      pausedRemoteCount,
      autoplayBlocked,
    });
  }, [room]);

  const unlockPlaybackNow = useCallback(
    (forceUnmuted = null) => {
      if (!room) return;
      const muted = forceUnmuted !== null ? forceUnmuted : speakerMutedRef.current;
      if (forceUnmuted !== null) {
        speakerMutedRef.current = forceUnmuted;
      }
      if (!muted) {
        try {
          const startPromise = room.startAudio();
          if (startPromise && typeof startPromise.then === 'function') {
            startPromise
              .then(() => computeAndEmitStatus())
              .catch(() => {});
          }
        } catch {
          // Ignore startAudio errors cleanly.
        }
      }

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
        }
      }

      for (const [sid, { el, track }] of attachedRef.current.entries()) {
        el.muted = muted;
        el.volume = muted ? 0 : 1;
        try {
          track.setVolume(muted ? 0 : 1);
        } catch {
          // Ignore volume errors cleanly.
        }
        if (!muted) {
          try {
            const p = el.play();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                blockedSidsRef.current.delete(sid);
                computeAndEmitStatus();
              }).catch(() => {
                blockedSidsRef.current.add(sid);
                computeAndEmitStatus();
              });
            }
          } catch {
            blockedSidsRef.current.add(sid);
          }
        }
      }

      computeAndEmitStatus();
    },
    [room, computeAndEmitStatus]
  );

  // Also trigger playback synchronously whenever a passive gesture happens and audio is paused.
  const unlockIfPausedNow = useCallback(() => {
    if (speakerMutedRef.current) return;
    let needsUnlock = !room?.canPlaybackAudio || blockedSidsRef.current.size > 0;
    if (!needsUnlock) {
      for (const { el } of attachedRef.current.values()) {
        if (el.paused || el.muted) {
          needsUnlock = true;
          break;
        }
      }
    }
    if (needsUnlock) {
      unlockPlaybackNow(false);
    }
  }, [room, unlockPlaybackNow]);

  useEffect(() => {
    if (!unlockRef) return undefined;
    unlockRef.current = {
      unlock: unlockPlaybackNow,
      unlockIfPaused: unlockIfPausedNow,
    };
    return () => {
      unlockRef.current = null;
    };
  }, [unlockRef, unlockPlaybackNow, unlockIfPausedNow]);

  useEffect(() => {
    if (!room || !containerRef.current) return undefined;
    const container = containerRef.current;
    let disposed = false;

    const detachEntry = (sid, entry) => {
      if (entry.cleanup) {
        entry.cleanup();
      }
      try {
        entry.track.detach(entry.el);
      } catch {
        // Ignore detach cleanup errors cleanly.
      }
      entry.el.remove();
      attachedRef.current.delete(sid);
      blockedSidsRef.current.delete(sid);
    };

    const syncTracks = () => {
      if (disposed) return;
      const activeSids = new Set();
      const muted = speakerMutedRef.current;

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

          const sid = pub.trackSid || track.sid || `${participant.identity}-${pub.source}`;
          activeSids.add(sid);

          let entry = attachedRef.current.get(sid);
          if (!entry || entry.track !== track) {
            if (entry) {
              detachEntry(sid, entry);
            }
            const el = document.createElement('audio');
            el.autoplay = true;
            el.playsInline = true;
            el.setAttribute('playsinline', '');
            el.setAttribute('webkit-playsinline', '');
            el.setAttribute('data-participant', participant.identity);
            el.muted = muted;
            el.volume = muted ? 0 : 1;
            container.appendChild(el);
            track.attach(el);
            // Re-assert mute/volume AFTER attach() because attachToElement writes el.muted.
            el.muted = muted;
            el.volume = muted ? 0 : 1;
            try {
              track.setVolume(muted ? 0 : 1);
            } catch {
              // Ignore volume errors cleanly.
            }

            const handlePlaying = () => {
              blockedSidsRef.current.delete(sid);
              if (!disposed) computeAndEmitStatus();
            };
            const handlePause = () => {
              if (!disposed) computeAndEmitStatus();
            };
            el.addEventListener('playing', handlePlaying);
            el.addEventListener('pause', handlePause);
            el.addEventListener('ended', handlePause);

            entry = {
              el,
              track,
              cleanup: () => {
                el.removeEventListener('playing', handlePlaying);
                el.removeEventListener('pause', handlePause);
                el.removeEventListener('ended', handlePause);
              },
            };
            attachedRef.current.set(sid, entry);
          } else {
            entry.el.muted = muted;
            entry.el.volume = muted ? 0 : 1;
            try {
              entry.track.setVolume(muted ? 0 : 1);
            } catch {
              // Ignore volume errors cleanly.
            }
          }

          if (!muted && !pub.isMuted && entry.el.paused) {
            try {
              const playPromise = entry.el.play();
              if (playPromise && typeof playPromise.then === 'function') {
                playPromise
                  .then(() => {
                    blockedSidsRef.current.delete(sid);
                    if (!disposed) computeAndEmitStatus();
                  })
                  .catch(() => {
                    blockedSidsRef.current.add(sid);
                    if (!disposed) computeAndEmitStatus();
                  });
              }
            } catch {
              blockedSidsRef.current.add(sid);
            }
          }
        }
      }

      for (const [sid, entry] of Array.from(attachedRef.current.entries())) {
        if (!activeSids.has(sid)) {
          detachEntry(sid, entry);
        }
      }

      computeAndEmitStatus();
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
      RoomEvent.ActiveSpeakersChanged,
    ];
    events.forEach((ev) => room.on(ev, syncTracks));
    syncTracks();
    const reconcileTimer = setInterval(syncTracks, 1500);

    return () => {
      disposed = true;
      clearInterval(reconcileTimer);
      events.forEach((ev) => room.off(ev, syncTracks));
      for (const [sid, entry] of Array.from(attachedRef.current.entries())) {
        detachEntry(sid, entry);
      }
    };
  }, [room, speakerMuted, computeAndEmitStatus]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        width: '1px',
        height: '1px',
        opacity: 0.001,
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
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [raisedHands, setRaisedHands] = useState({});
  const [reactions, setReactions] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mediaError, setMediaError] = useState(initialDeviceError);
  const [audioStatus, setAudioStatus] = useState({
    remoteAudioCount: 0,
    unmutedRemoteCount: 0,
    playingRemoteCount: 0,
    pausedRemoteCount: 0,
    autoplayBlocked: false,
  });
  const [audioSettingsOpen, setAudioSettingsOpen] = useState(false);
  const [micDevices, setMicDevices] = useState([]);
  const [speakerDevices, setSpeakerDevices] = useState([]);
  const [activeMicId, setActiveMicId] = useState('');
  const [activeSpeakerId, setActiveSpeakerId] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [localMicOsMuted, setLocalMicOsMuted] = useState(false);

  const rootRef = useRef(null);
  const chatEndRef = useRef(null);
  const lastSeenMsgCountRef = useRef(0);
  const autoMediaStartedRef = useRef(false);
  const audioUnlockRef = useRef(null);

  const enableLocalMic = useCallback(async () => {
    if (!localParticipant) return null;
    try {
      return await localParticipant.setMicrophoneEnabled(true, MIC_CONSTRAINTS);
    } catch {
      // Fallback for strict mobile/headset drivers that reject custom constraints.
      return localParticipant.setMicrophoneEnabled(true);
    }
  }, [localParticipant]);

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
          const pub = await enableLocalMic();
          const mst = pub?.track?.mediaStreamTrack;
          if (mst?.readyState === 'ended') {
            errors.push('Microphone stream ended. Check your headset or OS microphone settings.');
          }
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
  }, [connectionState, localParticipant, initialMicOn, initialVideoOn, enableLocalMic]);

  // Monitor published local mic track for real energy level and OS/hardware mute state.
  useEffect(() => {
    if (!isMicrophoneEnabled || !localParticipant) {
      setMicLevel(0);
      setLocalMicOsMuted(false);
      return undefined;
    }
    const pub = localParticipant.getTrackPublication(Track.Source.Microphone);
    const mst = pub?.track?.mediaStreamTrack;
    if (!mst) return undefined;

    setLocalMicOsMuted(Boolean(mst.muted));
    const onMute = () => setLocalMicOsMuted(true);
    const onUnmute = () => setLocalMicOsMuted(false);
    const onEnded = () => {
      setLocalMicOsMuted(false);
      setMediaError('Microphone stream ended. Check your headset or OS microphone settings.');
    };
    mst.addEventListener('mute', onMute);
    mst.addEventListener('unmute', onUnmute);
    mst.addEventListener('ended', onEnded);

    let rafId = 0;
    let ctx = null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(new MediaStream([mst]));
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        let lastEmit = 0;
        const sample = (now) => {
          if (now - lastEmit > 90) {
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i += 1) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            setMicLevel(Math.min(100, Math.round(rms * 280)));
            lastEmit = now;
          }
          rafId = requestAnimationFrame(sample);
        };
        rafId = requestAnimationFrame(sample);
      }
    } catch {
      // Ignore AudioContext analyser errors cleanly on restricted browsers.
    }

    return () => {
      mst.removeEventListener('mute', onMute);
      mst.removeEventListener('unmute', onUnmute);
      mst.removeEventListener('ended', onEnded);
      if (rafId) cancelAnimationFrame(rafId);
      if (ctx) {
        ctx.close().catch(() => {});
      }
      setMicLevel(0);
    };
  }, [isMicrophoneEnabled, localParticipant]);

  // Enumerate mic & speaker devices whenever audio settings open or mic turns on.
  const refreshAudioDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setMicDevices(devices.filter((d) => d.kind === 'audioinput'));
      setSpeakerDevices(devices.filter((d) => d.kind === 'audiooutput'));
      if (room) {
        setActiveMicId(room.getActiveDevice('audioinput') || '');
        setActiveSpeakerId(room.getActiveDevice('audiooutput') || '');
      }
    } catch {
      // Ignore enumerateDevices errors cleanly.
    }
  }, [room]);

  useEffect(() => {
    if (audioSettingsOpen) {
      refreshAudioDevices();
    }
  }, [audioSettingsOpen, refreshAudioDevices]);

  // Synchronously unlock audio playback inside the browser user-gesture event turn.
  const ensureAudioPlayback = useCallback(() => {
    audioUnlockRef.current?.unlockIfPaused?.();
  }, []);

  const handleManualUnlockAudio = useCallback(() => {
    setSpeakerMuted(false);
    audioUnlockRef.current?.unlock?.(false);
    startAudio().catch(() => {});
  }, [startAudio]);

  const handleSwitchMic = async (deviceId) => {
    if (!room || !deviceId) return;
    setMediaError('');
    try {
      await room.switchActiveDevice('audioinput', deviceId);
      setActiveMicId(deviceId);
    } catch (err) {
      setMediaError(`Could not switch microphone: ${err?.message || 'device unavailable'}`);
    }
  };

  const handleSwitchSpeaker = async (deviceId) => {
    if (!room || !deviceId) return;
    setMediaError('');
    try {
      await room.switchActiveDevice('audiooutput', deviceId);
      setActiveSpeakerId(deviceId);
      audioUnlockRef.current?.unlock?.(false);
    } catch (err) {
      setMediaError(`Could not switch speaker: ${err?.message || 'unsupported on this browser'}`);
    }
  };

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
    // Unlock remote `<audio>` synchronously inside this click gesture BEFORE awaiting getUserMedia.
    audioUnlockRef.current?.unlockIfPaused?.();
    try {
      const nextEnabled = !isMicrophoneEnabled;
      const pub = nextEnabled
        ? await enableLocalMic()
        : await localParticipant?.setMicrophoneEnabled(false);
      if (nextEnabled) {
        const trackState = pub?.track?.mediaStreamTrack?.readyState;
        if (trackState === 'ended') {
          setMediaError('Microphone stream ended. Check your headset or OS microphone settings.');
        }
      }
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

  const audioBlocked = !speakerMuted && (!canPlayAudio || audioStatus.autoplayBlocked);

  return (
    <div
      ref={rootRef}
      className={styles.lkRoot}
      onPointerDownCapture={ensureAudioPlayback}
      onClickCapture={ensureAudioPlayback}
    >
      <LiveAudioEngine
        speakerMuted={speakerMuted}
        unlockRef={audioUnlockRef}
        onStatus={setAudioStatus}
      />

      {/* Top Zoom Header */}
      <header className={styles.zoomHeader}>
        <div className={styles.zoomHeaderLeft}>
          <Link href="/" className={styles.zoomBackBtn} aria-label="Home">
            <ArrowLeft size={16} aria-hidden="true" />
            <span className={styles.zoomBackLabel}>Home</span>
          </Link>
          <h1 className={styles.zoomTitle}>{webinar.title}</h1>
          <span className={styles.timerChip}>{formatElapsed(elapsedSec)}</span>
        </div>

        <div className={styles.zoomHeaderRight}>
          <span
            className={`${styles.connChip} ${!isConnected ? styles.connChipWarn : ''}`}
          >
            <span className={styles.connDot} aria-hidden="true" />
            {isConnected ? 'Connected' : String(connectionState)}
          </span>
          {isConnected && audioBlocked && (
            <button
              type="button"
              onClick={handleManualUnlockAudio}
              className={`${styles.connChip} ${styles.connChipWarn} ${styles.connChipBtn}`}
              title="Tap to enable live speaker playback"
            >
              <SpeakerSlash size={13} aria-hidden="true" />
              <span>Tap for audio</span>
            </button>
          )}
          {isConnected && !audioBlocked && audioStatus.unmutedRemoteCount > 0 && !speakerMuted && (
            <button
              type="button"
              onClick={() => setAudioSettingsOpen((v) => !v)}
              className={`${styles.connChip} ${styles.connChipBtn}`}
              title={`${audioStatus.playingRemoteCount} of ${audioStatus.unmutedRemoteCount} remote audio stream(s) playing`}
            >
              <SpeakerHigh size={13} aria-hidden="true" />
              <span>{audioStatus.unmutedRemoteCount} live</span>
            </button>
          )}
          <span className={styles.zoomNotice}>30d+ historical charts · Education only</span>
          <button
            type="button"
            className={styles.headerIconBtn}
            onClick={() => setAudioSettingsOpen((v) => !v)}
            title="Audio devices & mic test"
            aria-label="Audio devices and microphone test"
          >
            <SlidersHorizontal size={16} />
          </button>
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
          {audioBlocked && (
            <button
              type="button"
              onClick={handleManualUnlockAudio}
              className={styles.enableAudioBanner}
            >
              <SpeakerHigh size={16} weight="fill" aria-hidden="true" />
              <span>Sound is paused by your browser — tap here to hear live audio</span>
            </button>
          )}

          {isConnected && isMicrophoneEnabled && localMicOsMuted && !mediaError && (
            <div className={styles.micOffBanner} role="alert">
              <MicrophoneSlash size={15} aria-hidden="true" />
              <span>Your microphone appears muted by your headset or system settings.</span>
            </div>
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

      {audioSettingsOpen && (
        <div className={styles.audioSettingsPopover} role="dialog" aria-label="Audio settings">
          <div className={styles.audioSettingsHeader}>
            <span>Audio Settings</span>
            <button
              type="button"
              className={styles.panelCloseBtn}
              onClick={() => setAudioSettingsOpen(false)}
              aria-label="Close audio settings"
            >
              <X size={14} />
            </button>
          </div>

          <div className={styles.audioSettingsRow}>
            <span className={styles.audioSettingsLabel}>
              Mic input level {isMicrophoneEnabled ? '' : '(muted)'}
            </span>
            <div className={styles.micMeterTrack} aria-hidden="true">
              <div
                className={styles.micMeterFill}
                style={{ width: `${isMicrophoneEnabled ? micLevel : 0}%` }}
              />
            </div>
            {isMicrophoneEnabled && localMicOsMuted && (
              <span className={styles.audioWarnNote}>Muted by headset or OS</span>
            )}
          </div>

          {micDevices.length > 0 && (
            <label htmlFor="audio-mic-select" className={styles.audioSettingsRow}>
              <span className={styles.audioSettingsLabel}>Microphone</span>
              <select
                id="audio-mic-select"
                name="audioMic"
                className={styles.audioSelect}
                value={activeMicId}
                onChange={(e) => handleSwitchMic(e.target.value)}
              >
                {micDevices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Microphone ${idx + 1}`}
                  </option>
                ))}
              </select>
            </label>
          )}

          {speakerDevices.length > 0 && (
            <label htmlFor="audio-speaker-select" className={styles.audioSettingsRow}>
              <span className={styles.audioSettingsLabel}>Speaker</span>
              <select
                id="audio-speaker-select"
                name="audioSpeaker"
                className={styles.audioSelect}
                value={activeSpeakerId}
                onChange={(e) => handleSwitchSpeaker(e.target.value)}
              >
                {speakerDevices.map((d, idx) => (
                  <option key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Speaker ${idx + 1}`}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className={styles.audioStatusLine}>
            <span>
              Incoming audio:{' '}
              {speakerMuted
                ? 'Muted locally'
                : audioStatus.unmutedRemoteCount === 0
                ? 'No remote speaker unmuted'
                : `${audioStatus.playingRemoteCount}/${audioStatus.unmutedRemoteCount} playing`}
            </span>
            {(speakerMuted || audioBlocked) && (
              <button
                type="button"
                className={styles.audioEnableSmallBtn}
                onClick={handleManualUnlockAudio}
              >
                Enable audio
              </button>
            )}
          </div>
        </div>
      )}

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
                audioUnlockRef.current?.unlock?.(false);
                startAudio().catch(() => {});
              } else {
                audioUnlockRef.current?.unlock?.(true);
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
            <span className={styles.labelDesktop}>
              {isCameraEnabled ? 'Hide Video' : 'Show Video'}
            </span>
            <span className={styles.labelMobile}>Video</span>
          </button>

          {isHost && (
            <button
              type="button"
              className={`${styles.dockBtn} ${styles.dockDesktopOnly} ${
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
            className={`${styles.dockBtn} ${styles.dockDesktopOnly} ${
              myHandRaised ? styles.dockBtnHandActive : ''
            }`}
            onClick={toggleRaiseHand}
          >
            <Hand size={19} weight={myHandRaised ? 'fill' : 'regular'} />
            <span>{myHandRaised ? 'Lower' : 'Hand'}</span>
          </button>

          <div className={`${styles.reactionWrap} ${styles.dockDesktopOnly}`}>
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
            onClick={() => {
              setMoreMenuOpen(false);
              openPanelTab('participants');
            }}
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
            onClick={() => {
              setMoreMenuOpen(false);
              openPanelTab('chat');
            }}
          >
            <ChatCircleDots size={19} />
            {unreadCount > 0 && <span className={styles.dockUnreadDot} aria-hidden="true" />}
            <span>Chat</span>
          </button>

          <div className={`${styles.moreWrap} ${styles.dockMobileOnly}`}>
            {moreMenuOpen && (
              <div className={styles.moreSheet} role="menu" aria-label="More meeting controls">
                <div className={styles.moreEmojiRow}>
                  {REACTION_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      className={styles.reactionOption}
                      onClick={() => {
                        publishReaction(emoji);
                        setMoreMenuOpen(false);
                      }}
                      aria-label={`React with ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                <div className={styles.moreActionsGrid}>
                  <button
                    type="button"
                    className={`${styles.moreActionBtn} ${
                      myHandRaised ? styles.dockBtnHandActive : ''
                    }`}
                    onClick={() => {
                      toggleRaiseHand();
                      setMoreMenuOpen(false);
                    }}
                  >
                    <Hand size={17} weight={myHandRaised ? 'fill' : 'regular'} />
                    <span>{myHandRaised ? 'Lower hand' : 'Raise hand'}</span>
                  </button>

                  <button
                    type="button"
                    className={styles.moreActionBtn}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      setAudioSettingsOpen(true);
                    }}
                  >
                    <SlidersHorizontal size={17} />
                    <span>Audio devices</span>
                  </button>

                  {isHost && (
                    <button
                      type="button"
                      className={`${styles.moreActionBtn} ${
                        isScreenShareEnabled ? styles.dockBtnShareActive : ''
                      }`}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        toggleScreenShare();
                      }}
                    >
                      <MonitorPlay size={17} />
                      <span>{isScreenShareEnabled ? 'Stop share' : 'Share screen'}</span>
                    </button>
                  )}

                  {isHost && (
                    <button
                      type="button"
                      className={`${styles.moreActionBtn} ${styles.moreActionDanger}`}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        onEndAll();
                      }}
                      disabled={endingWebinar}
                    >
                      <PhoneDisconnect size={17} weight="fill" />
                      <span>{endingWebinar ? 'Ending…' : 'End for all'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
            <button
              type="button"
              className={`${styles.dockBtn} ${
                moreMenuOpen || myHandRaised || isScreenShareEnabled ? styles.dockBtnActive : ''
              }`}
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-expanded={moreMenuOpen}
              aria-label="More controls"
            >
              <DotsThree size={21} weight="bold" />
              <span>More</span>
            </button>
          </div>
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
export default function WebinarRoomClient({
  slug,
  initialWebinar = null,
  initialUpcoming = [],
  initialError = '',
}) {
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
      // Snapshot pre-join mic/camera choices strictly against the verified join role
      // so viewers never accidentally auto-publish unless they explicitly toggled ON.
      const verifiedIsHost = res.role === 'host';
      setRoomSession({
        ...res,
        initialMicOn: joinMicOn !== null ? joinMicOn : verifiedIsHost,
        initialVideoOn: joinVideoOn !== null ? joinVideoOn : verifiedIsHost,
      });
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
          name: 'LearnNEarn',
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
      <div className={lobby.lobbyPage}>
        <TopBar />
        <main id="main-content" className={styles.setupStage}>
          <div className={styles.setupCard}>
            <h1 className={styles.h1}>Webinar unavailable</h1>
            <p className={styles.desc}>{loadError || 'This webinar could not be found.'}</p>
            <Link href="/events" className={styles.primaryBtn} style={{ maxWidth: '240px' }}>
              Browse Live Events
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const needsPayment = !webinar.isFree && !webinar.isRegistered && !webinar.isHost;
  const effectiveJoinMicOn = joinMicOn !== null ? joinMicOn : Boolean(webinar.isHost);
  const effectiveJoinVideoOn = joinVideoOn !== null ? joinVideoOn : Boolean(webinar.isHost);
  const isInLiveRoom = Boolean(
    roomSession?.configured && roomSession?.token && roomSession?.serverUrl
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
          options={LIVEKIT_OPTIONS}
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
            initialMicOn={Boolean(roomSession.initialMicOn)}
            initialVideoOn={Boolean(roomSession.initialVideoOn)}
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

  const host = webinar.host || {};
  const hostName = host.name || 'LearnNEarn Mentor';
  const hostInitials = getInitials(hostName);
  const hostExp = Number(host.tradingExperienceYears || 0);
  const hostRatingAvg = Number(host.ratingAvg || 0);
  const hostRatingCount = Number(host.ratingCount || 0);
  const hostSpecs = Array.isArray(host.specialisations) ? host.specialisations.slice(0, 5) : [];
  const hostLangs = Array.isArray(host.languages) ? host.languages.filter(Boolean) : [];
  const mentorProfileHref = host.educatorProfileId
    ? `/educators/${encodeURIComponent(host.educatorProfileId)}`
    : null;
  const moreSessions = (Array.isArray(initialUpcoming) ? initialUpcoming : [])
    .filter((item) => item?.slug && item.slug !== slug && item.id !== webinar.id)
    .slice(0, 2);

  const heroCtaLabel = isEnded
    ? 'Browse live events'
    : webinar.isHost
    ? 'Enter as Host'
    : needsPayment
    ? `Reserve seat · ₹${Number(webinar.priceInr).toLocaleString('en-IN')}`
    : isLiveNow
    ? 'Join live now'
    : 'Reserve free seat';

  function scrollToRegisterCard() {
    const el = document.getElementById('register-card');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (!needsPayment && !isEnded) {
      setTimeout(() => {
        const input = document.getElementById('webinar-display-name');
        if (input && typeof input.focus === 'function') {
          input.focus({ preventScroll: true });
        }
      }, 420);
    }
  }

  return (
    <div className={`${lobby.lobbyPage} ${!isEnded && !roomSession ? lobby.lobbyPageWithBar : ''}`}>
      <TopBar />

      {roomSession ? (
        <main id="main-content" className={styles.setupStage}>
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
              Back to Event Page
            </button>
          </div>
        </main>
      ) : (
        <>
          {/* Band 1: Full-Bleed Deep Plum Hero */}
          <section className={lobby.hero}>
            <div className={lobby.heroGridOverlay} aria-hidden="true" />
            <div className={`${lobby.wrap} ${lobby.heroInner}`}>
              <nav aria-label="Breadcrumb" className={lobby.breadcrumb}>
                <Link href="/events" className={lobby.crumbLink}>
                  <ArrowLeft size={14} weight="bold" aria-hidden="true" />
                  <span>Events</span>
                </Link>
                <CaretRight size={12} className={lobby.crumbSep} aria-hidden="true" />
                <span className={lobby.crumbCurrent}>{webinar.title}</span>
              </nav>

              <div className={lobby.heroGrid}>
                <div className={lobby.heroContent}>
                  <div className={lobby.badgeRow}>
                    <span className={lobby.badgeMode}>
                      <Broadcast size={12} weight="fill" aria-hidden="true" />
                      ONLINE
                    </span>
                    <span className={lobby.badgeTopic}>{webinar.topicTag}</span>
                    {isLiveNow && !isEnded ? (
                      <span className={lobby.badgeLive}>
                        <span className={lobby.liveDot} aria-hidden="true" />
                        LIVE NOW
                      </span>
                    ) : isEnded ? (
                      <span className={lobby.badgeEnded}>ENDED</span>
                    ) : (
                      <span className={webinar.isFree ? lobby.badgeFree : lobby.badgePaid}>
                        {webinar.isFree
                          ? 'FREE EVENT'
                          : `₹${Number(webinar.priceInr).toLocaleString('en-IN')}`}
                      </span>
                    )}
                  </div>

                  <h1 className={lobby.heroTitle}>{webinar.title}</h1>

                  <div className={lobby.heroPills}>
                    <span className={lobby.heroPill} suppressHydrationWarning>
                      <CalendarBlank size={16} className={lobby.heroPillIcon} aria-hidden="true" />
                      {formatEventDateShort(webinar.startsAt)}
                    </span>
                    <span className={lobby.heroPill} suppressHydrationWarning>
                      <Clock size={16} className={lobby.heroPillIcon} aria-hidden="true" />
                      {formatEventTimeRange(webinar.startsAt, webinar.endsAt)}
                    </span>
                    <span className={lobby.heroPill}>
                      <Globe size={16} className={lobby.heroPillIcon} aria-hidden="true" />
                      {webinar.durationMin} mins · Browser Room
                    </span>
                  </div>

                  <div className={lobby.heroActions}>
                    {isEnded ? (
                      <Link href="/events" className={lobby.heroPrimaryBtn}>
                        <span>{heroCtaLabel}</span>
                        <ArrowRight size={16} weight="bold" aria-hidden="true" />
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={scrollToRegisterCard}
                        className={lobby.heroPrimaryBtn}
                      >
                        <span>{heroCtaLabel}</span>
                        <ArrowRight size={16} weight="bold" aria-hidden="true" />
                      </button>
                    )}

                    {webinar.isHost && !isEnded && (
                      <button
                        type="button"
                        onClick={handleEndWebinar}
                        disabled={endingWebinar}
                        className={lobby.heroEndBtn}
                      >
                        {endingWebinar ? 'Ending…' : 'End Webinar for All'}
                      </button>
                    )}
                  </div>
                </div>

                <div className={lobby.heroMediaFrame}>
                  {webinar.coverImageUrl ? (
                    <img
                      src={webinar.coverImageUrl}
                      alt={webinar.title}
                      className={lobby.heroMediaImg}
                    />
                  ) : (
                    <div className={lobby.heroMediaFallback} aria-hidden="true">
                      <Broadcast size={48} weight="duotone" />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Band 2: Asymmetric Editorial Body + Sticky Sidebar */}
          <main id="main-content" className={lobby.bodyMain}>
            <div className={`${lobby.wrap} ${lobby.contentGrid}`}>
              <div className={lobby.leftCol}>
                {/* About */}
                <section className={lobby.sectionBlock} aria-labelledby="about-event-heading">
                  <h2 id="about-event-heading" className={lobby.sectionTitle}>
                    About this session
                  </h2>
                  <div className={lobby.proseCard}>
                    <p className={lobby.aboutText}>{webinar.description}</p>

                    <div className={lobby.includedGrid}>
                      <div className={lobby.includedTile}>
                        <span className={lobby.includedIcon} aria-hidden="true">
                          <MonitorPlay size={18} weight="duotone" />
                        </span>
                        <h3 className={lobby.includedTitle}>Live in your browser</h3>
                        <p className={lobby.includedDesc}>
                          Join directly with audio, video, and mentor screen share — no installs needed.
                        </p>
                      </div>
                      <div className={lobby.includedTile}>
                        <span className={lobby.includedIcon} aria-hidden="true">
                          <ChatCircleDots size={18} weight="duotone" />
                        </span>
                        <h3 className={lobby.includedTitle}>Two-way Q&amp;A</h3>
                        <p className={lobby.includedDesc}>
                          Ask questions in chat, raise your hand, and speak live with the host.
                        </p>
                      </div>
                      <div className={lobby.includedTile}>
                        <span className={lobby.includedIcon} aria-hidden="true">
                          <ShieldCheck size={18} weight="duotone" />
                        </span>
                        <h3 className={lobby.includedTitle}>30d+ historical only</h3>
                        <p className={lobby.includedDesc}>
                          Chart drills and review strictly on past market data with zero live tips.
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Mentor */}
                <section className={lobby.sectionBlock} aria-labelledby="mentor-heading">
                  <h2 id="mentor-heading" className={lobby.sectionTitle}>
                    Meet your mentor
                  </h2>
                  <p className={lobby.sectionSub}>
                    Learn directly from a verified practitioner hosting this session.
                  </p>

                  <div className={lobby.mentorCard}>
                    <div className={lobby.mentorTop}>
                      <div className={lobby.mentorIdentity}>
                        <div className={lobby.mentorAvatar} aria-hidden="true">
                          {host.photoUrl ? (
                            <img src={host.photoUrl} alt={hostName} className={lobby.mentorAvatarImg} />
                          ) : (
                            hostInitials
                          )}
                        </div>
                        <div>
                          <div className={lobby.mentorNameRow}>
                            <h3 className={lobby.mentorName}>{hostName}</h3>
                            {host.verified && (
                              <span className={lobby.mentorVerifiedPill}>
                                <SealCheck size={12} weight="fill" aria-hidden="true" />
                                Verified
                              </span>
                            )}
                            {host.sebiRegistered && (
                              <span className={lobby.mentorSebiPill}>SEBI Reg.</span>
                            )}
                          </div>
                          {host.headline && <p className={lobby.mentorHeadline}>{host.headline}</p>}
                          {host.city && (
                            <span className={lobby.mentorCity}>
                              <MapPin size={12} weight="fill" aria-hidden="true" />
                              {host.city}
                            </span>
                          )}
                        </div>
                      </div>

                      {mentorProfileHref && (
                        <Link href={mentorProfileHref} className={lobby.mentorProfileBtn}>
                          <span>View profile</span>
                          <ArrowRight size={14} weight="bold" aria-hidden="true" />
                        </Link>
                      )}
                    </div>

                    <div className={lobby.mentorStats}>
                      <div className={lobby.mentorStat}>
                        <span className={lobby.mentorStatVal}>
                          {hostExp > 0 ? `${hostExp}+ yrs` : 'Active'}
                        </span>
                        <span className={lobby.mentorStatLabel}>Experience</span>
                      </div>
                      <div className={lobby.mentorStat}>
                        <span className={lobby.mentorStatVal}>
                          {hostRatingCount > 0 ? (
                            <>
                              <Star size={14} weight="fill" color="#d97706" aria-hidden="true" />
                              {hostRatingAvg.toFixed(1)}
                            </>
                          ) : (
                            'Mentor'
                          )}
                        </span>
                        <span className={lobby.mentorStatLabel}>
                          {hostRatingCount > 0 ? `${hostRatingCount} reviews` : 'Verified host'}
                        </span>
                      </div>
                      <div className={lobby.mentorStat}>
                        <span className={lobby.mentorStatVal}>
                          {host.coursesCount > 0 ? host.coursesCount : host.webinarsCount || 1}
                        </span>
                        <span className={lobby.mentorStatLabel}>
                          {host.coursesCount > 0 ? 'Courses' : 'Webinars'}
                        </span>
                      </div>
                    </div>

                    {host.biography && <p className={lobby.mentorBio}>{host.biography}</p>}

                    {hostSpecs.length > 0 && (
                      <div className={lobby.mentorTags}>
                        {hostSpecs.map((spec) => (
                          <span key={spec} className={lobby.mentorTag}>
                            {spec}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* More Upcoming Sessions */}
                {moreSessions.length > 0 && (
                  <section className={lobby.sectionBlock} aria-labelledby="more-events-heading">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      <h2 id="more-events-heading" className={lobby.sectionTitle}>
                        More upcoming sessions
                      </h2>
                      <Link
                        href="/events"
                        style={{
                          fontSize: '0.88rem',
                          fontWeight: 700,
                          color: 'var(--color-primary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                      >
                        <span>View all events</span>
                        <ArrowRight size={14} weight="bold" aria-hidden="true" />
                      </Link>
                    </div>

                    <div className={lobby.moreGrid}>
                      {moreSessions.map((item) => (
                        <Link
                          key={item.id}
                          href={`/webinars/${encodeURIComponent(item.slug)}`}
                          className={lobby.moreCard}
                        >
                          <div className={lobby.moreMedia}>
                            {item.coverImageUrl ? (
                              <img
                                src={item.coverImageUrl}
                                alt={item.title}
                                className={lobby.moreImg}
                                loading="lazy"
                              />
                            ) : null}
                            <span className={lobby.morePrice}>
                              {item.isFree ? 'FREE' : `₹${Number(item.priceInr).toLocaleString('en-IN')}`}
                            </span>
                          </div>
                          <div className={lobby.moreBody}>
                            <span className={lobby.moreDate} suppressHydrationWarning>
                              {formatEventDateShort(item.startsAt)}
                            </span>
                            <h3 className={lobby.moreTitle}>{item.title}</h3>
                            <span className={lobby.moreHost}>{item.host?.name || 'LearnNEarn Mentor'}</span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {/* Educational Notice */}
                <div className={lobby.noticeBox} role="note">
                  <ShieldCheck size={18} weight="fill" className={lobby.noticeIcon} aria-hidden="true" />
                  <span>
                    <strong>Educational use only:</strong> LearnNEarn live sessions review historical
                    market charts (30+ days delayed) for skill building. Nothing discussed is a buy/sell
                    tip, signal, or personal investment advice.
                  </span>
                </div>
              </div>

              {/* Sticky Right Sidebar (2 stacked cards) */}
              <aside className={lobby.sidebar}>
                {/* Card 1: Session Details */}
                <div className={lobby.sideCard}>
                  <div className={lobby.sideCardPad}>
                    <div className={lobby.sideLabel}>Session details</div>
                    <div className={lobby.detailRows}>
                      <div className={lobby.detailRow}>
                        <span className={lobby.detailIconWell} aria-hidden="true">
                          <CalendarBlank size={18} weight="duotone" />
                        </span>
                        <div className={lobby.detailMeta}>
                          <span className={lobby.detailKey}>Date</span>
                          <span className={lobby.detailVal} suppressHydrationWarning>
                            {formatEventDateFull(webinar.startsAt)}
                          </span>
                        </div>
                      </div>

                      <div className={lobby.detailRow}>
                        <span className={lobby.detailIconWell} aria-hidden="true">
                          <Clock size={18} weight="duotone" />
                        </span>
                        <div className={lobby.detailMeta}>
                          <span className={lobby.detailKey}>Time &amp; duration</span>
                          <span className={lobby.detailVal} suppressHydrationWarning>
                            {formatEventTimeRange(webinar.startsAt, webinar.endsAt)} · {webinar.durationMin}m
                          </span>
                        </div>
                      </div>

                      <div className={lobby.detailRow}>
                        <span className={lobby.detailIconWell} aria-hidden="true">
                          <Broadcast size={18} weight="duotone" />
                        </span>
                        <div className={lobby.detailMeta}>
                          <span className={lobby.detailKey}>Mode</span>
                          <span className={lobby.modeBadge}>ONLINE</span>
                        </div>
                      </div>

                      {(webinar.capacity || webinar.attendeeCount > 0) && (
                        <div className={lobby.detailRow}>
                          <span className={lobby.detailIconWell} aria-hidden="true">
                            <Users size={18} weight="duotone" />
                          </span>
                          <div className={lobby.detailMeta}>
                            <span className={lobby.detailKey}>Registered</span>
                            <span className={lobby.detailVal}>
                              {webinar.capacity
                                ? `${webinar.attendeeCount || 0} / ${webinar.capacity} seats`
                                : `${webinar.attendeeCount} registered`}
                            </span>
                          </div>
                        </div>
                      )}

                      {hostLangs.length > 0 && (
                        <div className={lobby.detailRow}>
                          <span className={lobby.detailIconWell} aria-hidden="true">
                            <Translate size={18} weight="duotone" />
                          </span>
                          <div className={lobby.detailMeta}>
                            <span className={lobby.detailKey}>Language</span>
                            <span className={lobby.detailVal}>{hostLangs.join(', ')}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card 2: Pricing & Registration / Join */}
                <div id="register-card" className={`${lobby.sideCard} ${lobby.registerCardScroll}`}>
                  <div className={lobby.registerAccent} aria-hidden="true" />
                  <div className={lobby.sideCardPad}>
                    <div className={lobby.priceHeader}>
                      <span
                        className={`${lobby.priceDisplay} ${
                          webinar.isFree ? lobby.priceDisplayFree : ''
                        }`}
                      >
                        {webinar.isFree
                          ? 'Free'
                          : `₹${Number(webinar.priceInr).toLocaleString('en-IN')}`}
                      </span>
                      <span className={lobby.statusEyebrow}>
                        {isEnded ? 'Session Closed' : isLiveNow ? 'Happening Now' : 'Upcoming'}
                      </span>
                    </div>

                    <p className={styles.joinSub}>
                      {isEnded
                        ? 'This session is finished and no longer appears in the upcoming feed.'
                        : webinar.isHost
                        ? 'You have Host permissions: camera, mic, screen share, and End Webinar.'
                        : needsPayment
                        ? 'Paid seats receive a private, non-shareable live room link once verified.'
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
                      <Link href="/events" className={styles.primaryBtn}>
                        Browse Upcoming Events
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
                        <div
                          className={styles.prejoinToggles}
                          role="group"
                          aria-label="Audio and video settings before joining"
                        >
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
                        <CheckCircle size={16} color="var(--color-primary)" aria-hidden="true" />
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
                </div>
              </aside>
            </div>
          </main>

          {/* Sleek single-row mobile sticky CTA bar */}
          {!isEnded && (
            <div className={lobby.mobileBar}>
              <div className={lobby.mobileBarPrice}>
                <span className={lobby.mobileBarLabel}>
                  {isLiveNow ? 'Happening now' : 'Live event'}
                </span>
                <span className={lobby.mobileBarVal}>
                  {webinar.isFree ? 'Free' : `₹${Number(webinar.priceInr).toLocaleString('en-IN')}`}
                </span>
              </div>
              <button
                type="button"
                onClick={scrollToRegisterCard}
                className={lobby.mobileBarBtn}
              >
                <span>{webinar.isHost ? 'Enter as Host' : needsPayment ? 'Register' : 'Join live'}</span>
                <ArrowRight size={15} weight="bold" aria-hidden="true" />
              </button>
            </div>
          )}
        </>
      )}

      <Footer />
    </div>
  );
}
