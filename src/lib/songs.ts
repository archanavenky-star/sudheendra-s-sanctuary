import type { PagedResult } from "@/data/content";
import {
  deleteSongAudios,
  isSupabaseConfigured,
  supabaseFetch,
  supabaseFetchWithCount,
} from "@/lib/supabase";

export type SongStatus = "draft" | "published";

export interface Song {
  id: string;
  title: string;
  artist: string;
  audio_url: string;
  storage_path?: string | null;
  status: SongStatus;
  published_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SongInput {
  title: string;
  artist?: string;
  audio_url: string;
  storage_path?: string | null;
  status: SongStatus;
  published_at?: string | null;
}

/**
 * Maximum output volume on the audio element (25% ceiling for gentle ambient listening).
 */
export const MAX_PLAYER_VOLUME = 0.25;
export const NO_REPEAT_SONG_WINDOW = 5;

export function clampAudioVolume(rawVolume: number): number {
  if (!Number.isFinite(rawVolume)) return MAX_PLAYER_VOLUME;
  return Math.min(MAX_PLAYER_VOLUME, Math.max(0, rawVolume));
}

export function sliderPercentToVolume(sliderPercent: number): number {
  if (!Number.isFinite(sliderPercent)) return MAX_PLAYER_VOLUME;
  const clampedPercent = Math.min(100, Math.max(0, sliderPercent));
  return clampAudioVolume((clampedPercent / 100) * MAX_PLAYER_VOLUME);
}

/**
 * Picks a random next song while ensuring the same song is not repeated within 5 songs
 * (or N - 1 when fewer than 6 published songs exist).
 */
export function pickNextSong(
  songs: Song[],
  recentSongIds: string[],
  currentSongId?: string,
  rng: () => number = Math.random,
): Song | null {
  if (songs.length === 0) return null;
  if (songs.length === 1) return songs[0];

  const windowSize = Math.min(NO_REPEAT_SONG_WINDOW, songs.length - 1);
  const history =
    currentSongId && recentSongIds[recentSongIds.length - 1] !== currentSongId
      ? [...recentSongIds, currentSongId]
      : recentSongIds;
  const blockedIds = new Set(history.slice(-windowSize));

  const eligible = songs.filter((song) => !blockedIds.has(song.id));
  const pool =
    eligible.length > 0
      ? eligible
      : songs.filter((song) => song.id !== currentSongId);
  const finalPool = pool.length > 0 ? pool : songs;

  const index = Math.min(
    finalPool.length - 1,
    Math.max(0, Math.floor(rng() * finalPool.length)),
  );
  return finalPool[index];
}

export function appendSongHistory(
  recentSongIds: string[],
  songId: string,
): string[] {
  const next = [...recentSongIds, songId];
  return next.slice(-Math.max(NO_REPEAT_SONG_WINDOW * 2, 10));
}

interface SongRow {
  id: string;
  title: string;
  artist?: string | null;
  audio_url: string;
  storage_path?: string | null;
  status: SongStatus;
  published_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

const fromRow = (row: SongRow): Song => ({
  id: row.id,
  title: row.title,
  artist: row.artist ?? "",
  audio_url: row.audio_url,
  storage_path: row.storage_path ?? null,
  status: row.status === "published" ? "published" : "draft",
  published_at: row.published_at ?? null,
  created_at: row.created_at,
  updated_at: row.updated_at,
});

const toRow = (input: SongInput) => ({
  title: input.title.trim(),
  artist: (input.artist ?? "").trim(),
  audio_url: input.audio_url.trim(),
  storage_path: input.storage_path || null,
  status: input.status,
  published_at:
    input.status === "published"
      ? input.published_at || new Date().toISOString()
      : null,
});

const sanitizePostgrestSearch = (query: string) =>
  query
    .trim()
    .replace(/[,()*%]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function deriveSongTitleFromFilename(filename: string): string {
  return filename
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ParsedM3uEntry {
  title: string;
  artist: string;
  location: string;
  isRemoteUrl: boolean;
}

const deriveTitleFromLocation = (location: string): string => {
  const withoutQuery = location.split(/[?#]/)[0] || location;
  const lastSegment = withoutQuery.split(/[/\\]/).filter(Boolean).pop() || "";
  let decoded = lastSegment;
  try {
    decoded = decodeURIComponent(lastSegment);
  } catch {
    // Keep raw segment if URI decoding fails
  }
  return deriveSongTitleFromFilename(decoded) || "Untitled Track";
};

/**
 * Parses an .m3u / .m3u8 playlist into track entries (preserving #EXTINF / #EXTART metadata).
 */
export function parseM3uPlaylist(content: string): ParsedM3uEntry[] {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/);
  const entries: ParsedM3uEntry[] = [];
  let pendingTitle = "";
  let pendingArtist = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith("#")) {
      if (/^#EXTINF:/i.test(line)) {
        const commaIdx = line.indexOf(",");
        if (commaIdx !== -1) {
          const display = line.slice(commaIdx + 1).trim();
          const dashSplit = display.match(/^(.+?)\s+[-–]\s+(.+)$/);
          if (dashSplit) {
            if (!pendingArtist) pendingArtist = dashSplit[1].trim();
            pendingTitle = dashSplit[2].trim();
          } else if (display) {
            pendingTitle = display;
          }
        }
      } else if (/^#EXTART:/i.test(line)) {
        const art = line.slice(8).trim();
        if (art) pendingArtist = art;
      }
      continue;
    }

    const isRemoteUrl = /^https?:\/\//i.test(line);
    entries.push({
      title: pendingTitle || deriveTitleFromLocation(line),
      artist: pendingArtist,
      location: line,
      isRemoteUrl,
    });
    pendingTitle = "";
    pendingArtist = "";
  }

  return entries;
}

export async function listPublishedSongs(): Promise<Song[]> {
  if (!isSupabaseConfigured) return [];
  const rows = await supabaseFetch<SongRow[]>(
    "/rest/v1/songs?select=*&status=eq.published&order=created_at.desc",
  );
  return rows.map(fromRow);
}

export async function listAdminSongsPage(options: {
  page: number;
  pageSize?: number;
  search?: string;
  status?: SongStatus | "all";
}): Promise<PagedResult<Song>> {
  const pageSize = options.pageSize ?? 20;
  const page = Math.max(1, options.page);
  const offset = (page - 1) * pageSize;

  const params = new URLSearchParams({
    select: "*",
    order: "updated_at.desc",
    limit: String(pageSize),
    offset: String(offset),
  });

  if (options.status && options.status !== "all") {
    params.set("status", `eq.${options.status}`);
  }

  const cleanSearch = options.search
    ? sanitizePostgrestSearch(options.search)
    : "";
  if (cleanSearch) {
    params.set(
      "or",
      `(title.ilike.*${cleanSearch}*,artist.ilike.*${cleanSearch}*)`,
    );
  }

  const { data, count } = await supabaseFetchWithCount<SongRow[]>(
    `/rest/v1/songs?${params.toString()}`,
  );
  return { items: data.map(fromRow), totalCount: count };
}

export async function createSong(input: SongInput): Promise<Song> {
  const rows = await supabaseFetch<SongRow[]>("/rest/v1/songs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(toRow(input)),
  });
  return fromRow(rows[0]);
}

export async function updateSong(
  id: string,
  input: Partial<SongInput>,
): Promise<Song> {
  const payload: Record<string, unknown> = {};
  if (input.title !== undefined) payload.title = input.title.trim();
  if (input.artist !== undefined) payload.artist = input.artist.trim();
  if (input.audio_url !== undefined) payload.audio_url = input.audio_url.trim();
  if (input.storage_path !== undefined)
    payload.storage_path = input.storage_path || null;
  if (input.status !== undefined) {
    payload.status = input.status;
    payload.published_at =
      input.status === "published"
        ? input.published_at || new Date().toISOString()
        : null;
  }

  const rows = await supabaseFetch<SongRow[]>(
    `/rest/v1/songs?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(payload),
    },
  );
  return fromRow(rows[0]);
}

export async function deleteSong(
  id: string,
  storagePath?: string | null,
  audioUrl?: string | null,
): Promise<void> {
  let pathsToDelete: Array<string | null | undefined> = [storagePath, audioUrl];

  if (storagePath === undefined && audioUrl === undefined) {
    try {
      const existing = await supabaseFetch<
        Array<Pick<Song, "storage_path" | "audio_url">>
      >(
        `/rest/v1/songs?id=eq.${encodeURIComponent(id)}&select=storage_path,audio_url`,
      );
      if (Array.isArray(existing)) {
        pathsToDelete = existing.flatMap((row) => [
          row.storage_path,
          row.audio_url,
        ]);
      }
    } catch {
      // Proceed with row deletion even if metadata pre-fetch fails.
    }
  }

  await supabaseFetch(`/rest/v1/songs?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  await deleteSongAudios(pathsToDelete);
}

export async function bulkUpdateSongStatus(
  items: Array<Pick<Song, "id" | "published_at">>,
  status: SongStatus,
): Promise<void> {
  if (items.length === 0) return;

  const patchIds = async (
    ids: string[],
    payload: { status: SongStatus; published_at?: string | null },
  ) => {
    if (ids.length === 0) return;
    const filter = ids.map((id) => encodeURIComponent(id)).join(",");
    await supabaseFetch(`/rest/v1/songs?id=in.(${filter})`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  };

  if (status === "draft") {
    await patchIds(
      items.map((item) => item.id),
      { status: "draft", published_at: null },
    );
    return;
  }

  const withPublishedAt = items
    .filter((item) => Boolean(item.published_at))
    .map((item) => item.id);
  const withoutPublishedAt = items
    .filter((item) => !item.published_at)
    .map((item) => item.id);

  await Promise.all([
    patchIds(withPublishedAt, { status: "published" }),
    patchIds(withoutPublishedAt, {
      status: "published",
      published_at: new Date().toISOString(),
    }),
  ]);
}

export async function bulkDeleteSongs(
  items: Array<Pick<Song, "id" | "storage_path"> & { audio_url?: string }>,
): Promise<void> {
  if (items.length === 0) return;
  const filter = items.map((item) => encodeURIComponent(item.id)).join(",");
  await supabaseFetch(`/rest/v1/songs?id=in.(${filter})`, {
    method: "DELETE",
  });
  await deleteSongAudios(
    items.flatMap((item) => [item.storage_path, item.audio_url]),
  );
}
