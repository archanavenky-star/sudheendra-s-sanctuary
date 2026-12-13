import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import * as adminAuthHook from "@/hooks/use-admin-auth";
import * as supabaseLib from "@/lib/supabase";
import * as blogLib from "@/lib/blog";
import * as songsLib from "@/lib/songs";
import AdminEditor from "@/pages/admin/AdminEditor";

describe("Supabase storage cleanup on delete", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(adminAuthHook, "useAdminAuth").mockReturnValue({
      session: { user: { id: "u1", email: "admin@example.com" } },
      logout: vi.fn(),
    } as unknown as ReturnType<typeof adminAuthHook.useAdminAuth>);
  });

  it("extracts object paths for song-audio and blog-images URLs while ignoring external URLs", () => {
    expect(
      supabaseLib.extractStoragePath(
        "https://proj.supabase.co/storage/v1/object/public/song-audio/1700-abc-flute%20raga.mp3?download=",
        "song-audio",
      ),
    ).toBe("1700-abc-flute raga.mp3");

    expect(
      supabaseLib.extractStoragePath(
        "https://proj.supabase.co/storage/v1/object/public/blog-images/1700-def-cover.jpg",
        "blog-images",
      ),
    ).toBe("1700-def-cover.jpg");

    expect(
      supabaseLib.extractStoragePath(
        "https://upload.wikimedia.org/example.jpg",
        "blog-images",
      ),
    ).toBeNull();
  });

  it("deletes song-audio objects from storage when deleting single or multiple songs", async () => {
    const deleteAudiosSpy = vi
      .spyOn(supabaseLib, "deleteSongAudios")
      .mockResolvedValue(undefined);
    vi.spyOn(supabaseLib, "supabaseFetch").mockResolvedValue(undefined);

    await songsLib.deleteSong(
      "song-1",
      "1700-track-1.mp3",
      "https://proj.supabase.co/storage/v1/object/public/song-audio/1700-track-1.mp3",
    );
    expect(deleteAudiosSpy).toHaveBeenCalledWith([
      "1700-track-1.mp3",
      "https://proj.supabase.co/storage/v1/object/public/song-audio/1700-track-1.mp3",
    ]);

    deleteAudiosSpy.mockClear();
    await songsLib.bulkDeleteSongs([
      {
        id: "song-2",
        storage_path: null,
        audio_url:
          "https://proj.supabase.co/storage/v1/object/public/song-audio/1700-track-2.mp3",
      },
      {
        id: "song-3",
        storage_path: "1700-track-3.mp3",
        audio_url: "https://cdn.example.com/track-3.mp3",
      },
    ]);
    expect(deleteAudiosSpy).toHaveBeenCalledWith([
      null,
      "https://proj.supabase.co/storage/v1/object/public/song-audio/1700-track-2.mp3",
      "1700-track-3.mp3",
      "https://cdn.example.com/track-3.mp3",
    ]);
  });

  it("deletes cover and inline blog-images from storage when deleting blogs", async () => {
    const coverUrl =
      "https://proj.supabase.co/storage/v1/object/public/blog-images/cover-1.jpg";
    const inlineUrl =
      "https://proj.supabase.co/storage/v1/object/public/blog-images/inline-2.png";

    const deleteImagesSpy = vi
      .spyOn(supabaseLib, "deleteBlogImages")
      .mockResolvedValue(undefined);
    const fetchSpy = vi
      .spyOn(supabaseLib, "supabaseFetch")
      .mockImplementation(async (path, opts) => {
        if (!opts || opts.method !== "DELETE") {
          return [
            {
              cover_image_url: coverUrl,
              body: `<p>Text <img src="${inlineUrl}" alt="" /></p>`,
            },
          ];
        }
        return undefined;
      });

    await blogLib.deleteBlog("blog-1");

    expect(fetchSpy).toHaveBeenCalledWith("/rest/v1/blogs?id=eq.blog-1", {
      method: "DELETE",
    });
    expect(deleteImagesSpy).toHaveBeenCalledWith([coverUrl, inlineUrl]);
  });

  it("deletes blog-images cover file from storage when clicking Remove image in AdminEditor", async () => {
    const bucketCoverUrl =
      "https://proj.supabase.co/storage/v1/object/public/blog-images/editor-cover.jpg";

    vi.spyOn(blogLib, "getAdminBlog").mockResolvedValue({
      id: "blog-edit-1",
      slug: "quiet-path",
      title: "Quiet Path",
      excerpt: "",
      body: "<p>Stillness.</p>",
      type: "article",
      cover_image_url: bucketCoverUrl,
      coverImageUrl: bucketCoverUrl,
      date: "Draft",
      status: "draft",
    });
    const deleteImageSpy = vi
      .spyOn(supabaseLib, "deleteBlogImage")
      .mockResolvedValue(undefined);

    render(
      <MemoryRouter initialEntries={["/admin/blogs/blog-edit-1/edit"]}>
        <Routes>
          <Route path="/admin/blogs/:id/edit" element={<AdminEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByAltText("Cover preview")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /remove image/i }));

    await waitFor(() => {
      expect(deleteImageSpy).toHaveBeenCalledWith(bucketCoverUrl);
    });
  });
});
