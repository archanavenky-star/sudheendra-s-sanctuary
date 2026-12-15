import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import * as writingsHook from "@/hooks/use-writings";
import WritingSearch from "@/components/WritingSearch";
import type { Article } from "@/data/content";

const sampleSearchWritings: Article[] = [
  {
    id: "pub-1",
    slug: "stillness-in-motion",
    title: "Stillness in Motion",
    excerpt: "Published contemplation.",
    date: "13 December 2026",
    type: "article",
    status: "published",
    body: "Listening with quiet attention.",
  },
  {
    id: "arch-1",
    slug: "older-stillness",
    title: "Older Stillness",
    excerpt: "Archived contemplation.",
    date: "02 November 2026",
    type: "note",
    status: "archived",
    body: "Resting in quiet awareness.",
  },
  {
    id: "arch-2",
    slug: "mountain-rivers-1",
    title: "At the Source",
    excerpt: "Series part.",
    date: "01 October 2026",
    type: "series",
    seriesTitle: "Mountain Rivers",
    seriesPart: 1,
    status: "archived",
    body: "Flowing steadily toward the sea.",
  },
];

describe("WritingSearch (published + archived)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("searches both published and archived writings inside the site layout search popover", () => {
    const spy = vi
      .spyOn(writingsHook, "useSearchableWritings")
      .mockImplementation(
        (enabled = true) =>
          ({
            data: enabled ? sampleSearchWritings : [],
            isLoading: false,
            isError: false,
          }) as unknown as ReturnType<typeof writingsHook.useSearchableWritings>,
      );

    render(
      <MemoryRouter>
        <WritingSearch />
      </MemoryRouter>,
    );

    // Not fetched until opened
    expect(spy).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByRole("button", { name: /Search writings/i }));
    expect(spy).toHaveBeenCalledWith(true);

    const input = screen.getByPlaceholderText(/Search the writings/i);
    fireEvent.change(input, { target: { value: "stillness" } });

    const publishedLink = screen.getByRole("link", {
      name: /Stillness in Motion/i,
    });
    expect(publishedLink).toHaveAttribute("href", "/read/stillness-in-motion");
    expect(screen.getByText(/^article$/i)).toBeInTheDocument();

    const archivedLink = screen.getByRole("link", { name: /Older Stillness/i });
    expect(archivedLink).toHaveAttribute("href", "/read/older-stillness");
    expect(screen.getByText(/Insight · Archived/i)).toBeInTheDocument();

    // Matches archived series by seriesTitle as well
    fireEvent.change(input, { target: { value: "Mountain Rivers" } });
    const archivedSeriesLink = screen.getByRole("link", {
      name: /At the Source/i,
    });
    expect(archivedSeriesLink).toHaveAttribute(
      "href",
      "/read/mountain-rivers-1",
    );
    expect(screen.getByText(/series · Archived/i)).toBeInTheDocument();
  });
});
