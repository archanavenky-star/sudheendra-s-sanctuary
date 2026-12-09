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

describe("scroll to top behavior", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("scrolls to top on desktop when selecting or stepping through insights", () => {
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
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/notes"]}>
          <Notes />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const nextButton = screen.getByRole("button", { name: "Next insight" });
    fireEvent.click(nextButton);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: "smooth" });

    const prevButton = screen.getByRole("button", { name: "Previous insight" });
    fireEvent.click(prevButton);
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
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

  it("pins the insights section, scrolls inner content, then continues scrolling the section", async () => {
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

    const section = container.querySelector("section")!;
    const placeholder = section.parentElement!;
    const listEl = container.querySelector("ol")!;
    const articleEl = container.querySelector("article")!;

    Object.defineProperty(listEl, "scrollHeight", { configurable: true, value: 900 });
    Object.defineProperty(listEl, "clientHeight", { configurable: true, value: 600 });
    Object.defineProperty(articleEl, "scrollHeight", { configurable: true, value: 500 });
    Object.defineProperty(articleEl, "clientHeight", { configurable: true, value: 500 });

    let placeholderTop = 320;
    placeholder.getBoundingClientRect = () =>
      ({
        top: placeholderTop,
        bottom: placeholderTop + 1060,
        left: 80,
        right: 1200,
        width: 1120,
        height: 1060,
        x: 80,
        y: placeholderTop,
        toJSON: () => ({}),
      }) as DOMRect;

    // Phase 1: before section reaches stickyTop (16px)
    fireEvent.scroll(window);
    expect(section.style.position).toBe("relative");
    expect(listEl.scrollTop).toBe(0);

    // Phase 2: sticky while scrolling inner content (offset = 16 - (-104) = 120px)
    placeholderTop = -104;
    fireEvent.scroll(window);
    expect(section.style.position).toBe("fixed");
    expect(section.style.top).toBe("16px");
    expect(listEl.scrollTop).toBe(120);

    // Phase 3: inner scroll exhausted (300px), section docks at bottom to continue scrolling
    placeholderTop = -320;
    fireEvent.scroll(window);
    expect(section.style.position).toBe("relative");
    expect(section.style.top).toBe("300px");
    expect(listEl.scrollTop).toBe(300);
  });
});
