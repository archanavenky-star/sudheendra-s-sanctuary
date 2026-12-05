import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fetchPublishedArticles,
  getArticleBySlug,
  getArticlesByType,
  getSeriesGroups,
  mapBlogRowToArticle,
  type BlogRow,
} from "@/data/content";
import { dateValue, newestFirst } from "@/lib/reading";
import { supabase } from "@/lib/supabase";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    from: vi.fn(),
  },
}));

const sampleRows: BlogRow[] = [
  {
    id: "1",
    slug: "namami-tam-vinayakam",
    title: "नमामि तं विनायकम्",
    excerpt: "Seeking freedom from inertia.",
    body: "Body one",
    type: "article",
    series_title: null,
    series_part: null,
    series_total_parts: null,
    cover_image_url: null,
    author_name: "Sudheendra Chaitanya",
    status: "published",
    published_at: "2026-09-12T18:30:00+00:00",
    created_at: "2026-10-04T10:55:28.142111+00:00",
    updated_at: "2026-10-04T10:55:28.142111+00:00",
  },
  {
    id: "2",
    slug: "on-presence",
    title: "On Presence",
    excerpt: "You are this.",
    body: "Paragraph one\n\n> Paragraph two",
    type: "note",
    series_title: null,
    series_part: null,
    series_total_parts: null,
    cover_image_url: null,
    author_name: "Sudheendra Chaitanya",
    status: "published",
    published_at: "2026-01-14T18:30:00+00:00",
    created_at: "2026-10-04T10:55:28.142111+00:00",
    updated_at: "2026-10-04T10:55:28.142111+00:00",
  },
  {
    id: "3",
    slug: "awareness-part-2",
    title: "Awareness Part II",
    excerpt: "Part two excerpt.",
    body: "Part two body.",
    type: "series",
    series_title: "The Nature of Awareness",
    series_part: 2,
    series_total_parts: 2,
    cover_image_url: null,
    author_name: "Sudheendra Chaitanya",
    status: "published",
    published_at: "2026-01-09T18:30:00+00:00",
    created_at: "2026-10-04T10:55:28.142111+00:00",
    updated_at: "2026-10-04T10:55:28.142111+00:00",
  },
  {
    id: "4",
    slug: "awareness-part-1",
    title: "Awareness Part I",
    excerpt: "Part one excerpt.",
    body: "Part one body.",
    type: "series",
    series_title: "The Nature of Awareness",
    series_part: 1,
    series_total_parts: 2,
    cover_image_url: null,
    author_name: "Sudheendra Chaitanya",
    status: "published",
    published_at: "2025-12-31T18:30:00+00:00",
    created_at: "2026-10-04T10:55:28.142111+00:00",
    updated_at: "2026-10-04T10:55:28.142111+00:00",
  },
];

describe("content helpers and Supabase mapping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("maps a Supabase blog row to an Article with IST display date", () => {
    const mapped = mapBlogRowToArticle(sampleRows[0]);
    expect(mapped).toMatchObject({
      id: "1",
      slug: "namami-tam-vinayakam",
      title: "नमामि तं विनायकम्",
      excerpt: "Seeking freedom from inertia.",
      date: "13 September 2026",
      published_at: "2026-09-12T18:30:00+00:00",
      type: "article",
      authorName: "Sudheendra Chaitanya",
    });
  });

  it("filters by type, finds by slug, and groups series parts in order", () => {
    const mapped = sampleRows.map(mapBlogRowToArticle);
    expect(getArticlesByType(mapped, "article")).toHaveLength(1);
    expect(getArticlesByType(mapped, "note")).toHaveLength(1);
    expect(getArticleBySlug(mapped, "on-presence")?.title).toBe("On Presence");

    const groups = getSeriesGroups(mapped);
    expect(groups).toHaveLength(1);
    expect(groups[0].title).toBe("The Nature of Awareness");
    expect(groups[0].articles.map((a) => a.seriesPart)).toEqual([1, 2]);
  });

  it("sorts newestFirst using published_at ISO timestamps and legacy dates", () => {
    const mapped = sampleRows.map(mapBlogRowToArticle);
    const sorted = newestFirst(mapped);
    expect(sorted[0].slug).toBe("namami-tam-vinayakam");
    expect(sorted[sorted.length - 1].slug).toBe("awareness-part-1");
    expect(dateValue("13 September 2026")).toBe(Date.UTC(2026, 8, 13));
  });

  it("fetches published writings from Supabase blogs table", async () => {
    const orderCreated = vi.fn().mockResolvedValue({ data: sampleRows, error: null });
    const orderPublished = vi.fn().mockReturnValue({ order: orderCreated });
    const eqStatus = vi.fn().mockReturnValue({ order: orderPublished });
    const select = vi.fn().mockReturnValue({ eq: eqStatus });
    vi.mocked(supabase!.from).mockReturnValue({ select } as never);

    const items = await fetchPublishedArticles();
    expect(supabase!.from).toHaveBeenCalledWith("blogs");
    expect(eqStatus).toHaveBeenCalledWith("status", "published");
    expect(items).toHaveLength(4);
    expect(items[0].slug).toBe("namami-tam-vinayakam");
  });

  it("throws when Supabase returns an error", async () => {
    const orderCreated = vi.fn().mockResolvedValue({ data: null, error: { message: "Network failure" } });
    const orderPublished = vi.fn().mockReturnValue({ order: orderCreated });
    const eqStatus = vi.fn().mockReturnValue({ order: orderPublished });
    const select = vi.fn().mockReturnValue({ eq: eqStatus });
    vi.mocked(supabase!.from).mockReturnValue({ select } as never);

    await expect(fetchPublishedArticles()).rejects.toThrow("Network failure");
  });
});
