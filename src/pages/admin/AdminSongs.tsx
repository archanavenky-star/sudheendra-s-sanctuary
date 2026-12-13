import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Check,
  Edit3,
  Music,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import LoadingState from "@/components/LoadingState";
import PagePagination from "@/components/PagePagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useInvalidateSongs } from "@/hooks/use-songs";
import {
  bulkDeleteSongs,
  bulkUpdateSongStatus,
  createSong,
  deleteSong,
  deriveSongTitleFromFilename,
  listAdminSongsPage,
  parseM3uPlaylist,
  updateSong,
  type Song,
  type SongStatus,
} from "@/lib/songs";
import { uploadSongAudio } from "@/lib/supabase";

const ADMIN_SONGS_PAGE_SIZE = 20;

type SongFilterTab = "all" | SongStatus;

const isMp3File = (file: File) => {
  const lower = file.name.toLowerCase();
  return (
    lower.endsWith(".mp3") ||
    file.type === "audio/mpeg" ||
    file.type === "audio/mp3"
  );
};

const isM3uFile = (file: File) => {
  const lower = file.name.toLowerCase();
  return (
    lower.endsWith(".m3u") ||
    lower.endsWith(".m3u8") ||
    file.type === "audio/x-mpegurl" ||
    file.type === "application/vnd.apple.mpegurl"
  );
};

type QueuedSongItem =
  | { kind: "file"; file: File; title: string; artist: string }
  | { kind: "url"; url: string; title: string; artist: string };

const readTextFile = async (file: File): Promise<string> => {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
};

