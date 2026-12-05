import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Notes from "@/pages/Notes";
import * as writingsHook from "@/hooks/use-writings";
import type { Article } from "@/data/content";

const sampleNotes: Article[] = [
  {
    id: "1",
    slug: "on-presence",
    title: "On Presence",
    excerpt: "You are this.",
    date: "15 January 2026",
    published_at: "2026-01-14T18:30:00+00:00",
    body: "First insight paragraph.\n\nSecond insight paragraph.",
    type: "note",
  },
];

describe("scroll to top behavior", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("scrolls to top on desktop when selecting or stepping through insights", () => {
    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: sampleNotes,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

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
