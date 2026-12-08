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

  it("splits a multi-insight note file separated by blank lines into separate rows", () => {
    const usedSlugs = new Set<string>();
    const results = parseTxtToBlogInputs(
      "quiet-fragments.txt",
      "# Quiet Fragments\n\nPresence is what remains when seeking stops.\n\nThe observer and the observed are not two.\n\n> Hold your name lightly.",
      { type: "note", usedSlugs },
    );

    expect(results).toHaveLength(3);
    expect(results.map((r) => r.body)).toEqual([
      "Presence is what remains when seeking stops.",
      "The observer and the observed are not two.",
      "> Hold your name lightly.",
    ]);
    expect(results.map((r) => r.excerpt)).toEqual(["", "", ""]);
    expect(new Set(results.map((r) => r.slug)).size).toBe(3);
    expect(results.every((r) => r.type === "note" && r.status === "draft")).toBe(true);
  });

  it("splits multi-insight files by --- dividers or multiple H1 headings, while keeping articles single", () => {
    const hrResults = parseTxtToBlogInputs(
      "separated.txt",
      "First paragraph of insight one.\n\nSecond paragraph of insight one.\n---\nInsight two stands alone.",
      { type: "note", usedSlugs: new Set() },
    );
    expect(hrResults).toHaveLength(2);
    expect(hrResults[0].body).toBe(
      "First paragraph of insight one.\n\nSecond paragraph of insight one.",
    );
    expect(hrResults[1].body).toBe("Insight two stands alone.");

    const h1Results = parseTxtToBlogInputs(
      "headed.txt",
      "# First Insight\nBody one.\n\n# Second Insight\nBody two.",
      { type: "note", usedSlugs: new Set() },
    );
    expect(h1Results).toHaveLength(2);
    expect(h1Results[0]).toMatchObject({ title: "First Insight", slug: "first-insight", body: "Body one." });
    expect(h1Results[1]).toMatchObject({ title: "Second Insight", slug: "second-insight", body: "Body two." });

    const articleResults = parseTxtToBlogInputs(
      "essay.txt",
      "Paragraph one.\n\nParagraph two.",
      { type: "article", usedSlugs: new Set() },
    );
    expect(articleResults).toHaveLength(1);
    expect(articleResults[0].body).toBe("Paragraph one.\n\nParagraph two.");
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

  it("extracts an Excerpt: block that follows a leading H1 title", () => {
    const parsed = parseTxtToBlogInput(
      "water.txt",
      "# Saving Water\n\nExcerpt: Practical steps for\ncommunity conservation.\n\nBody begins here.",
      { type: "article", usedSlugs: new Set() },
    );

    expect(parsed.title).toBe("Saving Water");
    expect(parsed.slug).toBe("saving-water");
    expect(parsed.excerpt).toBe("Practical steps for community conservation.");
    expect(parsed.body).toBe("Body begins here.");
  });

  it("keeps excerpt empty for non-article types (note and series)", () => {
    const note = parseTxtToBlogInput(
      "note.txt",
      "Excerpt: Should stay out of excerpt for notes.\n\nA brief insight.",
      { type: "note", usedSlugs: new Set() },
    );
    expect(note.excerpt).toBe("");
    expect(note.body).toContain("A brief insight.");

    const series = parseTxtToBlogInput(
      "series-part-1.txt",
      "# Part One\n\nSeries body text.",
      { type: "series", seriesTitle: "Awareness", usedSlugs: new Set() },
    );
    expect(series.excerpt).toBe("");
    expect(series.body).toBe("Series body text.");
  });
});
