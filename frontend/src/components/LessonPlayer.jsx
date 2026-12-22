'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import LiteYouTubeEmbed from 'react-lite-youtube-embed';
import 'react-lite-youtube-embed/dist/LiteYouTubeEmbed.css';
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  CornersIn,
  CornersOut,
  NotePencil,
  Pause,
  Play,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  WarningCircle,
} from '@phosphor-icons/react';
import styles from './LessonPlayer.module.css';

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function formatClock(sec) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const rem = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/**
 * Reusable Practice Desk Pro video player wrapped in a responsive 16:9 container.
 *
 * - For direct Backblaze B2 `streamUrl` videos: renders a custom-skinned HTML5
 *   player with zero native-bar overlap, single-tap Play/Pause, double-tap & ArrowLeft/Right
 *   ±10s seeking, J/K/L/M/F/0-9 shortcuts, speed menu, hover timestamp scrubber, buffered
 *   progress indicator, volume slider, loading spinner, watermark, and transparent notes.
 * - For free YouTube preview `videoId` lessons: wraps LiteYouTubeEmbed with non-blocking
 *   email watermark, fullscreen wrapper, transparent notes, and keyboard seek/pause commands.
 */
export default function LessonPlayer({
  videoId,
  streamUrl = '',
  title,
  email,
  onIframeAdded,
  startSeconds = 0,
  onTimeUpdate = null,
  noteValue = '',
  onNoteChange = null,
  onSaveNote = null,
  savingNote = false,
  noteSaved = false,
  noteStatusText = '',
  fullWidth = false,
}) {
  const frameRef = useRef(null);
  const nativeVideoRef = useRef(null);
  const scrubberRef = useRef(null);
  const didInitialSeekRef = useRef(false);
  const hideControlsTimerRef = useRef(null);
  const feedbackTimerRef = useRef(null);
  const singleTapTimerRef = useRef(null);
  const initialStartRef = useRef(Math.max(0, Math.floor(Number(startSeconds) || 0)));
  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;
  const latestSecRef = useRef(initialStartRef.current);

  const [iframeActive, setIframeActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteAlpha, setNoteAlpha] = useState(52); // 25..88 % backdrop opacity

  // Custom HTML5 player state (for Backblaze B2 / direct streamUrl)
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialStartRef.current);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverTime, setHoverTime] = useState(null);
  const [hoverPct, setHoverPct] = useState(0);
  const [feedback, setFeedback] = useState(null); // { type: 'play'|'pause'|'back'|'forward'|'volume'|'speed', label: string, key: number }
  const ytPlayingRef = useRef(true);

  const isNative = Boolean(streamUrl);
  const hasNotesFeature = typeof onNoteChange === 'function';
  const hasTimeSync = typeof onTimeUpdate === 'function';

  const paramParts = ['rel=0', 'fs=0'];
  if (hasTimeSync || !isNative) paramParts.push('enablejsapi=1');
  if (initialStartRef.current > 0) paramParts.push(`start=${initialStartRef.current}`);
  const embedParams = paramParts.join('&');

  const flashFeedback = useCallback((type, label = '') => {
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    setFeedback({ type, label, key: Date.now() + Math.random() });
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, 650);
  }, []);

  const revealControls = useCallback(
    (autoHide = true) => {
      setControlsVisible(true);
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
      if (autoHide && !notesOpen && !speedMenuOpen) {
        hideControlsTimerRef.current = window.setTimeout(() => {
          const vid = nativeVideoRef.current;
          if (vid && !vid.paused && !vid.ended) {
            setControlsVisible(false);
          }
        }, 2800);
      }
    },
    [notesOpen, speedMenuOpen]
  );

  const togglePlayPause = useCallback(() => {
    if (isNative) {
      const vid = nativeVideoRef.current;
      if (!vid) return;
      if (vid.paused || vid.ended) {
        if (vid.ended) vid.currentTime = 0;
        vid.play().catch(() => {});
        flashFeedback('play', 'Play');
        revealControls(true);
      } else {
        vid.pause();
        flashFeedback('pause', 'Paused');
        setControlsVisible(true);
        if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
      }
      return;
    }

    const iframe = frameRef.current?.querySelector('iframe');
    if (iframe) {
      const cmd = ytPlayingRef.current ? 'pauseVideo' : 'playVideo';
      ytPlayingRef.current = !ytPlayingRef.current;
      try {
        iframe.contentWindow?.postMessage(
          JSON.stringify({ event: 'command', func: cmd, args: [] }),
          '*'
        );
      } catch {
        // Ignore cross-origin postMessage errors.
      }
      flashFeedback(ytPlayingRef.current ? 'play' : 'pause', ytPlayingRef.current ? 'Play' : 'Paused');
    }
  }, [isNative, flashFeedback, revealControls]);

  const seekBy = useCallback(
    (deltaSec) => {
      if (isNative) {
        const vid = nativeVideoRef.current;
        if (!vid) return;
        const maxDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : duration;
        const rawTarget = (vid.currentTime || 0) + deltaSec;
        const nextSec = maxDur > 0 ? Math.max(0, Math.min(maxDur, rawTarget)) : Math.max(0, rawTarget);
        vid.currentTime = nextSec;
        setCurrentTime(nextSec);
        latestSecRef.current = Math.floor(nextSec);
        onTimeUpdateRef.current?.(Math.floor(nextSec));
        flashFeedback(deltaSec < 0 ? 'back' : 'forward', `${deltaSec > 0 ? '+' : ''}${deltaSec}s`);
        revealControls(true);
        return;
      }

      const iframe = frameRef.current?.querySelector('iframe');
      if (iframe && iframeActive) {
        const nextSec = Math.max(0, latestSecRef.current + deltaSec);
        latestSecRef.current = Math.floor(nextSec);
        try {
          iframe.contentWindow?.postMessage(
            JSON.stringify({ event: 'command', func: 'seekTo', args: [nextSec, true] }),
            '*'
          );
        } catch {
          // Ignore cross-origin postMessage errors.
        }
        flashFeedback(deltaSec < 0 ? 'back' : 'forward', `${deltaSec > 0 ? '+' : ''}${deltaSec}s`);
      }
    },
    [isNative, duration, iframeActive, flashFeedback, revealControls]
  );

  const toggleMute = useCallback(() => {
    const vid = nativeVideoRef.current;
    if (!vid) return;
    if (vid.muted || vid.volume === 0) {
      vid.muted = false;
      if (vid.volume === 0) vid.volume = 0.6;
      setIsMuted(false);
      setVolume(vid.volume);
      flashFeedback('volume', `${Math.round(vid.volume * 100)}%`);
    } else {
      vid.muted = true;
      setIsMuted(true);
      flashFeedback('volume', 'Muted');
    }
    revealControls(true);
  }, [flashFeedback, revealControls]);

  const changeVolume = useCallback(
    (nextVol) => {
      const clamped = Math.max(0, Math.min(1, nextVol));
      const vid = nativeVideoRef.current;
      if (!vid) return;
      vid.volume = clamped;
      vid.muted = clamped === 0;
      setVolume(clamped);
      setIsMuted(clamped === 0);
      flashFeedback('volume', clamped === 0 ? 'Muted' : `${Math.round(clamped * 100)}%`);
      revealControls(true);
    },
    [flashFeedback, revealControls]
  );

  const applySpeed = useCallback(
    (rate) => {
      const vid = nativeVideoRef.current;
      if (vid) vid.playbackRate = rate;
      setPlaybackRate(rate);
      setSpeedMenuOpen(false);
      flashFeedback('speed', `${rate}×`);
      revealControls(true);
    },
    [flashFeedback, revealControls]
  );

  const toggleFullscreen = useCallback(async () => {
    const el = frameRef.current;
    if (!el) return;
    if (isFullscreen) {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
      return;
    }
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        setIsFullscreen(true);
        return;
      }
    } catch {
      // Fall back to full-window CSS overlay when native Fullscreen API is blocked
    }
    setIsFullscreen(true);
  }, [isFullscreen]);

  // Keep local fullscreen flag synced with browser Escape/fullscreenchange
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(frameRef.current && document.fullscreenElement === frameRef.current));
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Cleanup pending timers on unmount
  useEffect(() => {
    return () => {
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
    };
  }, []);

  // Keyboard shortcuts: Space/K play-pause, ArrowLeft/Right ±10s, J/L ±10s, M mute, F fullscreen, ArrowUp/Down volume, 0-9 seek, [/] speed
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (!isNative && !iframeActive) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space' || key === 'k') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'ArrowRight' || key === 'l') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key === 'ArrowLeft' || key === 'j') {
        e.preventDefault();
        seekBy(-10);
      } else if (key === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (isNative && key === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (isNative && e.key === 'ArrowUp') {
        e.preventDefault();
        changeVolume(volume + 0.1);
      } else if (isNative && e.key === 'ArrowDown') {
        e.preventDefault();
        changeVolume(volume - 0.1);
      } else if (isNative && key === ']') {
        const idx = SPEED_OPTIONS.indexOf(playbackRate);
        if (idx >= 0 && idx < SPEED_OPTIONS.length - 1) applySpeed(SPEED_OPTIONS[idx + 1]);
      } else if (isNative && key === '[') {
        const idx = SPEED_OPTIONS.indexOf(playbackRate);
        if (idx > 0) applySpeed(SPEED_OPTIONS[idx - 1]);
      } else if (isNative && /^[0-9]$/.test(e.key) && duration > 0) {
        e.preventDefault();
        const vid = nativeVideoRef.current;
        if (vid) {
          const targetSec = (Number(e.key) / 10) * duration;
          vid.currentTime = targetSec;
          setCurrentTime(targetSec);
          latestSecRef.current = Math.floor(targetSec);
          onTimeUpdateRef.current?.(Math.floor(targetSec));
          flashFeedback('forward', `${Number(e.key) * 10}%`);
          revealControls(true);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isNative,
    iframeActive,
    togglePlayPause,
    seekBy,
    toggleFullscreen,
    toggleMute,
    changeVolume,
    volume,
    playbackRate,
    applySpeed,
    duration,
    flashFeedback,
    revealControls,
  ]);

  // YouTube iframe time sync listener
  useEffect(() => {
    if (isNative || !iframeActive) return undefined;
    const iframe = frameRef.current?.querySelector('iframe');
    if (!iframe) return undefined;

    const sendYtCommand = (payload) => {
      try {
        iframe.contentWindow?.postMessage(JSON.stringify(payload), '*');
      } catch {
        // Ignore transient cross-origin handshake errors cleanly.
      }
    };

    const registerWidget = () => {
      sendYtCommand({ event: 'listening', id: 1, channel: 'widget' });
      sendYtCommand({ event: 'command', func: 'addEventListener', args: ['onStateChange'] });
    };

    const onMessage = (event) => {
      if (
        !String(event.origin || '').includes('youtube') &&
        event.source !== iframe.contentWindow
      ) {
        return;
      }
      if (typeof event.data !== 'string') return;
      let parsed;
      try {
        parsed = JSON.parse(event.data);
      } catch {
        return;
      }
      const info = parsed?.info;
      if (!info || typeof info !== 'object') return;
      if (info.playerState === 1) ytPlayingRef.current = true;
      if (info.playerState === 2 || info.playerState === 0) ytPlayingRef.current = false;
      if (typeof info.currentTime === 'number' && !Number.isNaN(info.currentTime)) {
        const sec = Math.max(0, Math.floor(info.currentTime));
        latestSecRef.current = sec;
        const forceSave = info.playerState === 2 || info.playerState === 0;
        onTimeUpdateRef.current?.(sec, { forceSave, state: info.playerState });
      }
    };

    window.addEventListener('message', onMessage);
    iframe.addEventListener('load', registerWidget);
    registerWidget();
    const pollId = window.setInterval(registerWidget, 4000);

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('message', onMessage);
      iframe.removeEventListener('load', registerWidget);
      if (latestSecRef.current > initialStartRef.current) {
        onTimeUpdateRef.current?.(latestSecRef.current, { forceSave: true });
      }
    };
  }, [isNative, iframeActive]);

  // Scrubber pointer dragging
  const seekFromClientX = useCallback(
    (clientX, commit = false) => {
      const bar = scrubberRef.current;
      const vid = nativeVideoRef.current;
      if (!bar || !vid || duration <= 0) return;
      const rect = bar.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetSec = pct * duration;
      setCurrentTime(targetSec);
      if (commit) {
        vid.currentTime = targetSec;
        latestSecRef.current = Math.floor(targetSec);
        onTimeUpdateRef.current?.(Math.floor(targetSec));
      }
    },
    [duration]
  );

  useEffect(() => {
    if (!isScrubbing) return undefined;
    const onMove = (e) => seekFromClientX(e.clientX, false);
    const onUp = (e) => {
      seekFromClientX(e.clientX, true);
      setIsScrubbing(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isScrubbing, seekFromClientX]);

  // Single-tap toggles Play/Pause immediately on center, or distinguishes double-tap ±10s on left/right edges
  const handleStagePointerClick = (e) => {
    if (!isNative) return;
    if (speedMenuOpen) {
      setSpeedMenuOpen(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;

    if (e.detail >= 2) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      if (relX < 0.35) {
        seekBy(-10);
      } else if (relX > 0.65) {
        seekBy(10);
      } else {
        toggleFullscreen();
      }
      return;
    }

    if (relX < 0.35 || relX > 0.65) {
      if (singleTapTimerRef.current) window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = window.setTimeout(() => {
        singleTapTimerRef.current = null;
        togglePlayPause();
      }, 210);
    } else {
      togglePlayPause();
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div className={`${styles.playerOuter} ${fullWidth ? styles.playerOuterFull : ''}`}>
      <div
        ref={frameRef}
        className={`${styles.playerFrame} ${
          isFullscreen ? styles.playerFrameExpanded : ''
        } ${isNative && !controlsVisible && isPlaying ? styles.hideCursor : ''}`}
        onMouseMove={isNative ? () => revealControls(true) : undefined}
        onMouseLeave={
          isNative && isPlaying && !notesOpen && !speedMenuOpen
            ? () => setControlsVisible(false)
            : undefined
        }
      >
        {isNative ? (
          <>
            <video
              ref={nativeVideoRef}
              src={streamUrl}
              playsInline
              preload="metadata"
              controlsList="nodownload"
              disablePictureInPicture
              className={styles.nativeVideo}
              aria-label={title || 'Lesson video'}
              onLoadedMetadata={(e) => {
                const vid = e.currentTarget;
                if (Number.isFinite(vid.duration)) setDuration(vid.duration);
                vid.playbackRate = playbackRate;
                if (!didInitialSeekRef.current && initialStartRef.current > 0) {
                  didInitialSeekRef.current = true;
                  vid.currentTime = Math.min(
                    initialStartRef.current,
                    Math.max(0, (vid.duration || initialStartRef.current) - 1)
                  );
                }
                setMediaError('');
              }}
              onDurationChange={(e) => {
                if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
              }}
              onProgress={(e) => {
                const vid = e.currentTarget;
                if (vid.buffered && vid.buffered.length > 0) {
                  setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
                }
              }}
              onPlay={() => {
                setIsPlaying(true);
                revealControls(true);
              }}
              onPause={(e) => {
                setIsPlaying(false);
                setControlsVisible(true);
                if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
                const sec = Math.max(0, Math.floor(e.currentTarget.currentTime || 0));
                latestSecRef.current = sec;
                onTimeUpdateRef.current?.(sec, { forceSave: true });
              }}
              onEnded={(e) => {
                setIsPlaying(false);
                setControlsVisible(true);
                const sec = Math.max(0, Math.floor(e.currentTarget.currentTime || 0));
                latestSecRef.current = sec;
                onTimeUpdateRef.current?.(sec, { forceSave: true });
              }}
              onWaiting={() => setIsBuffering(true)}
              onSeeking={() => setIsBuffering(true)}
              onSeeked={() => setIsBuffering(false)}
              onCanPlay={() => setIsBuffering(false)}
              onTimeUpdate={(e) => {
                if (!isScrubbing) {
                  setCurrentTime(e.currentTarget.currentTime || 0);
                }
                const sec = Math.max(0, Math.floor(e.currentTarget.currentTime || 0));
                latestSecRef.current = sec;
                onTimeUpdateRef.current?.(sec);
              }}
              onVolumeChange={(e) => {
                setVolume(e.currentTarget.volume);
                setIsMuted(e.currentTarget.muted || e.currentTarget.volume === 0);
              }}
              onError={() => {
                setIsBuffering(false);
                setMediaError('Video stream could not load or the signed link expired.');
              }}
            />

            {/* Single-tap Play/Pause & double-tap ±10s gesture surface */}
            <div
              className={styles.gestureLayer}
              onClick={handleStagePointerClick}
              role="presentation"
            />

            {/* Big centered play button while paused at start / stopped */}
            {!isPlaying && !isBuffering && !mediaError && !feedback && (
              <button
                type="button"
                className={styles.centerPlayBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlayPause();
                }}
                aria-label="Play video"
              >
                <Play size={34} weight="fill" />
              </button>
            )}

            {/* Buffering spinner */}
            {isBuffering && !mediaError && (
              <div className={styles.bufferingRing} aria-label="Buffering video" />
            )}

            {/* Stream error fallback */}
            {mediaError && (
              <div className={styles.errorStage}>
                <WarningCircle size={32} color="#FCA5A5" />
                <p>{mediaError}</p>
                <button
                  type="button"
                  className={styles.retryBtn}
                  onClick={() => {
                    setMediaError('');
                    const vid = nativeVideoRef.current;
                    if (vid) {
                      vid.load();
                      vid.play().catch(() => {});
                    }
                  }}
                >
                  Retry playback
                </button>
              </div>
            )}

            {/* Custom Practice Desk Pro control dock */}
            <div
              className={`${styles.controlDock} ${
                controlsVisible || !isPlaying || notesOpen || speedMenuOpen
                  ? styles.controlDockVisible
                  : ''
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Scrubber progress track */}
              <div
                ref={scrubberRef}
                role="slider"
                tabIndex={0}
                aria-label="Seek video"
                aria-valuemin={0}
                aria-valuemax={Math.floor(duration)}
                aria-valuenow={Math.floor(currentTime)}
                className={styles.scrubberWrap}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setIsScrubbing(true);
                  seekFromClientX(e.clientX, true);
                }}
                onMouseMove={(e) => {
                  if (duration <= 0) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setHoverPct(pct * 100);
                  setHoverTime(pct * duration);
                }}
                onMouseLeave={() => setHoverTime(null)}
              >
                {hoverTime !== null && (
                  <span
                    className={styles.hoverTooltip}
                    style={{ left: `${hoverPct}%` }}
                  >
                    {formatClock(hoverTime)}
                  </span>
                )}
                <div className={styles.scrubberTrack}>
                  <div
                    className={styles.scrubberBuffered}
                    style={{ width: `${bufferedPct}%` }}
                  />
                  <div
                    className={styles.scrubberProgress}
                    style={{ width: `${progressPct}%` }}
                  >
                    <span className={styles.scrubberThumb} />
                  </div>
                </div>
              </div>

              <div className={styles.controlRow}>
                <div className={styles.controlGroupLeft}>
                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Pause (Space / K)' : 'Play (Space / K)'}
                    title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                  >
                    {isPlaying ? <Pause size={19} weight="fill" /> : <Play size={19} weight="fill" />}
                  </button>

                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => seekBy(-10)}
                    aria-label="Rewind 10 seconds (Arrow Left)"
                    title="Rewind 10s (←)"
                  >
                    <ArrowCounterClockwise size={17} weight="bold" />
                    <span className={styles.skipBadge}>10</span>
                  </button>

                  <button
                    type="button"
                    className={styles.iconBtn}
                    onClick={() => seekBy(10)}
                    aria-label="Forward 10 seconds (Arrow Right)"
                    title="Forward 10s (→)"
                  >
                    <ArrowClockwise size={17} weight="bold" />
                    <span className={styles.skipBadge}>10</span>
                  </button>

                  <div className={styles.volumeWrap}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                      title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                    >
                      {isMuted || volume === 0 ? (
                        <SpeakerSlash size={18} weight="fill" />
                      ) : volume < 0.5 ? (
                        <SpeakerLow size={18} weight="fill" />
                      ) : (
                        <SpeakerHigh size={18} weight="fill" />
                      )}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => changeVolume(Number(e.target.value))}
                      aria-label="Volume"
                      className={styles.volumeRange}
                    />
                  </div>

                  <span className={styles.timeReadout}>
                    {formatClock(currentTime)} <span className={styles.timeSep}>/</span>{' '}
                    {formatClock(duration)}
                  </span>
                </div>

                <div className={styles.controlGroupRight}>
                  {/* Speed selector */}
                  <div className={styles.speedWrap}>
                    <button
                      type="button"
                      className={styles.pillBtn}
                      onClick={() => setSpeedMenuOpen((prev) => !prev)}
                      aria-expanded={speedMenuOpen}
                      aria-label="Playback speed"
                      title="Playback speed ([ / ])"
                    >
                      {playbackRate}×
                    </button>
                    {speedMenuOpen && (
                      <div className={styles.speedMenu} role="menu" aria-label="Playback speeds">
                        {SPEED_OPTIONS.map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            role="menuitem"
                            className={`${styles.speedOption} ${
                              playbackRate === rate ? styles.speedOptionActive : ''
                            }`}
                            onClick={() => applySpeed(rate)}
                          >
                            {rate === 1 ? '1× (Normal)' : `${rate}×`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {hasNotesFeature && (
                    <button
                      type="button"
                      onClick={() => setNotesOpen((prev) => !prev)}
                      className={`${styles.pillBtn} ${notesOpen ? styles.pillBtnActive : ''}`}
                      aria-expanded={notesOpen}
                      title="Toggle transparent notes"
                    >
                      <NotePencil size={14} weight="bold" />
                      <span>{notesOpen ? 'Hide notes' : 'Take notes'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className={styles.iconBtn}
                    aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
                    title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
                  >
                    {isFullscreen ? (
                      <CornersIn size={18} weight="bold" />
                    ) : (
                      <CornersOut size={18} weight="bold" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <LiteYouTubeEmbed
              id={videoId}
              title={title}
              noCookie={true}
              params={embedParams}
              onIframeAdded={() => {
                setIframeActive(true);
                if (onIframeAdded) onIframeAdded();
              }}
            />

            <div className={styles.overlayControls}>
              {hasNotesFeature && (
                <button
                  type="button"
                  onClick={() => setNotesOpen((prev) => !prev)}
                  className={`${styles.overlayBtn} ${notesOpen ? styles.overlayBtnActive : ''}`}
                  aria-expanded={notesOpen}
                >
                  <span>{notesOpen ? 'Hide notes' : 'Take notes'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleFullscreen}
                className={styles.overlayBtn}
                aria-label={
                  isFullscreen ? 'Exit fullscreen with watermark' : 'Enter fullscreen with watermark'
                }
              >
                <span>{isFullscreen ? 'Exit full screen' : 'Full screen'}</span>
              </button>
            </div>
          </>
        )}

        {/* Transient tap / keyboard feedback HUD */}
        {feedback && (
          <div
            key={feedback.key}
            className={`${styles.feedbackHud} ${
              feedback.type === 'back'
                ? styles.feedbackLeft
                : feedback.type === 'forward'
                ? styles.feedbackRight
                : styles.feedbackCenter
            }`}
            aria-hidden="true"
          >
            {feedback.type === 'play' && <Play size={26} weight="fill" />}
            {feedback.type === 'pause' && <Pause size={26} weight="fill" />}
            {feedback.type === 'back' && <ArrowCounterClockwise size={24} weight="bold" />}
            {feedback.type === 'forward' && <ArrowClockwise size={24} weight="bold" />}
            {feedback.label && <span>{feedback.label}</span>}
          </div>
        )}

        {email && (
          <span
            className={`${styles.watermark} ${isNative ? styles.watermarkTop : ''}`}
            aria-hidden="true"
          >
            {email}
          </span>
        )}

        {hasNotesFeature && notesOpen && (
          <div
            className={`${styles.notesOverlay} ${isNative ? styles.notesOverlayNative : ''}`}
            style={{ backgroundColor: `rgba(15, 23, 42, ${noteAlpha / 100})` }}
            role="dialog"
            aria-label="Transparent study notes"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.notesOverlayHeader}>
              <span className={styles.notesOverlayTitle}>Private Notes</span>
              <div className={styles.notesHeaderTools}>
                <input
                  type="range"
                  min={25}
                  max={88}
                  value={noteAlpha}
                  onChange={(e) => setNoteAlpha(Number(e.target.value))}
                  aria-label="Adjust notes background opacity"
                  title="Adjust transparency"
                  className={styles.opacityRange}
                />
                <button
                  type="button"
                  onClick={() => setNotesOpen(false)}
                  className={styles.notesCloseBtn}
                  aria-label="Close transparent notes"
                >
                  ×
                </button>
              </div>
            </div>

            <textarea
              value={noteValue}
              onChange={(e) => onNoteChange(e.target.value)}
              placeholder="Write observations cleanly while watching the chart or lesson…"
              aria-label="Transparent lesson note"
              className={styles.notesTextarea}
            />

            <div className={styles.notesFooter}>
              <span className={styles.notesStatus}>
                {noteStatusText || (noteSaved ? 'Saved' : '')}
              </span>
              {onSaveNote && (
                <button
                  type="button"
                  onClick={() => onSaveNote()}
                  disabled={savingNote}
                  className={styles.notesSaveBtn}
                >
                  {savingNote ? 'Saving…' : 'Save note'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
