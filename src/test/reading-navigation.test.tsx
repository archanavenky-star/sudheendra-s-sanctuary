import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ReadingPage from "@/pages/ReadingPage";
import * as writingsHook from "@/hooks/use-writings";
import type { Article } from "@/data/content";

const sampleWritings: Article[] = [
  {
    id: "a1",
    slug: "first-article",
    title: "first article",
    excerpt: "",
    body: "Body 1",
    type: "article",
    date: "12 December 2026",
    published_at: "2026-12-12T00:00:00Z",
  },
  {
    id: "a2",
    slug: "second-article",
    title: "second article",
    excerpt: "",
    body: "Body 2",
    type: "article",
    date: "10 December 2026",
    published_at: "2026-12-10T00:00:00Z",
  },
  {
    id: "a3",
    slug: "third-article",
    title: "third article",
    excerpt: "",
    body: "Body 3",
    type: "article",
    date: "8 December 2026",
    published_at: "2026-12-08T00:00:00Z",
  },
  {
    id: "s1",
    slug: "river-part-1",
    title: "river part 1",
    excerpt: "",
    body: "Series body 1",
    type: "series",
    seriesTitle: "Mountain Rivers",
    seriesPart: 1,
    seriesTotalParts: 3,
    date: "5 December 2026",
    published_at: "2026-12-05T00:00:00Z",
  },
  {
    id: "s2",
    slug: "river-part-2",
    title: "river part 2",
    excerpt: "",
    body: "Series body 2",
    type: "series",
    seriesTitle: "Mountain Rivers",
    seriesPart: 2,
    seriesTotalParts: 3,
    date: "6 December 2026",
    published_at: "2026-12-06T00:00:00Z",
  },
  {
    id: "s3",
    slug: "river-part-3",
    title: "river part 3",
    excerpt: "",
    body: "Series body 3",
    type: "series",
    seriesTitle: "Mountain Rivers",
    seriesPart: 3,
    seriesTotalParts: 3,
    date: "7 December 2026",
    published_at: "2026-12-07T00:00:00Z",
  },
];

describe("ReadingPage bottom Previous and Next buttons", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: sampleWritings,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);
  });

  const renderAtSlug = (slug: string) => {
    const queryClient = new QueryClient();
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[`/read/${slug}`]}>
          <Routes>
            <Route path="/read/:slug" element={<ReadingPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  it("renders Previous and Next links for a middle article", () => {
    renderAtSlug("second-article");

    const prevLink = screen.getByRole("link", { name: /Previous/i });
    const nextLink = screen.getByRole("link", { name: /Next/i });

    expect(prevLink).toHaveAttribute("href", "/read/first-article");
    expect(prevLink).toHaveTextContent("First Article");
    expect(nextLink).toHaveAttribute("href", "/read/third-article");
    expect(nextLink).toHaveTextContent("Third Article");
  });

  it("disables Previous on the newest article and disables Next on the oldest article", () => {
    const { unmount } = renderAtSlug("first-article");
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("link", { name: /Next/i })).toHaveAttribute(
      "href",
      "/read/second-article",
    );
    unmount();

    renderAtSlug("third-article");
    expect(screen.getByRole("link", { name: /Previous/i })).toHaveAttribute(
      "href",
      "/read/second-article",
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("navigates across series parts using Previous and Next buttons", () => {
    renderAtSlug("river-part-2");

    const prevLink = screen.getByRole("link", { name: /Previous/i });
    const nextLink = screen.getByRole("link", { name: /Next/i });

    expect(prevLink).toHaveAttribute("href", "/read/river-part-1");
    expect(prevLink).toHaveTextContent("Part 1");
    expect(nextLink).toHaveAttribute("href", "/read/river-part-3");
    expect(nextLink).toHaveTextContent("Part 3");
  });
});
