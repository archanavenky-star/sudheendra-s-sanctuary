import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  fetchHomeWritings,
  fetchPublishedArticles,
  fetchPublishedArticlesPage,
  fetchPublishedInsightsPage,
  fetchPublishedSeriesPage,
  fetchRandomPublishedInsight,
  getArticleBySlug,
  getArticlesByType,
  getSeriesGroups,
  mapBlogRowToArticle,
  type BlogRow,
} from "@/data/content";
import { dateValue, newestFirst, truncateWords } from "@/lib/reading";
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

  it("fetches a single 10-item page of articles with exact count", async () => {
    const range = vi.fn().mockResolvedValue({
      data: [sampleRows[0]],
      error: null,
      count: 23,
    });
    const orderCreated = vi.fn().mockReturnValue({ range });
    const orderPublished = vi.fn().mockReturnValue({ order: orderCreated });
    const eqType = vi.fn().mockReturnValue({ order: orderPublished });
    const eqStatus = vi.fn().mockReturnValue({ eq: eqType });
    const select = vi.fn().mockReturnValue({ eq: eqStatus });
    vi.mocked(supabase!.from).mockReturnValue({ select } as never);

    const page = await fetchPublishedArticlesPage("article", 2, 10);
    expect(select).toHaveBeenCalledWith(expect.any(String), { count: "exact" });
    expect(eqType).toHaveBeenCalledWith("type", "article");
    expect(range).toHaveBeenCalledWith(10, 19);
    expect(page.totalCount).toBe(23);
    expect(page.items).toHaveLength(1);
    expect(page.items[0].slug).toBe("namami-tam-vinayakam");
  });

  it("fetches only the series shown on the requested 10-item page", async () => {
    const metaRows = Array.from({ length: 12 }, (_, idx) => ({
      series_title: `Series ${idx + 1}`,
    }));
    const pageTwoRows: BlogRow[] = [
      {
        ...sampleRows[2],
        id: "11",
        slug: "series-11-part-1",
        title: "Series 11 Part I",
        series_title: "Series 11",
        series_part: 1,
      },
      {
        ...sampleRows[2],
        id: "12",
        slug: "series-12-part-1",
        title: "Series 12 Part I",
        series_title: "Series 12",
        series_part: 1,
      },
    ];

    const metaOrderCreated = vi.fn().mockResolvedValue({ data: metaRows, error: null });
    const metaOrderPublished = vi.fn().mockReturnValue({ order: metaOrderCreated });
    const metaNot = vi.fn().mockReturnValue({ order: metaOrderPublished });
    const metaEqType = vi.fn().mockReturnValue({ not: metaNot });
    const metaEqStatus = vi.fn().mockReturnValue({ eq: metaEqType });

    const dataOrderPart = vi.fn().mockResolvedValue({ data: pageTwoRows, error: null });
    const dataInTitles = vi.fn().mockReturnValue({ order: dataOrderPart });
    const dataEqType = vi.fn().mockReturnValue({ in: dataInTitles });
    const dataEqStatus = vi.fn().mockReturnValue({ eq: dataEqType });

    const select = vi
      .fn()
      .mockReturnValueOnce({ eq: metaEqStatus })
      .mockReturnValueOnce({ eq: dataEqStatus });
    vi.mocked(supabase!.from).mockReturnValue({ select } as never);

    const result = await fetchPublishedSeriesPage(2, 10);
    expect(dataInTitles).toHaveBeenCalledWith("series_title", [
      "Series 11",
      "Series 12",
    ]);
    expect(result.totalCount).toBe(12);
    expect(result.items.map((g) => g.title)).toEqual(["Series 11", "Series 12"]);
  });

  it("loads only needed note batches for paginated insights", async () => {
    const loadBatch = vi.fn(async (batchIndex: number, batchSize: number) => {
      const start = batchIndex * batchSize;
      const rows = Array.from({ length: 10 }, (_, idx) => ({
        slug: `note-${start + idx + 1}`,
        body: `Insight body ${start + idx + 1}`,
      }));
      return { rows, totalRows: 25 };
    });

    const page1 = await fetchPublishedInsightsPage(1, 10, undefined, loadBatch);
    expect(loadBatch).toHaveBeenCalledTimes(1);
    expect(loadBatch).toHaveBeenCalledWith(0, 10);
    expect(page1.items).toHaveLength(10);
    expect(page1.items[0]).toMatchObject({ id: "note-1-1", position: 1 });
    expect(page1.items[9]).toMatchObject({ id: "note-10-1", position: 10 });
    expect(page1.totalCount).toBe(25);
    expect(page1.pageNumber).toBe(1);

    loadBatch.mockClear();
    const resolved = await fetchPublishedInsightsPage(
      1,
      10,
      "note-15-1",
      loadBatch,
    );
    expect(loadBatch).toHaveBeenCalledTimes(2);
    expect(resolved.pageNumber).toBe(2);
    expect(resolved.items[0]).toMatchObject({ id: "note-11-1", position: 11 });
    expect(resolved.items).toHaveLength(10);
  });

  it("fetches one random published insight using head count and range", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.6);

    const countEqType = vi.fn().mockResolvedValue({ count: 5, error: null });
    const countEqStatus = vi.fn().mockReturnValue({ eq: countEqType });

    const range = vi.fn().mockResolvedValue({
      data: [sampleRows[1]],
      error: null,
    });
    const orderCreated = vi.fn().mockReturnValue({ range });
    const orderPublished = vi.fn().mockReturnValue({ order: orderCreated });
    const rowEqType = vi.fn().mockReturnValue({ order: orderPublished });
    const rowEqStatus = vi.fn().mockReturnValue({ eq: rowEqType });

    const select = vi
      .fn()
      .mockReturnValueOnce({ eq: countEqStatus })
      .mockReturnValueOnce({ eq: rowEqStatus });
    vi.mocked(supabase!.from).mockReturnValue({ select } as never);

    const insight = await fetchRandomPublishedInsight();
    expect(select).toHaveBeenNthCalledWith(1, "id", { count: "exact", head: true });
    expect(range).toHaveBeenCalledWith(3, 3);
    expect(insight?.slug).toBe("on-presence");
  });

  it("fetches home page data with at most 3 articles, 1 random insight, and top 5 series", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    const articlesRange = vi.fn().mockResolvedValue({
      data: [sampleRows[0]],
      error: null,
      count: 1,
    });
    const articlesOrderCreated = vi.fn().mockReturnValue({ range: articlesRange });
    const articlesOrderPublished = vi.fn().mockReturnValue({ order: articlesOrderCreated });
    const articlesEqType = vi.fn().mockReturnValue({ order: articlesOrderPublished });
    const articlesEqStatus = vi.fn().mockReturnValue({ eq: articlesEqType });

    const noteCountEqType = vi.fn().mockResolvedValue({ count: 1, error: null });
    const noteCountEqStatus = vi.fn().mockReturnValue({ eq: noteCountEqType });

    const seriesMetaRows = Array.from({ length: 7 }, (_, idx) => ({
      series_title: `Series ${idx + 1}`,
    }));
    const seriesMetaOrderCreated = vi.fn().mockResolvedValue({ data: seriesMetaRows, error: null });
    const seriesMetaOrderPublished = vi.fn().mockReturnValue({ order: seriesMetaOrderCreated });
    const seriesMetaNot = vi.fn().mockReturnValue({ order: seriesMetaOrderPublished });
    const seriesMetaEqType = vi.fn().mockReturnValue({ not: seriesMetaNot });
    const seriesMetaEqStatus = vi.fn().mockReturnValue({ eq: seriesMetaEqType });

    const noteRange = vi.fn().mockResolvedValue({ data: [sampleRows[1]], error: null });
    const noteOrderCreated = vi.fn().mockReturnValue({ range: noteRange });
    const noteOrderPublished = vi.fn().mockReturnValue({ order: noteOrderCreated });
    const noteEqType = vi.fn().mockReturnValue({ order: noteOrderPublished });
    const noteEqStatus = vi.fn().mockReturnValue({ eq: noteEqType });

    const seriesRows = Array.from({ length: 5 }, (_, idx) => ({
      ...sampleRows[2],
      id: `s-${idx + 1}`,
      slug: `series-${idx + 1}`,
      series_title: `Series ${idx + 1}`,
      series_part: 1,
    }));
    const seriesOrderPart = vi.fn().mockResolvedValue({ data: seriesRows, error: null });
    const seriesInTitles = vi.fn().mockReturnValue({ order: seriesOrderPart });
    const seriesEqType = vi.fn().mockReturnValue({ in: seriesInTitles });
    const seriesEqStatus = vi.fn().mockReturnValue({ eq: seriesEqType });

    const select = vi
      .fn()
      .mockReturnValueOnce({ eq: articlesEqStatus })
      .mockReturnValueOnce({ eq: noteCountEqStatus })
      .mockReturnValueOnce({ eq: seriesMetaEqStatus })
      .mockReturnValueOnce({ eq: noteEqStatus })
      .mockReturnValueOnce({ eq: seriesEqStatus });
    vi.mocked(supabase!.from).mockReturnValue({ select } as never);

    const home = await fetchHomeWritings();
    expect(articlesRange).toHaveBeenCalledWith(0, 2);
    expect(seriesInTitles).toHaveBeenCalledWith("series_title", [
      "Series 1",
      "Series 2",
      "Series 3",
      "Series 4",
      "Series 5",
    ]);
    expect(home.articles).toHaveLength(1);
    expect(home.insight?.slug).toBe("on-presence");
    expect(home.seriesGroups).toHaveLength(5);
  });

  it("truncates text after 50 words with ellipsis", () => {
    const fifty = Array.from({ length: 50 }, (_, i) => `word${i + 1}`).join(" ");
    expect(truncateWords(fifty, 50)).toBe(fifty);

    const fiftyFive = Array.from({ length: 55 }, (_, i) => `word${i + 1}`).join(" ");
    const truncated = truncateWords(fiftyFive, 50);
    expect(truncated).toBe(`${fifty}…`);
    expect(truncated.split(/\s+/)).toHaveLength(50);
  });
});
