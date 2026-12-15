import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useNavigate } from "react-router-dom";
import MusicPlayer, {
  MUSIC_SESSION_STORAGE_KEY,
  MUSIC_TRACK_SESSION_KEY,
} from "@/components/MusicPlayer";
import AdminSongs from "@/pages/admin/AdminSongs";
import * as songsHook from "@/hooks/use-songs";
import * as songsApi from "@/lib/songs";
import * as adminAuthHook from "@/hooks/use-admin-auth";
import * as supabaseLib from "@/lib/supabase";
import {
  appendSongHistory,
  clampAudioVolume,
  MAX_PLAYER_VOLUME,
  parseM3uPlaylist,
  pickNextSong,
  sliderPercentToVolume,
  type Song,
} from "@/lib/songs";

const makeSongs = (count: number): Song[] =>
  Array.from({ length: count }, (_, idx) => ({
    id: `song-${idx + 1}`,
    title: `Track ${idx + 1}`,
    artist: `Artist ${idx + 1}`,
    audio_url: `https://example.supabase.co/storage/v1/object/public/song-audio/track-${idx + 1}.mp3`,
    storage_path: `track-${idx + 1}.mp3`,
    status: "published",
  }));

describe("Song shuffle & volume cap helpers", () => {
  it("caps audio volume at 30%", () => {
    expect(MAX_PLAYER_VOLUME).toBe(0.3);
    expect(clampAudioVolume(1)).toBe(0.3);
    expect(clampAudioVolume(0.5)).toBe(0.3);
    expect(clampAudioVolume(0.12)).toBe(0.12);
    expect(clampAudioVolume(-0.3)).toBe(0);

    expect(sliderPercentToVolume(100)).toBe(0.3);
    expect(sliderPercentToVolume(150)).toBe(0.3);
    expect(sliderPercentToVolume(50)).toBeCloseTo(0.15, 5);
    expect(sliderPercentToVolume(0)).toBe(0);
  });

  it("never repeats the same song within 5 songs when 6+ songs exist", () => {
    const library = makeSongs(8);
    let history: string[] = [];
    const sequence: string[] = [];

    // Deterministic seeded PRNG
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    let currentId: string | undefined;
    for (let step = 0; step < 150; step++) {
      const next = pickNextSong(library, history, currentId, rng);
      expect(next).not.toBeNull();
      const id = next!.id;

      // Check that the newly picked song did not occur in the last 5 played tracks
      const recentFive = sequence.slice(-5);
      expect(recentFive).not.toContain(id);

      sequence.push(id);
      history = appendSongHistory(history, id);
      currentId = id;
    }
  });

  it("handles small song counts (5 songs, 1 song, 0 songs) without crashing or repeating consecutively", () => {
    expect(pickNextSong([], [])).toBeNull();

    const single = makeSongs(1);
    expect(pickNextSong(single, [single[0].id], single[0].id)?.id).toBe("song-1");

    const five = makeSongs(5);
    let history: string[] = [];
    const seenFirstFive: string[] = [];
    let currentId: string | undefined;
    for (let i = 0; i < 5; i++) {
      const next = pickNextSong(five, history, currentId, () => 0);
      expect(next).not.toBeNull();
      expect(seenFirstFive).not.toContain(next!.id);
      seenFirstFive.push(next!.id);
      history = appendSongHistory(history, next!.id);
      currentId = next!.id;
    }
  });
});

