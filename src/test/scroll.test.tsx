import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Notes from "@/pages/Notes";
import SiteLayout from "@/components/SiteLayout";
import * as writingsHook from "@/hooks/use-writings";
import * as blogsHook from "@/hooks/use-blogs";
import * as songsHook from "@/hooks/use-songs";
import type { InsightBlock } from "@/data/content";

const sampleBlocks: InsightBlock[] = [
  { id: "on-presence-1", body: "First insight paragraph.", position: 1 },
  { id: "on-presence-2", body: "Second insight paragraph.", position: 2 },
];

describe("scroll behavior", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the sticky header on reading pages when at least 30% of the footer is visible", () => {
    vi.spyOn(blogsHook, "usePublishedBlog").mockReturnValue({
      blog: undefined,
      loading: false,
      error: null,
    });

    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: 800,
    });
    let scrollY = 0;
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      get: () => scrollY,
    });

    vi.spyOn(songsHook, "usePublishedSongs").mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof songsHook.usePublishedSongs>);

    const queryClient = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/read/sample"]}>
          <SiteLayout>
            <div>Article body</div>
          </SiteLayout>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const header = container.querySelector("header")!;
    const footer = container.querySelector("footer")!;

    let footerTop = 1000;
    footer.getBoundingClientRect = () =>
      ({
        top: footerTop,
        bottom: footerTop + 400,
        height: 400,
        left: 0,
        right: 1200,
        width: 1200,
        x: 0,
        y: footerTop,
        toJSON: () => ({}),
      }) as DOMRect;

    scrollY = 300;
    footerTop = 750; // 50px visible out of 400px (12.5%)
    fireEvent.scroll(window);
    expect(header.className).toContain("-translate-y-full");

    scrollY = 500;
    footerTop = 680; // 120px visible out of 400px (30%)
    fireEvent.scroll(window);
    expect(header.className).toContain("translate-y-0");
  });

  it("renders the two-column Insights reader with index list and navigation controls", () => {
    vi.spyOn(writingsHook, "usePagedInsights").mockReturnValue({
      data: {
        items: sampleBlocks,
        totalCount: 2,
        pageNumber: 1,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.usePagedInsights>);

    const queryClient = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/notes"]}>
          <Notes />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole("list", { name: "Insight openings" }),
    ).toBeInTheDocument();
    const articleEl = container.querySelector("article");
    expect(articleEl).toHaveTextContent("First insight paragraph.");
    expect(screen.getByRole("button", { name: "Previous insight" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next insight" })).toBeEnabled();
  });
});
