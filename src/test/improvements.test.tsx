import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PageMeta from "@/components/PageMeta";
import DownloadArticle from "@/components/DownloadArticle";
import Piano from "@/pages/Piano";
import WritingSearch from "@/components/WritingSearch";
import { ReadingArticleView } from "@/pages/ReadingPage";
import { searchPublishedWritings, searchPianoPieces } from "@/lib/search";
import { PIANO_PIECES } from "@/data/piano-playlists";
import * as writingsHook from "@/hooks/use-writings";
import type { Article } from "@/data/content";

const sampleArticles: Article[] = [
  {
    id: "1",
    slug: "published-essay",
    title: "on stillness",
    excerpt: "Quiet awareness in daily life.",
    body: "Full body mentioning advaita.",
    type: "article",
    status: "published",
    date: "10 December 2026",
    published_at: "2026-12-10T00:00:00Z",
  },
  {
    id: "2",
    slug: "secret-draft",
    title: "unpublished draft",
    excerpt: "Should never appear in search.",
    body: "Secret draft body advaita.",
    type: "article",
    status: "draft",
    date: "Draft",
  },
  {
    id: "3",
    slug: "presence-note",
    title: "on presence",
    excerpt: "Remain still.",
    body: "Presence is what remains.",
    type: "note",
    status: "published",
    date: "9 December 2026",
  },
];

describe("Site improvements", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("updates canonical, Open Graph, Twitter, and JSON-LD metadata in PageMeta", () => {
    render(
      <PageMeta
        title="On Stillness"
        description="A quiet essay."
        canonicalPath="/read/on-stillness"
        type="article"
        publishedTime="2026-12-10T00:00:00Z"
        jsonLd={{ "@context": "https://schema.org", "@type": "Article", headline: "On Stillness" }}
      />,
    );

    expect(document.title).toBe("On Stillness — I Am The World");
    expect(
      document.head.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    ).toContain("/read/on-stillness");
    expect(
      document.head.querySelector('meta[property="og:type"]')?.getAttribute("content"),
    ).toBe("article");
    expect(
      document.head.querySelector('meta[name="twitter:title"]')?.getAttribute("content"),
    ).toBe("On Stillness — I Am The World");
    expect(document.getElementById("iatw-structured-data")?.textContent).toContain(
      '"@type":"Article"',
    );
  });

  it("triggers window.print from DownloadArticle and hides download for draft/preview", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    const { unmount } = render(<DownloadArticle title="On Stillness" />);
    fireEvent.click(screen.getByRole("button", { name: /Download On Stillness as PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);
    unmount();

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/admin/blogs/preview"]}>
          <ReadingArticleView
            article={sampleArticles[1]}
            writings={sampleArticles}
            isPreview
          />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole("button", { name: /Download .* as PDF/i })).toBeNull();
  });

  it("renders Classical and Modern Piano categories with legitimate links", () => {
    render(
      <MemoryRouter initialEntries={["/piano"]}>
        <Piano />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Classical Piano" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Modern Piano" })).toBeInTheDocument();
    expect(screen.getByText(/Clair de Lune/i)).toBeInTheDocument();
    expect(screen.getByText("Ambre")).toBeInTheDocument();

    const externalLinks = screen.getAllByRole("link");
    for (const link of externalLinks) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("searches published writings and piano pieces while excluding drafts", () => {
    const writingHits = searchPublishedWritings(sampleArticles, "advaita");
    expect(writingHits).toHaveLength(1);
    expect(writingHits[0].article.slug).toBe("published-essay");

    const noteHits = searchPublishedWritings(sampleArticles, "presence");
    expect(noteHits).toHaveLength(1);
    expect(noteHits[0].href).toBe("/notes?insight=presence-note-1");

    const pianoHits = searchPianoPieces(PIANO_PIECES, "Debussy");
    expect(pianoHits.length).toBeGreaterThanOrEqual(1);
  });

  it("renders WritingSearch dialog with results and empty state", () => {
    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: sampleArticles,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

    render(
      <MemoryRouter>
        <WritingSearch />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Search writings" }));
    const input = screen.getByLabelText("Search query");

    fireEvent.change(input, { target: { value: "advaita" } });
    expect(screen.getByText("On Stillness")).toBeInTheDocument();
    expect(screen.queryByText("Unpublished Draft")).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: "zzzznotfound" } });
    expect(screen.getByText("No matching writing or music found.")).toBeInTheDocument();
  });
});
