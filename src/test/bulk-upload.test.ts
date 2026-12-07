import { describe, it, expect, vi, beforeEach } from "vitest";
import * as blogLib from "@/lib/blog";
import {
  bulkCreateDrafts,
  deriveExcerpt,
  isTxtFile,
  makeUniqueSlug,
  parseTxtToBlogInput,
  titleFromFilename,
} from "@/lib/bulk-upload";

describe("bulk upload parsing and draft creation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("identifies .txt files by extension or mime type", () => {
    expect(isTxtFile({ name: "essay.txt", type: "" })).toBe(true);
    expect(isTxtFile({ name: "ESSAY.TXT", type: "application/octet-stream" })).toBe(true);
    expect(isTxtFile({ name: "notes", type: "text/plain" })).toBe(true);
    expect(isTxtFile({ name: "essay.md", type: "text/markdown" })).toBe(false);
  });

  it("extracts leading H1 title and derives excerpt", () => {
    const usedSlugs = new Set<string>();
    const parsed = parseTxtToBlogInput(
      "raw-filename.txt",
      "\uFEFF# On Stillness\r\n\r\nSilence is not the absence of sound, but the space in which sound appears.\r\n\r\nSecond paragraph.",
      { type: "article", usedSlugs },
    );

    expect(parsed.title).toBe("On Stillness");
    expect(parsed.slug).toBe("on-stillness");
    expect(parsed.body).toBe(
      "Silence is not the absence of sound, but the space in which sound appears.\n\nSecond paragraph.",
    );
    expect(parsed.excerpt).toBe("Silence is not the absence of sound, but the space in which sound appears.");
    expect(parsed.status).toBe("draft");
    expect(parsed.published_at).toBeNull();
  });

  it("falls back to cleaned filename when no H1 heading is present", () => {
    const usedSlugs = new Set<string>();
    const parsed = parseTxtToBlogInput(
      "what_is_awareness-part1.txt",
      "The observer and the observed are not two.",
      { type: "note", usedSlugs },
    );

    expect(titleFromFilename("what_is_awareness-part1.txt")).toBe("what is awareness part1");
    expect(parsed.title).toBe("what is awareness part1");
    expect(parsed.slug).toBe("what-is-awareness-part1");
    expect(parsed.body).toBe("The observer and the observed are not two.");
    expect(parsed.type).toBe("note");
  });

  it("deduplicates slugs and handles non-latin titles", () => {
    const usedSlugs = new Set<string>(["awareness"]);
    expect(makeUniqueSlug("Awareness", usedSlugs)).toBe("awareness-2");
    expect(makeUniqueSlug("Awareness", usedSlugs)).toBe("awareness-3");
    expect(makeUniqueSlug("शांति", usedSlugs)).toBe("draft");
    expect(makeUniqueSlug("शांति", usedSlugs)).toBe("draft-2");
  });

  it("throws on empty txt files", () => {
    expect(() =>
      parseTxtToBlogInput("empty.txt", "  \r\n\t ", { type: "article", usedSlugs: new Set() }),
    ).toThrow("File is empty.");
  });

  it("derives clean plain-text excerpts", () => {
    const excerpt = deriveExcerpt("## Section\n\n> A *quoted* [insight](https://example.com) that stays concise.");
    expect(excerpt).toBe("A quoted insight that stays concise.");
  });

  it("processes drafts sequentially and continues after per-file errors", async () => {
    const createSpy = vi
      .spyOn(blogLib, "createBlog")
      .mockResolvedValueOnce({
        id: "id-1",
        slug: "first",
        title: "First",
        excerpt: "First",
        body: "First",
        type: "article",
        date: "Draft",
        status: "draft",
      })
      .mockRejectedValueOnce(new Error("MCP auto-format failed"))
      .mockResolvedValueOnce({
        id: "id-3",
        slug: "third",
        title: "Third",
        excerpt: "Third",
        body: "Third",
        type: "article",
        date: "Draft",
        status: "draft",
      });

    const events: string[] = [];
    const result = await bulkCreateDrafts(
      [
        {
          id: "1",
          filename: "first.txt",
          input: { slug: "first", title: "First", excerpt: "", body: "First", type: "article", status: "draft" },
        },
        {
          id: "2",
          filename: "second.txt",
          input: { slug: "second", title: "Second", excerpt: "", body: "Second", type: "article", status: "draft" },
        },
        {
          id: "3",
          filename: "third.txt",
          input: { slug: "third", title: "Third", excerpt: "", body: "Third", type: "article", status: "draft" },
        },
      ],
      {
        onItemStart: (id) => events.push(`start:${id}`),
        onItemSuccess: (id) => events.push(`ok:${id}`),
        onItemError: (id, msg) => events.push(`err:${id}:${msg}`),
      },
    );

    expect(createSpy).toHaveBeenCalledTimes(3);
    expect(result.created.map((b) => b.id)).toEqual(["id-1", "id-3"]);
    expect(result.failed).toEqual([{ id: "2", error: "MCP auto-format failed" }]);
    expect(events).toEqual([
      "start:1",
      "ok:1",
      "start:2",
      "err:2:MCP auto-format failed",
      "start:3",
      "ok:3",
    ]);
  });
});
