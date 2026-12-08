import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Notes from "@/pages/Notes";
import * as writingsHook from "@/hooks/use-writings";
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
});
