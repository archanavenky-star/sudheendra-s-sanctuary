import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Notes from "@/pages/Notes";
import SiteLayout from "@/components/SiteLayout";
import * as writingsHook from "@/hooks/use-writings";
import * as blogsHook from "@/hooks/use-blogs";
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

    const { container } = render(
      <MemoryRouter initialEntries={["/read/sample"]}>
        <SiteLayout>
          <div>Article body</div>
        </SiteLayout>
      </MemoryRouter>,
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

  it("renders a single sticky manuscript scroll column with bottom Next/Previous buttons and inner scroll sync", () => {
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

    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1280,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: 800,
    });
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    }) as typeof window.requestAnimationFrame;

    const queryClient = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/notes"]}>
          <Notes />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByRole("list", { name: "Insight openings" }),
    ).not.toBeInTheDocument();

    const section = container.querySelector("section")!;
    const runway = section.parentElement!;
    const articleEl = container.querySelector("article")!;
    const prevButton = screen.getByRole("button", { name: "Previous insight" });
    const nextButton = screen.getByRole("button", { name: "Next insight" });

    expect(section.style.borderImageSource).toContain("manuscript-scroll");
    expect(
      Boolean(
        articleEl.compareDocumentPosition(prevButton) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        articleEl.compareDocumentPosition(nextButton) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    Object.defineProperty(articleEl, "scrollHeight", { configurable: true, value: 800 });
    Object.defineProperty(articleEl, "clientHeight", { configurable: true, value: 500 });

    let runwayTop = 320;
    runway.getBoundingClientRect = () =>
      ({
        top: runwayTop,
        bottom: runwayTop + 1068,
        left: 160,
        right: 980,
        width: 820,
        height: 1068,
        x: 160,
        y: runwayTop,
        toJSON: () => ({}),
      }) as DOMRect;

    fireEvent(window, new Event("resize"));
    expect(section.style.position).toBe("sticky");
    expect(section.style.top).toBe("16px");
    expect(section.style.height).toBe("768px");
    expect(runway.style.minHeight).toBe("1068px");

    // Phase 1: before reaching stickyTop (16px)
    fireEvent.scroll(window);
    expect(articleEl.scrollTop).toBe(0);

    // Phase 2: sticky while scrolling inner content (16 - (-104) = 120px)
    runwayTop = -104;
    fireEvent.scroll(window);
    expect(section.style.position).toBe("sticky");
    expect(articleEl.scrollTop).toBe(120);

    // Phase 3: inner scroll exhausted (300px), runway ends cleanly to continue page scroll
    runwayTop = -360;
    fireEvent.scroll(window);
    expect(section.style.position).toBe("sticky");
    expect(articleEl.scrollTop).toBe(300);
  });
});
