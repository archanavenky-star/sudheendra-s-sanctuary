import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ShareWriting, { buildShareUrl } from "@/components/ShareWriting";
import SiteLayout from "@/components/SiteLayout";
import Notes from "@/pages/Notes";
import ReadingPage from "@/pages/ReadingPage";
import * as writingsHook from "@/hooks/use-writings";
import * as blogsHook from "@/hooks/use-blogs";

describe("ShareWriting pagination URL formatting", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("includes page before other query params only when page > 1", () => {
    const origin = window.location.origin;

    expect(
      buildShareUrl(
        "/notes?page=3&insight=data-visualization-1",
        `${origin}/notes`,
      ),
    ).toBe(`${origin}/notes?page=3&insight=data-visualization-1`);

    expect(
      buildShareUrl(
        "/notes?insight=data-visualization-1",
        `${origin}/notes?insight=data-visualization-1&page=3`,
      ),
    ).toBe(`${origin}/notes?page=3&insight=data-visualization-1`);

    expect(
      buildShareUrl(
        "/notes?page=1&insight=data-visualization-1",
        `${origin}/notes?page=1`,
      ),
    ).toBe(`${origin}/notes?insight=data-visualization-1`);

    expect(buildShareUrl(undefined, `${origin}/articles?page=3`)).toBe(
      `${origin}/articles?page=3`,
    );

    expect(buildShareUrl(undefined, `${origin}/articles?page=1`)).toBe(
      `${origin}/articles`,
    );

    expect(
      buildShareUrl("/read/stillness", `${origin}/articles?page=3`),
    ).toBe(`${origin}/read/stillness`);
  });

  it("shares page=3&insight=id when Notes is on page 3, and omits page on page 1", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    vi.spyOn(writingsHook, "usePagedInsights").mockReturnValue({
      data: {
        items: [
          {
            id: "data-visualization-1",
            body: "Third page insight.",
            position: 21,
          },
        ],
        totalCount: 30,
        pageNumber: 3,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.usePagedInsights>);

    const queryClient = new QueryClient();
    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter
          initialEntries={["/notes?page=3&insight=data-visualization-1"]}
        >
          <Notes />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Share Insight 21/i }));
    expect(writeText).toHaveBeenLastCalledWith(
      `${window.location.origin}/notes?page=3&insight=data-visualization-1`,
    );

    unmount();

    vi.spyOn(writingsHook, "usePagedInsights").mockReturnValue({
      data: {
        items: [
          {
            id: "data-visualization-1",
            body: "First page insight.",
            position: 1,
          },
        ],
        totalCount: 30,
        pageNumber: 1,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.usePagedInsights>);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/notes?insight=data-visualization-1"]}>
          <Notes />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Share Insight 1/i }));
    expect(writeText).toHaveBeenLastCalledWith(
      `${window.location.origin}/notes?insight=data-visualization-1`,
    );
  });

  it("normalizes standalone ShareWriting component urls", () => {
    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: shareMock,
    });

    render(
      <ShareWriting
        title="Insight 21 of 30"
        url="/notes?insight=data-visualization-1&page=3"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Share Insight 21 of 30" }));
    expect(shareMock).toHaveBeenCalledWith({
      title: "Insight 21 of 30",
      url: `${window.location.origin}/notes?page=3&insight=data-visualization-1`,
    });
  });

  it("shares the current route and page number on Articles, Series, and ReadingPage", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    vi.spyOn(blogsHook, "usePublishedBlog").mockImplementation((slug) => ({
      blog:
        slug === "stillness"
          ? {
              id: "art-1",
              slug: "stillness",
              title: "Stillness",
              excerpt: "",
              body: "Quiet body",
              type: "article",
              date: "12 December 2026",
              status: "published",
            }
          : undefined,
      loading: false,
      error: null,
    }));

    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: [
        {
          id: "art-1",
          slug: "stillness",
          title: "Stillness",
          excerpt: "",
          body: "Quiet body",
          type: "article",
          date: "12 December 2026",
        },
      ],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

    const queryClient = new QueryClient();
    const { unmount: unmountArticles } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/articles?page=3"]}>
          <SiteLayout>
            <div>Articles list</div>
          </SiteLayout>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Share I Am The World/i }));
    expect(writeText).toHaveBeenLastCalledWith(
      `${window.location.origin}/articles?page=3`,
    );
    unmountArticles();

    const { unmount: unmountSeries } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/series?page=2"]}>
          <SiteLayout>
            <div>Series list</div>
          </SiteLayout>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Share I Am The World/i }));
    expect(writeText).toHaveBeenLastCalledWith(
      `${window.location.origin}/series?page=2`,
    );
    unmountSeries();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/read/stillness"]}>
          <Routes>
            <Route path="/read/:slug" element={<ReadingPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Share Stillness" }));
    expect(writeText).toHaveBeenLastCalledWith(
      `${window.location.origin}/read/stillness`,
    );
  });

  it("falls back to clipboard copy if navigator.share rejects", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: vi.fn().mockRejectedValue(new DOMException("Blocked", "NotAllowedError")),
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(<ShareWriting title="Stillness" url="/read/stillness" />);

    fireEvent.click(screen.getByRole("button", { name: "Share Stillness" }));
    await vi.waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/read/stillness`,
      );
    });
  });
});
