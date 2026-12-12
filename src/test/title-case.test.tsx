import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import BlogBody from "@/components/BlogBody";
import CollectionPage from "@/components/CollectionPage";
import Notes from "@/pages/Notes";
import ReadingPage from "@/pages/ReadingPage";
import * as writingsHook from "@/hooks/use-writings";

describe("Title Case headings across articles and series", () => {
  it("formats Markdown h1, h2, and h3 headings in BlogBody when titleCaseHeadings is enabled", () => {
    const markdown = [
      "# the spirit of inquiry",
      "",
      "## the misunderstanding of surrender",
      "",
      "### key points at a glance",
      "",
      "Body text stays lowercase as written.",
    ].join("\n");

    render(<BlogBody body={markdown} titleCaseHeadings />);

    expect(screen.getByRole("heading", { level: 2, name: "The Spirit of Inquiry" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "The Misunderstanding of Surrender" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "Key Points at a Glance" })).toBeInTheDocument();
    expect(screen.getByText("Body text stays lowercase as written.")).toBeInTheDocument();
  });

  it("formats HTML h2 and h3 headings in BlogBody when titleCaseHeadings is enabled", () => {
    const html = "<h2>water finds its level</h2><h3>the art of non-resistance</h3><p>Regular body text.</p>";
    render(<BlogBody body={html} titleCaseHeadings />);

    expect(screen.getByRole("heading", { level: 2, name: "Water Finds Its Level" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "The Art of Non-Resistance" })).toBeInTheDocument();
  });

  it("formats article titles in CollectionPage", () => {
    render(
      <MemoryRouter>
        <CollectionPage
          title="articles"
          description="Essays"
          emblem={<span />}
          page={1}
          pageCount={1}
          onPageChange={() => {}}
          items={[
            {
              id: "1",
              slug: "water-finds-its-level",
              title: "water finds its level",
              excerpt: "On surrender.",
              date: "1 December 2026",
              body: "",
              type: "article",
            },
          ]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Articles" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Water Finds Its Level" })).toBeInTheDocument();
  });

  it("formats insight titles and headings the same as articles in Notes and ReadingPage", () => {
    vi.spyOn(writingsHook, "usePagedInsights").mockReturnValue({
      data: {
        items: [
          {
            id: "quiet-fragments-1",
            slug: "quiet-fragments",
            title: "quiet fragments",
            body: "## holding lightly\n\nPresence remains.\n\n> Hold your name lightly.",
            position: 1,
          },
        ],
        totalCount: 1,
        pageNumber: 1,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.usePagedInsights>);

    const queryClient = new QueryClient();
    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/notes"]}>
          <Notes />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Quiet Fragments" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Holding Lightly" })).toBeInTheDocument();
    expect(screen.getByText("Hold your name lightly.")).toBeInTheDocument();
    unmount();

    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: [
        {
          id: "n1",
          slug: "quiet-fragments",
          title: "quiet fragments",
          excerpt: "On presence.",
          body: "## holding lightly\n\nPresence remains.",
          type: "note",
          date: "12 December 2026",
        },
      ],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/read/quiet-fragments"]}>
          <Routes>
            <Route path="/read/:slug" element={<ReadingPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Quiet Fragments" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Holding Lightly" })).toBeInTheDocument();
  });
});