const AdminSongs = () => {
  const { toast } = useToast();
  const invalidateSongs = useInvalidateSongs();

  const [songs, setSongs] = useState<Song[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [statusTab, setStatusTab] = useState<SongFilterTab>("all");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add song form state
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [newStatus, setNewStatus] = useState<SongStatus>("published");
  const [queuedItems, setQueuedItems] = useState<QueuedSongItem[]>([]);
  const [unmatchedLocalCount, setUnmatchedLocalCount] = useState(0);
  const [audioUrlInput, setAudioUrlInput] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Row & bulk actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState<SongStatus | "delete" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editArtist, setEditArtist] = useState("");

  const requestIdRef = useRef(0);

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setDebouncedSearch("");
      return;
    }
    const timer = window.setTimeout(() => setDebouncedSearch(trimmed), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadSongs = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    try {
      const result = await listAdminSongsPage({
        page,
        pageSize: ADMIN_SONGS_PAGE_SIZE,
        search: debouncedSearch,
        status: statusTab,
      });
      if (requestId !== requestIdRef.current) return;
      setSongs(result.items);
      setTotalCount(result.totalCount);
      setSelectedIds(new Set());
      setError(null);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(err instanceof Error ? err.message : "Could not load songs.");
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [page, debouncedSearch, statusTab]);

  useEffect(() => {
    void loadSongs();
  }, [loadSongs]);

  const pageCount = Math.max(1, Math.ceil(totalCount / ADMIN_SONGS_PAGE_SIZE));
  useEffect(() => {
    if (!loading && page > pageCount) {
      setPage(pageCount);
    }
  }, [loading, page, pageCount]);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    if (picked.length === 0) return;

    const m3uFiles = picked.filter(isM3uFile);
    const mp3Files = picked.filter(isMp3File);
    if (m3uFiles.length + mp3Files.length < picked.length) {
      toast({
        title: "Only MP3 or M3U files supported",
        description: "Unsupported files were skipped.",
        variant: "destructive",
      });
    }
    if (m3uFiles.length === 0 && mp3Files.length === 0) return;

    const mp3Pool = new Map<string, File>();
    mp3Files.forEach((mp3) => {
      mp3Pool.set(mp3.name.toLowerCase(), mp3);
    });

    const nextQueue: QueuedSongItem[] = [];
    let skippedLocal = 0;

    for (const playlistFile of m3uFiles) {
      const content = await readTextFile(playlistFile);
      const entries = parseM3uPlaylist(content);
      for (const entry of entries) {
        if (entry.isRemoteUrl) {
          nextQueue.push({
            kind: "url",
            url: entry.location,
            title: entry.title,
            artist: entry.artist,
          });
        } else {
          const basename =
            entry.location.split(/[/\\]/).filter(Boolean).pop()?.toLowerCase() ||
            "";
          const matchedFile = basename ? mp3Pool.get(basename) : undefined;
          if (matchedFile) {
            mp3Pool.delete(basename);
            nextQueue.push({
              kind: "file",
              file: matchedFile,
              title: entry.title,
              artist: entry.artist,
            });
          } else {
            skippedLocal += 1;
          }
        }
      }
    }

    for (const remainingMp3 of mp3Pool.values()) {
      nextQueue.push({
        kind: "file",
        file: remainingMp3,
        title: deriveSongTitleFromFilename(remainingMp3.name),
        artist: "",
      });
    }

    setQueuedItems(nextQueue);
    setUnmatchedLocalCount(skippedLocal);
    if (nextQueue.length === 1 && !title.trim()) {
      setTitle(nextQueue[0].title);
      if (nextQueue[0].artist && !artist.trim()) {
        setArtist(nextQueue[0].artist);
      }
    }
  };

  const resetForm = () => {
    setTitle("");
    setArtist("");
    setQueuedItems([]);
    setUnmatchedLocalCount(0);
    setAudioUrlInput("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleAddSongs = async (event: FormEvent) => {
    event.preventDefault();
    if (uploading) return;

    if (queuedItems.length === 0 && !audioUrlInput.trim()) {
      setError(
        unmatchedLocalCount > 0
          ? "Local file paths in the .m3u playlist need their matching .mp3 files selected too (or use HTTP/HTTPS URLs in the .m3u)."
          : "Choose .mp3 or .m3u playlist files, or paste an MP3 URL.",
      );
      return;
    }

    setUploading(true);
    setError(null);
    try {
      if (queuedItems.length > 0) {
        for (let i = 0; i < queuedItems.length; i++) {
          const item = queuedItems[i];
          const songTitle =
            queuedItems.length === 1 && title.trim()
              ? title.trim()
              : item.title || `Track ${i + 1}`;
          const songArtist =
            queuedItems.length === 1 && artist.trim()
              ? artist.trim()
              : item.artist || artist.trim();

          if (item.kind === "file") {
            const { publicUrl, storagePath } = await uploadSongAudio(item.file);
            await createSong({
              title: songTitle,
              artist: songArtist,
              audio_url: publicUrl,
              storage_path: storagePath,
              status: newStatus,
            });
          } else {
            await createSong({
              title: songTitle,
              artist: songArtist,
              audio_url: item.url,
              status: newStatus,
            });
          }
        }
        toast({
          title:
            queuedItems.length === 1
              ? "Song added"
              : `${queuedItems.length} songs added`,
          description:
            unmatchedLocalCount > 0
              ? `Saved as ${newStatus}. Skipped ${unmatchedLocalCount} unmatched local path(s).`
              : `Saved as ${newStatus}.`,
        });
      } else {
        const rawUrl = audioUrlInput.trim();
        await createSong({
          title: title.trim() || "Untitled Track",
          artist: artist.trim(),
          audio_url: rawUrl,
          status: newStatus,
        });
        toast({
          title: "Song added",
          description: `Saved as ${newStatus}.`,
        });
      }

      resetForm();
      setPage(1);
      await Promise.all([loadSongs(), invalidateSongs()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add song.");
    } finally {
      setUploading(false);
    }
  };

  const handleToggleStatus = async (song: Song) => {
    if (busyId) return;
    const nextStatus: SongStatus =
      song.status === "published" ? "draft" : "published";
    setBusyId(song.id);
    try {
      await updateSong(song.id, {
        status: nextStatus,
        published_at: song.published_at,
      });
      await Promise.all([loadSongs(), invalidateSongs()]);
      toast({
        title: nextStatus === "published" ? "Song published" : "Moved to draft",
        description: song.title,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update song status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSong = async (song: Song) => {
    if (busyId) return;
    if (!window.confirm(`Delete "${song.title}"? This cannot be undone.`)) {
      return;
    }
    setBusyId(song.id);
    try {
      await deleteSong(song.id, song.storage_path, song.audio_url);
      await Promise.all([loadSongs(), invalidateSongs()]);
      toast({ title: "Song deleted", description: song.title });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete song.");
    } finally {
      setBusyId(null);
    }
  };

  const startEdit = (song: Song) => {
    setEditingId(song.id);
    setEditTitle(song.title);
    setEditArtist(song.artist);
  };

  const saveEdit = async (song: Song) => {
    if (!editTitle.trim() || busyId) return;
    setBusyId(song.id);
    try {
      await updateSong(song.id, {
        title: editTitle.trim(),
        artist: editArtist.trim(),
      });
      setEditingId(null);
      await Promise.all([loadSongs(), invalidateSongs()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save song.");
    } finally {
      setBusyId(null);
    }
  };

  const selectedSongs = songs.filter((song) => selectedIds.has(song.id));
  const allVisibleSelected =
    songs.length > 0 && selectedSongs.length === songs.length;
  const someVisibleSelected =
    selectedSongs.length > 0 && selectedSongs.length < songs.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(songs.map((song) => song.id)));
    }
  };

  const applyBulkStatus = async (status: SongStatus) => {
    if (selectedSongs.length === 0 || bulkBusy) return;
    setBulkBusy(status);
    try {
      await bulkUpdateSongStatus(selectedSongs, status);
      setSelectedIds(new Set());
      await Promise.all([loadSongs(), invalidateSongs()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not mark selected songs as ${status}.`,
      );
    } finally {
      setBulkBusy(null);
    }
  };

  const applyBulkDelete = async () => {
    if (selectedSongs.length === 0 || bulkBusy) return;
    const label = selectedSongs.length === 1 ? "song" : "songs";
    if (
      !window.confirm(
        `Delete ${selectedSongs.length} selected ${label}? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBulkBusy("delete");
    try {
      await bulkDeleteSongs(selectedSongs);
      setSelectedIds(new Set());
      await Promise.all([loadSongs(), invalidateSongs()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete selected songs.",
      );
    } finally {
      setBulkBusy(null);
    }
  };

  return (
    <AdminLayout>
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div>
          <h1 className="mt-2 font-heading text-5xl text-primary">Music</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Upload ambient MP3 tracks. Published songs play softly at random
            without repeating within 5 songs.
          </p>
        </div>
        <div className="relative w-full sm:w-72 md:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search songs…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {/* Add MP3 Song Card */}
      <form
        onSubmit={(e) => void handleAddSongs(e)}
        className="mt-8 border border-border/80 bg-card/40 p-6"
      >
        <div className="flex items-center gap-2 text-primary">
          <Music className="h-4 w-4" />
          <h2 className="font-heading text-2xl">Add MP3 Songs or M3U Playlist</h2>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <Label htmlFor="song-mp3-file">MP3 / M3U File(s)</Label>
            <div className="mt-1.5 flex items-center gap-3">
              <input
                ref={fileInputRef}
                id="song-mp3-file"
                type="file"
                accept=".mp3,.m3u,.m3u8,audio/mpeg,audio/x-mpegurl,application/vnd.apple.mpegurl"
                multiple
                onChange={(e) => void handleFileChange(e)}
                className="sr-only"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="mr-2 h-4 w-4" />
                {queuedItems.length > 0
                  ? `${queuedItems.length} ${queuedItems.length === 1 ? "track" : "tracks"} ready`
                  : "Choose .mp3 or .m3u"}
              </Button>
              {(queuedItems.length > 0 || unmatchedLocalCount > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setQueuedItems([]);
                    setUnmatchedLocalCount(0);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="text-xs text-muted-foreground hover:text-primary"
                >
                  Clear
                </button>
              )}
            </div>
            {queuedItems.length > 1 && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                Titles and artists will be taken from playlist tags or filenames.
              </p>
            )}
            {unmatchedLocalCount > 0 && (
              <p className="mt-1.5 text-xs text-amber-700">
                {unmatchedLocalCount} local playlist path(s) had no matching .mp3 file selected and will be skipped.
              </p>
            )}
          </div>

          <div className="md:col-span-3">
            <Label htmlFor="song-title">Title</Label>
            <Input
              id="song-title"
              className="mt-1.5"
              placeholder={
                queuedItems.length > 1
                  ? "Auto from playlist / filenames"
                  : "e.g. Morning Raga"
              }
              disabled={queuedItems.length > 1}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="md:col-span-2">
            <Label htmlFor="song-artist">Artist (optional)</Label>
            <Input
              id="song-artist"
              className="mt-1.5"
              placeholder="Optional"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
            />
          </div>

          <div className="md:col-span-2">
            <Label htmlFor="song-status">Status</Label>
            <select
              id="song-status"
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as SongStatus)}
              className="mt-1.5 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1 sm:max-w-md">
            <Label htmlFor="song-audio-url" className="text-xs text-muted-foreground">
              Or paste an external MP3 URL
            </Label>
            <Input
              id="song-audio-url"
              type="url"
              className="mt-1"
              placeholder="https://.../track.mp3"
              disabled={queuedItems.length > 0}
              value={audioUrlInput}
              onChange={(e) => setAudioUrlInput(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={uploading}>
            <Plus className="mr-2 h-4 w-4" />
            {uploading ? "Uploading…" : "Add to library"}
          </Button>
        </div>
      </form>

      <Tabs
        value={statusTab}
        onValueChange={(value) => {
          setStatusTab(value as SongFilterTab);
          setPage(1);
        }}
        className="mt-8"
      >
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="all" className="px-4 py-2">
            All
          </TabsTrigger>
          <TabsTrigger value="published" className="px-4 py-2">
            Published
          </TabsTrigger>
          <TabsTrigger value="draft" className="px-4 py-2">
            Drafts
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {error && (
        <div className="mt-6 border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : (
        <>
          {selectedSongs.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-primary/25 bg-primary/5 px-4 py-3">
              <p className="text-sm font-medium text-primary">
                {selectedSongs.length}{" "}
                {selectedSongs.length === 1 ? "song" : "songs"} selected
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={Boolean(bulkBusy)}
                  onClick={() => void applyBulkStatus("published")}
                >
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  {bulkBusy === "published" ? "Publishing…" : "Publish"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(bulkBusy)}
                  onClick={() => void applyBulkStatus("draft")}
                >
                  {bulkBusy === "draft" ? "Updating…" : "Move to draft"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(bulkBusy)}
                  onClick={() => void applyBulkDelete()}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  {bulkBusy === "delete" ? "Deleting…" : "Delete"}
                </Button>
              </div>
            </div>
          )}

          {songs.length > 0 && (
            <div className="mt-6 flex items-center gap-3 border-b border-border pb-3">
              <Checkbox
                id="select-all-songs"
                checked={
                  allVisibleSelected
                    ? true
                    : someVisibleSelected
                      ? "indeterminate"
                      : false
                }
                onCheckedChange={toggleSelectAll}
                aria-label="Select all songs on this page"
              />
              <label
                htmlFor="select-all-songs"
                className="cursor-pointer text-xs uppercase tracking-[0.16em] text-muted-foreground"
              >
                Select all on page
              </label>
            </div>
          )}

          <div className="divide-y divide-border">
            {songs.length === 0 ? (
              <p className="py-16 font-heading text-2xl italic text-muted-foreground">
                No songs yet.
              </p>
            ) : (
              songs.map((song) => {
                const isEditing = editingId === song.id;
                return (
                  <div
                    key={song.id}
                    className="flex flex-col justify-between gap-4 py-5 lg:flex-row lg:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <Checkbox
                        checked={selectedIds.has(song.id)}
                        onCheckedChange={(checked) => {
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (checked) next.add(song.id);
                            else next.delete(song.id);
                            return next;
                          });
                        }}
                        aria-label={`Select ${song.title}`}
                        className="mt-1.5"
                      />
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <Input
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              aria-label="Edit song title"
                              className="max-w-xs"
                            />
                            <Input
                              value={editArtist}
                              onChange={(e) => setEditArtist(e.target.value)}
                              aria-label="Edit artist"
                              placeholder="Artist"
                              className="max-w-[200px]"
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={busyId === song.id}
                              onClick={() => void saveEdit(song)}
                            >
                              <Check className="mr-1 h-3.5 w-3.5" />
                              Save
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingId(null)}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h3 className="font-heading text-2xl text-foreground">
                                {song.title}
                              </h3>
                              <Badge
                                variant={
                                  song.status === "published"
                                    ? "default"
                                    : "secondary"
                                }
                              >
                                {song.status}
                              </Badge>
                            </div>
                            {song.artist && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                {song.artist}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <audio
                        controls
                        preload="none"
                        src={song.audio_url}
                        className="h-9 max-w-[250px]"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === song.id}
                        onClick={() => void handleToggleStatus(song)}
                      >
                        {song.status === "published"
                          ? "Move to draft"
                          : "Publish"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyId === song.id}
                        onClick={() => startEdit(song)}
                        aria-label={`Edit ${song.title}`}
                      >
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyId === song.id}
                        onClick={() => void handleDeleteSong(song)}
                        aria-label={`Delete ${song.title}`}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <PagePagination
            page={page}
            pageCount={pageCount}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </>
      )}
    </AdminLayout>
  );
};

export default AdminSongs;
