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
import { MemoryRouter } from "react-router-dom";
import MusicPlayer from "@/components/MusicPlayer";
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
  it("caps audio volume at 25%", () => {
    expect(MAX_PLAYER_VOLUME).toBe(0.25);
    expect(clampAudioVolume(1)).toBe(0.25);
    expect(clampAudioVolume(0.5)).toBe(0.25);
    expect(clampAudioVolume(0.12)).toBe(0.12);
    expect(clampAudioVolume(-0.3)).toBe(0);

    expect(sliderPercentToVolume(100)).toBe(0.25);
    expect(sliderPercentToVolume(150)).toBe(0.25);
    expect(sliderPercentToVolume(80)).toBeCloseTo(0.2, 5);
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

    const { container } = render(<MusicPlayer />);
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
    expect(screen.getByText("20%")).toBeInTheDocument();

    const audio = container.querySelector("audio") as HTMLAudioElement;
    expect(audio.volume).toBeLessThanOrEqual(0.25);

    // Ensure external/direct attempts to boost audio volume past 25% are clamped
    audio.volume = 0.9;
    fireEvent.volumeChange(audio);
    expect(audio.volume).toBe(0.25);

    fireEvent.click(
      screen.getByRole("button", { name: /Collapse music player/i }),
    );
    expect(
      screen.getByRole("button", { name: /Open music player/i }),
    ).toBeInTheDocument();
  });

  it("plays audio and advances to a different random track", () => {
    const songs = makeSongs(6);
    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: songs,
      isLoading: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const { container } = render(<MusicPlayer />);
    fireEvent.click(screen.getByRole("button", { name: /Open music player/i }));

    const audio = container.querySelector("audio") as HTMLAudioElement;
    const initialSrc = audio.getAttribute("src");

    fireEvent.click(screen.getByRole("button", { name: /Play song/i }));
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Next random song/i }));
    const nextSrc = audio.getAttribute("src");
    expect(nextSrc).not.toBe(initialSrc);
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
