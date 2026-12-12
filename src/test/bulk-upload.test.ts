import { describe, it, expect, vi, beforeEach } from "vitest";
import * as blogLib from "@/lib/blog";
import {
  bulkCreateDrafts,
  deriveExcerpt,
  isTxtFile,
  makeUniqueSlug,
  parseTxtToBlogInput,
  parseTxtToBlogInputs,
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

  it("uses filename as title and derives excerpt for articles", () => {
    const usedSlugs = new Set<string>();
    const parsed = parseTxtToBlogInput(
      "on-stillness.txt",
      "\uFEFF# Inner Heading\r\n\r\nSilence is not the absence of sound, but the space in which sound appears.\r\n\r\nSecond paragraph.",
      { type: "article", usedSlugs },
    );

    expect(parsed.title).toBe("on stillness");
    expect(parsed.slug).toBe("on-stillness");
    expect(parsed.body).toBe(
      "# Inner Heading\n\nSilence is not the absence of sound, but the space in which sound appears.\n\nSecond paragraph.",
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

  it("uploads a multi-paragraph note file as a single draft using filename as title", () => {
    const usedSlugs = new Set<string>();
    const results = parseTxtToBlogInputs(
      "quiet-fragments.txt",
      "Excerpt: Presence in everyday silence.\n\nPresence is what remains when seeking stops.\n\n## Holding Lightly\n\n> Hold your name lightly.",
      { type: "note", usedSlugs },
    );

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      title: "quiet fragments",
      slug: "quiet-fragments",
      excerpt: "Presence in everyday silence.",
      body: "Presence is what remains when seeking stops.\n\n## Holding Lightly\n\n> Hold your name lightly.",
      type: "note",
      status: "draft",
      published_at: null,
    });
  });

  it("extracts a leading Excerpt: block into excerpt without including it in body", () => {
    const parsed = parseTxtToBlogInput(
      "saving-water.txt",
      "Excerpt: Water conservation combines household habits with community infrastructure.\n\nSaving Water at Home and in the Community\nWater conservation combines efficient equipment.",
      { type: "article", usedSlugs: new Set() },
    );

    expect(parsed.excerpt).toBe(
      "Water conservation combines household habits with community infrastructure.",
    );
    expect(parsed.body).toBe(
      "Saving Water at Home and in the Community\nWater conservation combines efficient equipment.",
    );
    expect(parsed.body).not.toContain("Excerpt:");
  });

  it("uses filename as title for articles, insights, and series even when body has headings", () => {
    const article = parseTxtToBlogInput(
      "saving-water.txt",
      "Excerpt: Practical steps for\ncommunity conservation.\n\nBody begins here.",
      { type: "article", usedSlugs: new Set() },
    );

    expect(article.title).toBe("saving water");
    expect(article.slug).toBe("saving-water");
    expect(article.excerpt).toBe("Practical steps for community conservation.");
    expect(article.body).toBe("Body begins here.");

    const note = parseTxtToBlogInput(
      "note.txt",
      "Excerpt: Brief summary for the insight.\n\nA brief insight.",
      { type: "note", usedSlugs: new Set() },
    );
    expect(note.title).toBe("note");
    expect(note.excerpt).toBe("Brief summary for the insight.");
    expect(note.body).toBe("A brief insight.");

    const series = parseTxtToBlogInput(
      "series-part-1.txt",
      "# Part One\n\nSeries body text.",
      { type: "series", seriesTitle: "Awareness", usedSlugs: new Set() },
    );
    expect(series.title).toBe("series part 1");
    expect(series.slug).toBe("series-part-1");
    expect(series.excerpt).toBe("");
    expect(series.body).toBe("# Part One\n\nSeries body text.");
  });

  it("dynamically generates distinct appropriately sized royalty-free nature cover URLs for each bulk item", async () => {
    const usedSlugs = new Set<string>();
    const usedCoverImages = new Set<string>();

    const first = parseTxtToBlogInput("dawn.txt", "First stillness.", {
      type: "article",
      usedSlugs,
      usedCoverImages,
    });
    const second = parseTxtToBlogInput("dusk.txt", "Second stillness.", {
      type: "note",
      usedSlugs,
      usedCoverImages,
    });
    const third = parseTxtToBlogInput("river.txt", "Third stillness.", {
      type: "series",
      seriesTitle: "Flow",
      usedSlugs,
      usedCoverImages,
    });

    for (const item of [first, second, third]) {
      expect(item.coverImageUrl).toMatch(
        /^https:\/\/loremflickr\.com\/1200\/675\/nature\?lock=\d+$/,
      );
    }

    expect(new Set([first.coverImageUrl, second.coverImageUrl, third.coverImageUrl]).size).toBe(3);

    const createSpy = vi.spyOn(blogLib, "createBlog").mockResolvedValue({
      id: "saved-img",
      slug: "no-img",
      title: "No Img",
      excerpt: "",
      body: "Body",
      type: "article",
      date: "Draft",
      status: "draft",
    });

    await bulkCreateDrafts([
      {
        id: "no-cover",
        filename: "no-img.txt",
        input: {
          slug: "no-img",
          title: "No Img",
          excerpt: "",
          body: "Body",
          type: "article",
          status: "draft",
        },
      },
    ]);

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        coverImageUrl: expect.stringMatching(
          /^https:\/\/loremflickr\.com\/1200\/675\/nature\?lock=\d+$/,
        ),
      }),
      { autoFormat: true },
    );
  });
});
