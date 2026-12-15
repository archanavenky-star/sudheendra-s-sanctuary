import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PageMeta from "@/components/PageMeta";
import BackToTop from "@/components/BackToTop";
import Piano from "@/pages/Piano";
import WritingSearch from "@/components/WritingSearch";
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

describe("Site enhancements", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("updates canonical, Open Graph, Twitter, Article and BreadcrumbList JSON-LD in PageMeta", () => {
    render(
      <PageMeta
        title="On Stillness"
        description="A quiet essay."
        canonicalPath="/read/on-stillness"
        type="article"
        publishedTime="2026-12-10T00:00:00Z"
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Articles", path: "/articles" },
          { name: "On Stillness", path: "/read/on-stillness" },
        ]}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: "On Stillness",
        }}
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
    const ldText = document.getElementById("iatw-structured-data")?.textContent ?? "";
    expect(ldText).toContain('"@type":"Article"');
    expect(ldText).toContain('"@type":"BreadcrumbList"');
  });

  it("renders Classical and Modern Piano categories with legitimate external links", () => {
    render(
      <MemoryRouter initialEntries={["/piano"]}>
        <Piano />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Classical Piano" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Modern Piano" })).toBeInTheDocument();
    expect(screen.getByText(/Clair de Lune/i)).toBeInTheDocument();
    expect(screen.getByText("Ambre")).toBeInTheDocument();

    for (const link of screen.getAllByRole("link")) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("searches published writings and piano pieces while excluding drafts", () => {
    const writingHits = searchPublishedWritings(sampleArticles, "advaita");
    expect(writingHits).toHaveLength(1);
    expect(writingHits[0].href).toBe("/read/published-essay");

    const noteHits = searchPublishedWritings(sampleArticles, "presence");
    expect(noteHits).toHaveLength(1);
    expect(noteHits[0].href).toBe("/notes?insight=presence-note-1");

    const pianoHits = searchPianoPieces(PIANO_PIECES, "Debussy");
    expect(pianoHits.length).toBeGreaterThanOrEqual(1);
  });

  it("supports keyboard navigation and Enter to open a result in WritingSearch", () => {
    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: sampleArticles,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route path="/" element={<WritingSearch />} />
          <Route path="/read/:slug" element={<div data-testid="opened-article">Opened</div>} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Search writings" }));
    const input = screen.getByLabelText("Search query");

    fireEvent.change(input, { target: { value: "zzzznotfound" } });
    expect(
      screen.getByText("No matching writing or piano selection found."),
    ).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "advaita" } });
    expect(screen.getByText("On Stillness")).toBeInTheDocument();
    expect(screen.queryByText("Unpublished Draft")).not.toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("opened-article")).toBeInTheDocument();
  });

  it("shows BackToTop after scrolling and scrolls back to top when clicked", () => {
    const scrollToSpy = vi.fn();
    Object.defineProperty(window, "scrollTo", {
      configurable: true,
      writable: true,
      value: scrollToSpy,
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => ({ matches: true }),
    });
    let scrollY = 0;
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      get: () => scrollY,
    });

    render(<BackToTop />);
    expect(screen.queryByRole("button", { name: "Back to top" })).toBeNull();

    scrollY = 700;
    fireEvent.scroll(window);
    const button = screen.getByRole("button", { name: "Back to top" });
    fireEvent.click(button);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "auto" });
  });
});