describe("MusicPlayer", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    window.HTMLMediaElement.prototype.play = vi
      .fn()
      .mockResolvedValue(undefined);
    window.HTMLMediaElement.prototype.pause = vi.fn();
  });

  it("renders collapsed as a fixed bottom-left theme-colored song button and opens the volume-capped player popup", () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const { container } = render(
      <MemoryRouter initialEntries={["/articles"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain("fixed");
    expect(root.className).toContain("bottom-4");
    expect(root.className).toContain("left-4");

    const openBtn = screen.getByRole("button", { name: /Open music player/i });
    expect(openBtn.className).toContain("text-primary");
    fireEvent.click(openBtn);

    expect(screen.getByText(/Sanctuary Music/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Play song/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("slider", { name: /Music volume/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("25%")).toBeInTheDocument();

    const audio = container.querySelector("audio") as HTMLAudioElement;
    expect(audio.volume).toBeLessThanOrEqual(0.3);

    // Ensure external/direct attempts to boost audio volume past 30% are clamped
    audio.volume = 0.9;
    fireEvent.volumeChange(audio);
    expect(audio.volume).toBe(0.3);

    fireEvent.click(
      screen.getByRole("button", { name: /Collapse music player/i }),
    );
    expect(
      screen.getByRole("button", { name: /Open music player/i }),
    ).toBeInTheDocument();
  });

  it("plays audio and advances to a different random track", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const { container } = render(
      <MemoryRouter initialEntries={["/articles"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Open music player/i }));

    const audio = container.querySelector("audio") as HTMLAudioElement;
    const initialSrc = audio.getAttribute("src");

    fireEvent.click(screen.getByRole("button", { name: /Play song/i }));
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled();

    await waitFor(() => {
      expect(
        container.querySelector(".animate-song-marquee"),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Next random song/i }));
    const nextSrc = audio.getAttribute("src");
    expect(nextSrc).not.toBe(initialSrc);

    // Advance current song time and verify clicking Restart starts same song from 0:00
    audio.currentTime = 64;
    fireEvent.timeUpdate(audio);
    fireEvent.click(
      screen.getByRole("button", { name: /Restart song from beginning/i }),
    );
    expect(audio.getAttribute("src")).toBe(nextSrc);
    expect(audio.currentTime).toBe(0);
  });

  it("closes the popup when clicking anywhere outside while staying open on clicks inside", () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    render(
      <MemoryRouter initialEntries={["/articles"]}>
        <div>
          <p>Outside page content</p>
          <MusicPlayer />
        </div>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Open music player/i }));
    expect(
      screen.getByRole("button", { name: /Collapse music player/i }),
    ).toBeInTheDocument();

    // Clicking inside the popup should keep it expanded
    fireEvent.mouseDown(screen.getByText(/Sanctuary Music/i));
    fireEvent.click(screen.getByText(/Sanctuary Music/i));
    expect(
      screen.queryByRole("button", { name: /Open music player/i }),
    ).not.toBeInTheDocument();

    // Clicking outside should close it
    fireEvent.mouseDown(screen.getByText("Outside page content"));
    fireEvent.click(screen.getByText("Outside page content"));
    expect(
      screen.getByRole("button", { name: /Open music player/i }),
    ).toBeInTheDocument();
  });

  it("autoplays music on /read pages only when not already playing", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const playSpy = vi.fn().mockResolvedValue(undefined);
    window.HTMLMediaElement.prototype.play = playSpy;

    const NavigatorHelper = () => {
      const navigate = useNavigate();
      return (
        <button
          type="button"
          onClick={() => navigate("/read/stillness-in-motion")}
        >
          Go to read page
        </button>
      );
    };

    const { unmount } = render(
      <MemoryRouter initialEntries={["/read/quiet-inquiry"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });

    unmount();
    playSpy.mockClear();

    // Navigate while already playing -> should not trigger a second play()
    render(
      <MemoryRouter initialEntries={["/articles"]}>
        <NavigatorHelper />
        <MusicPlayer />
      </MemoryRouter>,
    );

    expect(playSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Open music player/i }));
    fireEvent.click(screen.getByRole("button", { name: /Play song/i }));
    expect(playSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Go to read page/i }));
    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("resumes read-page autoplay on first user gesture if browser blocks initial play", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const playSpy = vi
      .fn()
      .mockRejectedValueOnce(new Error("NotAllowedError"))
      .mockResolvedValueOnce(undefined);
    window.HTMLMediaElement.prototype.play = playSpy;

    render(
      <MemoryRouter initialEntries={["/read/stillness-in-motion"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });

    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(2);
    });
  });

  it("autoplays on /notes and fades out when leaving default pages if user did not click play", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const playSpy = vi.fn().mockResolvedValue(undefined);
    const pauseSpy = vi.fn();
    window.HTMLMediaElement.prototype.play = playSpy;
    window.HTMLMediaElement.prototype.pause = pauseSpy;

    const RouteNav = () => {
      const navigate = useNavigate();
      return (
        <div>
          <button type="button" onClick={() => navigate("/articles")}>
            Leave to articles
          </button>
          <button type="button" onClick={() => navigate("/notes")}>
            Go to notes
          </button>
        </div>
      );
    };

    const { container } = render(
      <MemoryRouter initialEntries={["/notes"]}>
        <RouteNav />
        <MusicPlayer />
      </MemoryRouter>,
    );
    const audio = container.querySelector("audio") as HTMLAudioElement;

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });
    // Wait for fade-in to reach 25% default (out of 0.30 cap)
    await waitFor(() => {
      expect(audio.volume).toBeCloseTo(0.25, 2);
    });

    expect(window.sessionStorage.getItem(MUSIC_SESSION_STORAGE_KEY)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Leave to articles/i }));
    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(audio.volume).toBe(0);
    });

    fireEvent.click(screen.getByRole("button", { name: /Go to notes/i }));
    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(2);
    });
  });

  it("persists manual play/pause in sessionStorage and fades audio in and out", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const playSpy = vi.fn().mockResolvedValue(undefined);
    const pauseSpy = vi.fn();
    window.HTMLMediaElement.prototype.play = playSpy;
    window.HTMLMediaElement.prototype.pause = pauseSpy;

    const RouteNav = () => {
      const navigate = useNavigate();
      return (
        <div>
          <button type="button" onClick={() => navigate("/articles")}>
            Go to articles
          </button>
          <button type="button" onClick={() => navigate("/read/stillness")}>
            Go to read
          </button>
        </div>
      );
    };

    const { container, unmount } = render(
      <MemoryRouter initialEntries={["/read/quiet"]}>
        <RouteNav />
        <MusicPlayer />
      </MemoryRouter>,
    );
    const audio = container.querySelector("audio") as HTMLAudioElement;

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(audio.volume).toBeCloseTo(0.25, 2);
    });

    // User manually pauses -> saved in sessionStorage, fades out to 0 and pauses
    fireEvent.click(screen.getByRole("button", { name: /Open music player/i }));
    fireEvent.click(screen.getByRole("button", { name: /Pause song/i }));
    expect(window.sessionStorage.getItem(MUSIC_SESSION_STORAGE_KEY)).toBe(
      "paused",
    );
    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(audio.volume).toBe(0);
    });

    // Navigating to another read page should stay paused because session says paused
    // (Clicking outside also collapsed the popup, so reopen it before clicking Play.)
    fireEvent.click(screen.getByRole("button", { name: /Go to read/i }));
    await new Promise((r) => setTimeout(r, 40));
    expect(playSpy).toHaveBeenCalledTimes(1);

    // User manually clicks Play -> saved in sessionStorage, keeps playing outside read/notes
    fireEvent.click(screen.getByRole("button", { name: /Open music player/i }));
    fireEvent.click(screen.getByRole("button", { name: /Play song/i }));
    expect(window.sessionStorage.getItem(MUSIC_SESSION_STORAGE_KEY)).toBe(
      "playing",
    );
    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(2);
      expect(audio.volume).toBeCloseTo(0.25, 2);
    });

    fireEvent.click(screen.getByRole("button", { name: /Go to articles/i }));
    await new Promise((r) => setTimeout(r, 40));
    expect(pauseSpy).toHaveBeenCalledTimes(1);

    // Re-mounting in the same session on a non-read page resumes playback automatically
    unmount();
    playSpy.mockClear();
    render(
      <MemoryRouter initialEntries={["/articles"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });
  });

  it("remembers the playing song and timestamp in sessionStorage and resumes from it on reload", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const playSpy = vi.fn().mockResolvedValue(undefined);
    window.HTMLMediaElement.prototype.play = playSpy;

    const { container, unmount } = render(
      <MemoryRouter initialEntries={["/articles"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );

    const audio = container.querySelector("audio") as HTMLAudioElement;
    const playingSrc = audio.getAttribute("src") ?? "";
    const playingSong = songs.find((s) => s.audio_url === playingSrc)!;
    expect(playingSong).toBeDefined();

    // User clicks Play and advances playback to 42.5 seconds
    fireEvent.click(screen.getByRole("button", { name: /Open music player/i }));
    fireEvent.click(screen.getByRole("button", { name: /Play song/i }));
    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });

    Object.defineProperty(audio, "duration", {
      configurable: true,
      value: 180,
    });
    audio.currentTime = 42.5;
    fireEvent.timeUpdate(audio);

    // Flush via beforeunload / unmount (simulating page reload)
    fireEvent(window, new Event("beforeunload"));
    unmount();

    const savedRaw = window.sessionStorage.getItem(MUSIC_TRACK_SESSION_KEY);
    expect(savedRaw).not.toBeNull();
    const saved = JSON.parse(savedRaw!);
    expect(saved.songId).toBe(playingSong.id);
    expect(saved.currentTime).toBeCloseTo(42.5, 2);

    // Remount on /articles after reload -> restores the exact song at 42.5s and resumes playback
    playSpy.mockClear();
    const reloaded = render(
      <MemoryRouter initialEntries={["/articles"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );

    const reloadedAudio = reloaded.container.querySelector(
      "audio",
    ) as HTMLAudioElement;
    expect(reloadedAudio.getAttribute("src")).toBe(playingSong.audio_url);

    Object.defineProperty(reloadedAudio, "duration", {
      configurable: true,
      value: 180,
    });
    fireEvent.loadedMetadata(reloadedAudio);

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(reloadedAudio.currentTime).toBeCloseTo(42.5, 2);
    });

    reloaded.unmount();
  });

  it("randomly plays a fresh song on home page reload instead of resuming the interrupted track", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    window.sessionStorage.setItem(
      MUSIC_TRACK_SESSION_KEY,
      JSON.stringify({ songId: "song-2", currentTime: 42.5 }),
    );

    const playSpy = vi.fn().mockResolvedValue(undefined);
    const pauseSpy = vi.fn();
    window.HTMLMediaElement.prototype.play = playSpy;
    window.HTMLMediaElement.prototype.pause = pauseSpy;

    const RouteNav = () => {
      const navigate = useNavigate();
      return (
        <button type="button" onClick={() => navigate("/articles")}>
          Leave home to articles
        </button>
      );
    };

    const { container } = render(
      <MemoryRouter initialEntries={["/"]}>
        <RouteNav />
        <MusicPlayer />
      </MemoryRouter>,
    );

    const audio = container.querySelector("audio") as HTMLAudioElement;
    // Picks a fresh random song (not song-2) starting at 0s and plays automatically
    expect(audio.getAttribute("src")).not.toBe(songs[1].audio_url);
    expect(audio.currentTime).toBe(0);

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(audio.volume).toBeCloseTo(0.25, 2);
    });

    // Leaving home to a non-default page without manual Play fades out and pauses
    fireEvent.click(
      screen.getByRole("button", { name: /Leave home to articles/i }),
    );
    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(audio.volume).toBe(0);
    });
  });

  it("pauses when tab is changed or browser is minimized and resumes when returning if allowed", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const playSpy = vi.fn().mockResolvedValue(undefined);
    const pauseSpy = vi.fn();
    window.HTMLMediaElement.prototype.play = playSpy;
    window.HTMLMediaElement.prototype.pause = pauseSpy;

    const { container } = render(
      <MemoryRouter initialEntries={["/read/quiet-inquiry"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );
    const audio = container.querySelector("audio") as HTMLAudioElement;

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(audio.volume).toBeCloseTo(0.25, 2);
    });

    // Switch tab / minimize browser -> fades out & pauses, without setting session preference to paused
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    fireEvent(document, new Event("visibilitychange"));

    await waitFor(() => {
      expect(pauseSpy).toHaveBeenCalledTimes(1);
      expect(audio.volume).toBe(0);
    });
    expect(window.sessionStorage.getItem(MUSIC_SESSION_STORAGE_KEY)).toBeNull();

    // Return to website tab -> resumes playing with fade-in
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    fireEvent(document, new Event("visibilitychange"));

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(2);
      expect(audio.volume).toBeCloseTo(0.25, 2);
    });
  });

  it("does not play when opened in a hidden background tab until the user visits the tab", async () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });

    const playSpy = vi.fn().mockResolvedValue(undefined);
    window.HTMLMediaElement.prototype.play = playSpy;

    render(
      <MemoryRouter initialEntries={["/read/quiet-inquiry"]}>
        <MusicPlayer />
      </MemoryRouter>,
    );

    await new Promise((r) => setTimeout(r, 40));
    expect(playSpy).not.toHaveBeenCalled();

    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    fireEvent(document, new Event("visibilitychange"));

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });
  });
});

