import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  Music,
  Pause,
  Play,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { usePublishedSongs } from "@/hooks/use-songs";
import {
  appendSongHistory,
  clampAudioVolume,
  MAX_PLAYER_VOLUME,
  pickNextSong,
  sliderPercentToVolume,
  type Song,
} from "@/lib/songs";

const formatDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

const MusicPlayer = () => {
  const { data: songs = [], isLoading } = usePublishedSongs();

  const [expanded, setExpanded] = useState(false);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volumePercent, setVolumePercent] = useState(80);
  const [muted, setMuted] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement>(null);
  const historyRef = useRef<string[]>([]);
  const autoPlayNextRef = useRef(false);

  const effectiveVolume = muted ? 0 : sliderPercentToVolume(volumePercent);
  const maxPercentLabel = Math.round(MAX_PLAYER_VOLUME * 100);
  const actualPercentLabel = Math.round(effectiveVolume * 100);

  // Choose an initial random song once songs arrive, or re-pick if current song was unpublished/deleted
  useEffect(() => {
    if (songs.length === 0) {
      setCurrentSong(null);
      setIsPlaying(false);
      return;
    }

    setCurrentSong((prev) => {
      if (prev) {
        const refreshed = songs.find((s) => s.id === prev.id);
        if (refreshed) return refreshed;
      }
      const next = pickNextSong(songs, historyRef.current, prev?.id);
      if (next) {
        historyRef.current = appendSongHistory(historyRef.current, next.id);
      }
      return next;
    });
  }, [songs]);

  // Enforce the 25% maximum volume ceiling on the underlying HTMLAudioElement
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = clampAudioVolume(effectiveVolume);
    audio.muted = muted || volumePercent === 0;
  }, [effectiveVolume, muted, volumePercent, currentSong?.id]);

  // Trigger playback cleanly after advancing tracks when already playing
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentSong) return;

    setCurrentTime(0);
    setDuration(0);
    setPlaybackError(null);

    if (autoPlayNextRef.current) {
      autoPlayNextRef.current = false;
      audio.volume = clampAudioVolume(effectiveVolume);
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => setIsPlaying(false));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSong?.id]);

  const advanceToNextSong = useCallback(
    (autoplay: boolean) => {
      if (songs.length === 0) return;
      if (songs.length === 1 && audioRef.current) {
        audioRef.current.currentTime = 0;
        if (autoplay) {
          audioRef.current.volume = clampAudioVolume(effectiveVolume);
          void audioRef.current.play().catch(() => setIsPlaying(false));
        }
        return;
      }

      const next = pickNextSong(songs, historyRef.current, currentSong?.id);
      if (!next) return;
      historyRef.current = appendSongHistory(historyRef.current, next.id);
      autoPlayNextRef.current = autoplay;
      setCurrentSong(next);
    },
    [songs, currentSong?.id, effectiveVolume],
  );

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !currentSong) return;

    setPlaybackError(null);
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    audio.volume = clampAudioVolume(effectiveVolume);
    const playPromise = audio.play();
    setIsPlaying(true);
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        setIsPlaying(false);
        setPlaybackError("Unable to play this track.");
      });
    }
  };

  const handleSeek = (values: number[]) => {
    const audio = audioRef.current;
    const nextTime = values[0] ?? 0;
    setCurrentTime(nextTime);
    if (audio && Number.isFinite(nextTime)) {
      audio.currentTime = nextTime;
    }
  };

  const handleVolumeChangeSlider = (values: number[]) => {
    const nextPercent = Math.min(100, Math.max(0, values[0] ?? 0));
    setVolumePercent(nextPercent);
    setMuted(nextPercent === 0);
  };

  const toggleMute = () => {
    setMuted((prev) => {
      if (prev && volumePercent === 0) {
        setVolumePercent(80);
      }
      return !prev;
    });
  };

  return (
    <div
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
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current) setDuration(audioRef.current.duration || 0);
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
          setIsPlaying(false);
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
              <p className="truncate font-heading text-lg leading-snug text-primary">
                {currentSong.title}
              </p>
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
