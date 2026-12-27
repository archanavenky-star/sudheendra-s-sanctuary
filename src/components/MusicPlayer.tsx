import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import {
  ChevronDown,
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { usePublishedSongs } from "@/hooks/use-songs";
import {
  appendSongHistory,
  clampAudioVolume,
  DEFAULT_PLAYER_VOLUME,
  MAX_PLAYER_VOLUME,
  pickNextSong,
  sliderPercentToVolume,
  type Song,
} from "@/lib/songs";

const DEFAULT_VOLUME_PERCENT =
  (DEFAULT_PLAYER_VOLUME / MAX_PLAYER_VOLUME) * 100;

const formatDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

export const MUSIC_SESSION_STORAGE_KEY = "iatw-music-playback";
export const MUSIC_TRACK_SESSION_KEY = "iatw-music-track";

type SessionPlaybackPreference = "playing" | "paused" | null;

interface SavedTrackSession {
  songId: string;
  currentTime: number;
}

const FADE_DURATION_MS = 300;
const FADE_STEP_MS = 25;

const readSessionTrack = (): SavedTrackSession | null => {
  try {
    const raw = window.sessionStorage.getItem(MUSIC_TRACK_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedTrackSession>;
    if (typeof parsed.songId === "string" && parsed.songId.trim()) {
      const time =
        typeof parsed.currentTime === "number" &&
        Number.isFinite(parsed.currentTime) &&
        parsed.currentTime >= 0
          ? parsed.currentTime
          : 0;
      return { songId: parsed.songId, currentTime: time };
    }
  } catch {
    // Ignore malformed or inaccessible sessionStorage entries.
  }
  return null;
};

const writeSessionTrack = (songId: string, currentTime: number) => {
  try {
    const safeTime =
      Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0;
    window.sessionStorage.setItem(
      MUSIC_TRACK_SESSION_KEY,
      JSON.stringify({ songId, currentTime: safeTime }),
    );
  } catch {
    // Ignore storage failures.
  }
};

const readSessionPreference = (): SessionPlaybackPreference => {
  try {
    const val = window.sessionStorage.getItem(MUSIC_SESSION_STORAGE_KEY);
    if (val === "playing" || val === "paused") return val;
  } catch {
    // Ignore storage failures and fall back to default route behavior.
  }
  return null;
};

const writeSessionPreference = (preference: "playing" | "paused") => {
  try {
    window.sessionStorage.setItem(MUSIC_SESSION_STORAGE_KEY, preference);
  } catch {
    // Ignore storage failures; in-memory preference still applies.
  }
};

const isDefaultMusicRoute = (pathname: string): boolean =>
  pathname.startsWith("/read/") || pathname.startsWith("/notes");

const getPageVisibility = (): boolean =>
  typeof document === "undefined"
    ? true
    : !document.hidden && document.visibilityState !== "hidden";

const MusicPlayer = () => {
  const location = useLocation();
  const isDefaultRoute = isDefaultMusicRoute(location.pathname);
  const { data: songs = [], isLoading } = usePublishedSongs();

  const [isPageVisible, setIsPageVisible] = useState<boolean>(true);
  const [expanded, setExpanded] = useState(false);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sessionPreference, setSessionPreference] =
    useState<SessionPlaybackPreference>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volumePercent, setVolumePercent] = useState(DEFAULT_VOLUME_PERCENT);
  const [muted, setMuted] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const historyRef = useRef<string[]>([]);
  const autoPlayNextRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const playAttemptIdRef = useRef(0);
  const isPlayingRef = useRef(false);
  const mountedOnHomeRef = useRef(location.pathname === "/");
  if (location.pathname !== "/") {
    mountedOnHomeRef.current = false;
  }
  const isAutoPlayRoute = isDefaultRoute || mountedOnHomeRef.current;
  const isAutoPlayRouteRef = useRef(isAutoPlayRoute);
  const isPageVisibleRef = useRef(isPageVisible);
  const sessionPreferenceRef = useRef(sessionPreference);
  const prevAutoPlayRouteRef = useRef(isAutoPlayRoute);
  const restoredTrackRef = useRef<SavedTrackSession | null>(null);
  const pendingSeekTimeRef = useRef<number | null>(null);
  const lastSavedTimeRef = useRef(0);
  const currentSongRef = useRef<Song | null>(null);

  const effectiveVolume = muted ? 0 : sliderPercentToVolume(volumePercent);
  const volumeSettingsRef = useRef({ effectiveVolume, muted, volumePercent });
  volumeSettingsRef.current = { effectiveVolume, muted, volumePercent };
  isAutoPlayRouteRef.current = isAutoPlayRoute;
  isPageVisibleRef.current = isPageVisible;
  sessionPreferenceRef.current = sessionPreference;
  currentSongRef.current = currentSong;

  const setPlayingState = useCallback((next: boolean) => {
    isPlayingRef.current = next;
    setIsPlaying(next);
  }, []);

  const maxPercentLabel = Math.round(MAX_PLAYER_VOLUME * 100);
  const actualPercentLabel = Math.round(effectiveVolume * 100);

  const cancelFade = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  useEffect(() => cancelFade, [cancelFade]);

  const fadeVolume = useCallback(
    (
      audio: HTMLAudioElement,
      from: number,
      to: number,
      durationMs: number,
      onDone?: () => void,
    ) => {
      cancelFade();
      const startVol = clampAudioVolume(from);
      const endVol = clampAudioVolume(to);
      audio.volume = startVol;

      if (durationMs <= 0 || Math.abs(endVol - startVol) < 0.002) {
        audio.volume = endVol;
        onDone?.();
        return;
      }

      const startTime = Date.now();
      fadeTimerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        audio.volume = clampAudioVolume(
          startVol + (endVol - startVol) * progress,
        );
        if (progress >= 1) {
          cancelFade();
          audio.volume = endVol;
          onDone?.();
        }
      }, FADE_STEP_MS);
    },
    [cancelFade],
  );

  const playWithFadeIn = useCallback(
    (options?: { showErrorOnReject?: boolean; onBlocked?: () => void }) => {
      const audio = audioRef.current;
      if (!audio) return;

      cancelFade();
      const {
        effectiveVolume: targetVol,
        muted: isMuted,
        volumePercent: pct,
      } = volumeSettingsRef.current;
      const clampedTarget =
        isMuted || pct === 0 ? 0 : clampAudioVolume(targetVol);

      audio.muted = isMuted || pct === 0;
      const startVol = isPlayingRef.current
        ? clampAudioVolume(audio.volume)
        : 0;
      audio.volume = startVol;
      isPlayingRef.current = true;
      const attemptId = ++playAttemptIdRef.current;

      const finishFadeIn = () => {
        if (attemptId !== playAttemptIdRef.current) return;
        setPlayingState(true);
        fadeVolume(audio, startVol, clampedTarget, FADE_DURATION_MS);
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            finishFadeIn();
          })
          .catch(() => {
            if (attemptId !== playAttemptIdRef.current) return;
            setPlayingState(false);
            if (options?.showErrorOnReject) {
              setPlaybackError("Unable to play this track.");
            }
            options?.onBlocked?.();
          });
      } else {
        finishFadeIn();
      }
    },
    [cancelFade, fadeVolume, setPlayingState],
  );

  const pauseWithFadeOut = useCallback(() => {
    const audio = audioRef.current;
    playAttemptIdRef.current += 1;
    setPlayingState(false);
    if (!audio) return;

    if (currentSongRef.current) {
      writeSessionTrack(currentSongRef.current.id, audio.currentTime || 0);
      lastSavedTimeRef.current = audio.currentTime || 0;
    }

    const startVol = audio.muted ? 0 : clampAudioVolume(audio.volume);
    if (startVol <= 0.002) {
      cancelFade();
      audio.volume = 0;
      audio.pause();
      return;
    }

    fadeVolume(audio, startVol, 0, FADE_DURATION_MS, () => {
      audio.pause();
    });
  }, [cancelFade, fadeVolume, setPlayingState]);

  // Close popup when clicking anywhere outside it
  useEffect(() => {
    if (!expanded) return;

    const handleOutsideClick = (event: Event) => {
      const target = event.target as Node | null;
      if (!target || !target.isConnected) return;
      if (containerRef.current && !containerRef.current.contains(target)) {
        setExpanded(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);
    document.addEventListener("click", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      document.removeEventListener("click", handleOutsideClick);
    };
  }, [expanded]);

  // Hydrate browser-only visibility and session state after mount to prevent SSR mismatches
  useEffect(() => {
    setIsPageVisible(getPageVisibility());
    const savedPref = readSessionPreference();
    if (savedPref !== null) {
      setSessionPreference(savedPref);
    }
    restoredTrackRef.current = readSessionTrack();
  }, []);

  // Track browser tab switches and window minimization via Page Visibility API
  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsPageVisible(getPageVisibility());
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Autoplay / fade-out orchestration across routes, tab visibility, and session preference
  useEffect(() => {
    const prevWasAuto = prevAutoPlayRouteRef.current;
    prevAutoPlayRouteRef.current = isAutoPlayRoute;

    if (!currentSong) return;

    const shouldPlay =
      isPageVisible &&
      (sessionPreference === "playing" ||
        (sessionPreference === null && isAutoPlayRoute));

    // Pause with fade-out when hidden/minimized or leaving read/note/home-reload routes
    if (!shouldPlay) {
      if (
        isPlayingRef.current ||
        (prevWasAuto && !isAutoPlayRoute && sessionPreference === null)
      ) {
        pauseWithFadeOut();
      }
      return;
    }

    if (isPlayingRef.current) return;

    let active = true;
    let cleanupGesture: (() => void) | undefined;

    const startOrWaitForGesture = () => {
      if (!active || isPlayingRef.current || !isPageVisibleRef.current) return;
      const latestPref = sessionPreferenceRef.current;
      const stillAllowed =
        latestPref === "playing" ||
        (latestPref === null && isAutoPlayRouteRef.current);
      if (!stillAllowed) return;

      playWithFadeIn({
        onBlocked: () => {
          if (!active || cleanupGesture) return;
          const resumeOnGesture = () => {
            cleanupGesture?.();
            cleanupGesture = undefined;
            startOrWaitForGesture();
          };
          cleanupGesture = () => {
            window.removeEventListener("pointerdown", resumeOnGesture);
            window.removeEventListener("keydown", resumeOnGesture);
          };
          window.addEventListener("pointerdown", resumeOnGesture, {
            once: true,
          });
          window.addEventListener("keydown", resumeOnGesture, { once: true });
        },
      });
    };

    startOrWaitForGesture();
    return () => {
      active = false;
      cleanupGesture?.();
    };
  }, [
    isPageVisible,
    isAutoPlayRoute,
    location.pathname,
    currentSong?.id,
    sessionPreference,
    playWithFadeIn,
    pauseWithFadeOut,
  ]);

  // Flush current track & timestamp on reload/tab-hide/unmount
  useEffect(() => {
    const persistCurrentPosition = () => {
      const song = currentSongRef.current;
      const audio = audioRef.current;
      if (!song || !audio) return;
      const time =
        pendingSeekTimeRef.current !== null
          ? pendingSeekTimeRef.current
          : audio.currentTime || 0;
      writeSessionTrack(song.id, time);
      lastSavedTimeRef.current = time;
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        persistCurrentPosition();
      }
    };

    window.addEventListener("pagehide", persistCurrentPosition);
    window.addEventListener("beforeunload", persistCurrentPosition);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      persistCurrentPosition();
      window.removeEventListener("pagehide", persistCurrentPosition);
      window.removeEventListener("beforeunload", persistCurrentPosition);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  // Choose an initial song (restoring from sessionStorage if present) or re-pick if removed
  useEffect(() => {
    if (songs.length === 0) {
      setCurrentSong(null);
      setPlayingState(false);
      return;
    }

    setCurrentSong((prev) => {
      if (prev) {
        const refreshed = songs.find((s) => s.id === prev.id);
        if (refreshed) return refreshed;
      }

      const saved = restoredTrackRef.current;
      if (saved) {
        restoredTrackRef.current = null;
        if (mountedOnHomeRef.current) {
          // On home page reload, start a fresh random song instead of resuming the interrupted track
          historyRef.current = appendSongHistory(
            historyRef.current,
            saved.songId,
          );
        } else {
          const matched = songs.find((s) => s.id === saved.songId);
          if (matched) {
            historyRef.current = appendSongHistory(
              historyRef.current,
              matched.id,
            );
            pendingSeekTimeRef.current = saved.currentTime;
            lastSavedTimeRef.current = saved.currentTime;
            return matched;
          }
        }
      }

      const next = pickNextSong(songs, historyRef.current, prev?.id);
      if (next) {
        historyRef.current = appendSongHistory(historyRef.current, next.id);
        pendingSeekTimeRef.current = null;
        lastSavedTimeRef.current = 0;
        writeSessionTrack(next.id, 0);
      }
      return next;
    });
  }, [songs, setPlayingState]);

  // Enforce the 25% maximum volume ceiling when not in an active fade
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = muted || volumePercent === 0;
    if (fadeTimerRef.current === null) {
      audio.volume = clampAudioVolume(effectiveVolume);
    }
  }, [effectiveVolume, muted, volumePercent, currentSong?.id]);

  // Apply pending restored position or reset timer on track change, and autoplay if advancing
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentSong) return;

    const pendingTime = pendingSeekTimeRef.current;
    if (pendingTime !== null && pendingTime > 0) {
      setCurrentTime(pendingTime);
      // Try seeking immediately if metadata is already ready (or in test environments)
      try {
        const maxTime =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? Math.max(0, audio.duration - 0.25)
            : pendingTime;
        const target = Math.min(pendingTime, maxTime);
        audio.currentTime = target;
        if (audio.readyState >= 1) {
          pendingSeekTimeRef.current = null;
        }
      } catch {
        // Defer seek until onLoadedMetadata fires.
      }
    } else {
      setCurrentTime(0);
      pendingSeekTimeRef.current = null;
    }

    setDuration(0);
    setPlaybackError(null);

    if (autoPlayNextRef.current) {
      autoPlayNextRef.current = false;
      if (!isPageVisibleRef.current) {
        setPlayingState(false);
        return;
      }
      cancelFade();
      audio.volume = clampAudioVolume(
        volumeSettingsRef.current.effectiveVolume,
      );
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => setPlayingState(false));
      }
    }
  }, [currentSong?.id, cancelFade, setPlayingState]);

  const advanceToNextSong = useCallback(
    (autoplay: boolean) => {
      if (songs.length === 0) return;
      if (songs.length === 1 && audioRef.current) {
        audioRef.current.currentTime = 0;
        lastSavedTimeRef.current = 0;
        writeSessionTrack(songs[0].id, 0);
        if (autoplay) {
          cancelFade();
          audioRef.current.volume = clampAudioVolume(effectiveVolume);
          void audioRef.current.play().catch(() => setPlayingState(false));
        }
        return;
      }

      const next = pickNextSong(songs, historyRef.current, currentSong?.id);
      if (!next) return;
      historyRef.current = appendSongHistory(historyRef.current, next.id);
      pendingSeekTimeRef.current = null;
      lastSavedTimeRef.current = 0;
      writeSessionTrack(next.id, 0);
      autoPlayNextRef.current = autoplay;
      setCurrentSong(next);
    },
    [songs, currentSong?.id, effectiveVolume, cancelFade, setPlayingState],
  );

  const restartCurrentSong = () => {
    const audio = audioRef.current;
    if (!audio || !currentSong) return;

    setPlaybackError(null);
    pendingSeekTimeRef.current = null;
    audio.currentTime = 0;
    setCurrentTime(0);
    lastSavedTimeRef.current = 0;
    writeSessionTrack(currentSong.id, 0);

    if (!isPlayingRef.current) {
      writeSessionPreference("playing");
      setSessionPreference("playing");
      playWithFadeIn({ showErrorOnReject: true });
    }
  };

  const togglePlay = () => {
    if (!audioRef.current || !currentSong) return;

    setPlaybackError(null);
    if (isPlaying) {
      writeSessionPreference("paused");
      setSessionPreference("paused");
      pauseWithFadeOut();
      return;
    }

    writeSessionPreference("playing");
    setSessionPreference("playing");
    playWithFadeIn({ showErrorOnReject: true });
  };

  const handleSeek = (values: number[]) => {
    const audio = audioRef.current;
    const nextTime = values[0] ?? 0;
    pendingSeekTimeRef.current = null;
    setCurrentTime(nextTime);
    if (audio && Number.isFinite(nextTime)) {
      audio.currentTime = nextTime;
    }
    if (currentSong) {
      lastSavedTimeRef.current = nextTime;
      writeSessionTrack(currentSong.id, nextTime);
    }
  };

  const handleVolumeChangeSlider = (values: number[]) => {
    cancelFade();
    const nextPercent = Math.min(100, Math.max(0, values[0] ?? 0));
    setVolumePercent(nextPercent);
    setMuted(nextPercent === 0);
  };

  const toggleMute = () => {
    cancelFade();
    setMuted((prev) => {
      if (prev && volumePercent === 0) {
        setVolumePercent(DEFAULT_VOLUME_PERCENT);
      }
      return !prev;
    });
  };

  return (
    <div
      ref={containerRef}
      className="fixed bottom-4 left-4 z-40 sm:bottom-6 sm:left-6"
      onKeyDown={(event) => {
        if (event.key === "Escape" && expanded) {
          setExpanded(false);
        }
      }}
    >
      <audio
        ref={audioRef}
        src={currentSong?.audio_url}
        preload="metadata"
        onPlay={() => setPlayingState(true)}
        onPause={() => {
          setPlayingState(false);
          if (
            currentSong &&
            audioRef.current &&
            pendingSeekTimeRef.current === null
          ) {
            const time = audioRef.current.currentTime || 0;
            lastSavedTimeRef.current = time;
            writeSessionTrack(currentSong.id, time);
          }
        }}
        onTimeUpdate={() => {
          const audio = audioRef.current;
          if (!audio) return;
          const time = audio.currentTime;
          setCurrentTime(time);
          if (
            currentSong &&
            pendingSeekTimeRef.current === null &&
            Math.abs(time - lastSavedTimeRef.current) >= 1
          ) {
            lastSavedTimeRef.current = time;
            writeSessionTrack(currentSong.id, time);
          }
        }}
        onLoadedMetadata={() => {
          const audio = audioRef.current;
          if (!audio) return;
          const mediaDuration = audio.duration || 0;
          setDuration(mediaDuration);
          if (
            pendingSeekTimeRef.current !== null &&
            pendingSeekTimeRef.current > 0
          ) {
            const target =
              Number.isFinite(mediaDuration) && mediaDuration > 0
                ? Math.min(
                    pendingSeekTimeRef.current,
                    Math.max(0, mediaDuration - 0.25),
                  )
                : pendingSeekTimeRef.current;
            audio.currentTime = target;
            setCurrentTime(target);
            pendingSeekTimeRef.current = null;
          }
        }}
        onVolumeChange={() => {
          const el = audioRef.current;
          if (el && el.volume > MAX_PLAYER_VOLUME) {
            el.volume = MAX_PLAYER_VOLUME;
          }
        }}
        onEnded={() => advanceToNextSong(true)}
        onError={() => {
          setPlaybackError("Unable to load audio.");
          setPlayingState(false);
        }}
      />

      <div
        aria-hidden={!expanded}
        className={`origin-bottom-left transition-all duration-300 ${
          expanded
            ? "pointer-events-auto w-[min(340px,calc(100vw-2rem))] rounded-xl border border-primary/25 bg-background/95 p-4 shadow-xl backdrop-blur-md opacity-100 scale-100"
            : "pointer-events-none absolute bottom-0 left-0 h-0 w-0 overflow-hidden opacity-0 scale-95"
        }`}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary">
            <Music className="h-4 w-4 shrink-0" strokeWidth={1.8} />
            <span className="font-body text-[10px] font-medium uppercase tracking-[0.18em]">
              Sanctuary Music
            </span>
          </div>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Collapse music player"
            title="Collapse music player"
            tabIndex={expanded ? 0 : -1}
            className="flex h-7 w-7 items-center justify-center rounded-full text-primary/70 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {isLoading ? (
          <p className="py-4 text-xs italic text-muted-foreground">
            Loading music…
          </p>
        ) : !currentSong ? (
          <p className="py-4 text-xs italic text-muted-foreground">
            No published songs yet.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="min-w-0">
              {isPlaying ? (
                <div
                  className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
                  title={currentSong.title}
                >
                  <div className="animate-song-marquee flex w-max items-center whitespace-nowrap font-heading text-lg leading-snug text-primary hover:[animation-play-state:paused]">
                    <span className="pr-10">{currentSong.title}</span>
                    <span aria-hidden="true" className="pr-10">
                      {currentSong.title}
                    </span>
                  </div>
                </div>
              ) : (
                <p
                  className="truncate font-heading text-lg leading-snug text-primary"
                  title={currentSong.title}
                >
                  {currentSong.title}
                </p>
              )}
              {currentSong.artist && (
                <p className="truncate text-xs text-muted-foreground">
                  {currentSong.artist}
                </p>
              )}
            </div>

            {playbackError && (
              <p className="text-[11px] text-destructive">{playbackError}</p>
            )}

            <div className="space-y-1.5">
              <Slider
                aria-label="Playback progress"
                min={0}
                max={duration > 0 ? duration : 100}
                step={1}
                disabled={duration <= 0}
                value={[Math.min(currentTime, duration || 100)]}
                onValueChange={handleSeek}
                className="[&_[role=slider]]:h-3.5 [&_[role=slider]]:w-3.5"
              />
              <div className="flex justify-between text-[10px] tabular-nums text-muted-foreground">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(duration)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-0.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={restartCurrentSong}
                  tabIndex={expanded ? 0 : -1}
                  aria-label="Restart song from beginning"
                  title="Start song from beginning"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-primary/80 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <SkipBack className="h-4 w-4" strokeWidth={1.8} />
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  tabIndex={expanded ? 0 : -1}
                  aria-label={isPlaying ? "Pause song" : "Play song"}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4" strokeWidth={2} />
                  ) : (
                    <Play className="ml-0.5 h-4 w-4" strokeWidth={2} />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => advanceToNextSong(isPlaying)}
                  tabIndex={expanded ? 0 : -1}
                  aria-label="Next random song"
                  title="Next random song"
                  disabled={songs.length < 2}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-primary/80 transition-colors hover:bg-primary/10 hover:text-primary disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  <SkipForward className="h-4 w-4" strokeWidth={1.8} />
                </button>
              </div>

              <div className="flex min-w-0 flex-1 items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  tabIndex={expanded ? 0 : -1}
                  aria-label={muted || volumePercent === 0 ? "Unmute" : "Mute"}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-primary/80 transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                >
                  {muted || volumePercent === 0 ? (
                    <VolumeX className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                </button>
                <Slider
                  aria-label="Music volume"
                  min={0}
                  max={100}
                  step={1}
                  value={[muted ? 0 : volumePercent]}
                  onValueChange={handleVolumeChangeSlider}
                  className="flex-1 [&_[role=slider]]:h-3.5 [&_[role=slider]]:w-3.5"
                />
                <span
                  className="w-8 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground"
                  title={`Volume is softly capped at ${maxPercentLabel}%`}
                >
                  {actualPercentLabel}%
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {!expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Open music player"
          aria-expanded={false}
          title="Open music player"
          className="group relative flex h-12 w-12 items-center justify-center rounded-full border border-primary/30 bg-background/95 text-primary shadow-lg backdrop-blur-sm transition-all duration-300 hover:scale-105 hover:border-primary hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          <Music
            className="h-5 w-5 transition-transform duration-300 group-hover:scale-105"
            strokeWidth={1.8}
          />
          {isPlaying && (
            <span
              aria-hidden="true"
              className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary group-hover:bg-primary-foreground animate-pulse"
            />
          )}
        </button>
      )}
    </div>
  );
};

export default MusicPlayer;