describe("AdminSongs", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(adminAuthHook, "useAdminAuth").mockReturnValue({
      session: { user: { id: "u1", email: "admin@example.com" } },
      logout: vi.fn(),
    } as unknown as ReturnType<typeof adminAuthHook.useAdminAuth>);
  });

  it("lists songs and toggles published/draft status and adds an MP3 URL entry", async () => {
    const songs = [
      {
        id: "s1",
        title: "Morning Flute",
        artist: "Sanctuary",
        audio_url: "https://example.com/morning.mp3",
        storage_path: null,
        status: "draft" as const,
      },
    ];
    vi.spyOn(songsApi, "listAdminSongsPage").mockResolvedValue({
      items: songs,
      totalCount: 1,
    });
    const updateSpy = vi.spyOn(songsApi, "updateSong").mockResolvedValue({
      ...songs[0],
      status: "published",
    });
    const createSpy = vi.spyOn(songsApi, "createSong").mockResolvedValue({
      id: "s2",
      title: "Evening Bells",
      artist: "",
      audio_url: "https://example.com/bells.mp3",
      status: "published",
    });

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/admin/songs"]}>
          <AdminSongs />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Morning Flute")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Publish$/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith("s1", {
        status: "published",
        published_at: undefined,
      });
    });

    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Evening Bells" },
    });
    fireEvent.change(screen.getByLabelText(/external MP3 URL/i), {
      target: { value: "https://example.com/bells.mp3" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Add to library/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        title: "Evening Bells",
        artist: "",
        audio_url: "https://example.com/bells.mp3",
        status: "published",
      });
    });
  });

  it("parses .m3u playlists and uploads remote and paired local MP3 entries", async () => {
    const parsed = parseM3uPlaylist(
      [
        "#EXTM3U",
        "#EXTINF:210,Bansuri Ensemble - Dusk Peace",
        "https://cdn.example.com/dusk-peace.mp3",
        "#EXTINF:185,Silence At Dawn",
        "C:\\Music\\silence-at-dawn.mp3",
      ].join("\n"),
    );

    expect(parsed).toEqual([
      {
        title: "Dusk Peace",
        artist: "Bansuri Ensemble",
        location: "https://cdn.example.com/dusk-peace.mp3",
        isRemoteUrl: true,
      },
      {
        title: "Silence At Dawn",
        artist: "",
        location: "C:\\Music\\silence-at-dawn.mp3",
        isRemoteUrl: false,
      },
    ]);

    vi.spyOn(songsApi, "listAdminSongsPage").mockResolvedValue({
      items: [],
      totalCount: 0,
    });
    const uploadSpy = vi
      .spyOn(supabaseLib, "uploadSongAudio")
      .mockResolvedValue({
        publicUrl: "https://supa.example/song-audio/silence.mp3",
        storagePath: "silence.mp3",
      });
    const createSpy = vi
      .spyOn(songsApi, "createSong")
      .mockImplementation(async (input) => ({
        id: `id-${input.title}`,
        title: input.title,
        artist: input.artist ?? "",
        audio_url: input.audio_url,
        storage_path: input.storage_path ?? null,
        status: input.status,
      }));

    const queryClient = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/admin/songs"]}>
          <AdminSongs />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const fileInput = container.querySelector(
      "#song-mp3-file",
    ) as HTMLInputElement;
    const m3uFile = new File(
      [
        [
          "#EXTM3U",
          "#EXTINF:210,Bansuri Ensemble - Dusk Peace",
          "https://cdn.example.com/dusk-peace.mp3",
          "#EXTINF:185,Silence At Dawn",
          "silence-at-dawn.mp3",
        ].join("\n"),
      ],
      "sanctuary.m3u",
      { type: "audio/x-mpegurl" },
    );
    const localMp3 = new File(["fake-mp3"], "silence-at-dawn.mp3", {
      type: "audio/mpeg",
    });

    fireEvent.change(fileInput, {
      target: { files: [m3uFile, localMp3] },
    });

    expect(await screen.findByText(/2 tracks ready/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Add to library/i }));

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(localMp3);
      expect(createSpy).toHaveBeenCalledTimes(2);
    });

    expect(createSpy).toHaveBeenNthCalledWith(1, {
      title: "Dusk Peace",
      artist: "Bansuri Ensemble",
      audio_url: "https://cdn.example.com/dusk-peace.mp3",
      status: "published",
    });
    expect(createSpy).toHaveBeenNthCalledWith(2, {
      title: "Silence At Dawn",
      artist: "",
      audio_url: "https://supa.example/song-audio/silence.mp3",
      storage_path: "silence.mp3",
      status: "published",
    });
  });
});
