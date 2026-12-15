import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import * as supabaseLib from "@/lib/supabase";
import * as contentLib from "@/data/content";
import * as writingsHook from "@/hooks/use-writings";
import * as blogsHook from "@/hooks/use-blogs";
import { bulkUpdateBlogStatus } from "@/lib/blog";
import AdminBlogs from "@/pages/admin/AdminBlogs";
import Archive from "@/pages/Archive";
import ReadingPage from "@/pages/ReadingPage";
import SiteLayout from "@/components/SiteLayout";

vi.mock("@/hooks/use-admin-auth", () => ({
  useAdminAuth: () => ({
    session: { user: { id: "admin-1", email: "admin@example.com" } },
    logout: vi.fn(),
  }),
}));

describe("Archive status and public Archive page", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
  });

  it("supports archived status in bulkUpdateBlogStatus and AdminBlogs multiselect", async () => {
    const patchSpy = vi
      .spyOn(supabaseLib, "supabaseFetch")
      .mockResolvedValue([]);

    await bulkUpdateBlogStatus(
      [
        { id: "id-1", published_at: null },
        { id: "id-2", published_at: "2026-10-01T00:00:00Z" },
      ],
      "archived",
    );

    expect(patchSpy).toHaveBeenCalledWith(
      "/rest/v1/blogs?id=in.(id-1,id-2)",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ status: "archived" }),
      }),
    );

    const items = [
      {
        id: "a-1",
        slug: "first-article",
        title: "First Article",
        excerpt: "",
        type: "article",
        status: "published",
        published_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "a-2",
        slug: "archived-article",
        title: "Archived Article",
        excerpt: "",
        type: "article",
        status: "archived",
        published_at: null,
      },
    ];

    vi.spyOn(supabaseLib, "supabaseFetchWithCount").mockImplementation(
      async (path) => {
        if (path.includes("select=id&")) return { data: [], count: 2 };
        return { data: items, count: 2 };
      },
    );

    render(
      <MemoryRouter initialEntries={["/admin/blogs"]}>
        <AdminBlogs />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Archived Article")).toBeInTheDocument();
    });
    expect(screen.getByText("archived")).toBeInTheDocument();

    patchSpy.mockClear();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Select First Article" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Archive selected" }));

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        "/rest/v1/blogs?id=in.(a-1)",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ status: "archived" }),
        }),
      );
    });
  });

  it("splits archived items into Articles, Insights, and Series tabs with 10-item pagination", async () => {
    vi.spyOn(writingsHook, "useArchivedCounts").mockReturnValue({
      data: { article: 11, note: 2, series: 1 },
      isLoading: false,
      isError: false,
    } as unknown as ReturnType<typeof writingsHook.useArchivedCounts>);

    vi.spyOn(writingsHook, "usePagedArchivedArticles").mockImplementation(
      (type, pageNumber) => {
        if (type === "article") {
          const items =
            pageNumber === 2
              ? [
                  {
                    id: "arc-11",
                    slug: "archived-article-11",
                    title: "archived article 11",
                    excerpt: "Page two excerpt",
                    body: "Body 11",
                    date: "1 November 2026",
                    type: "article" as const,
                    status: "archived" as const,
                  },
                ]
              : Array.from({ length: 10 }, (_, idx) => ({
                  id: `arc-${idx + 1}`,
                  slug: `archived-article-${idx + 1}`,
                  title: `archived article ${idx + 1}`,
                  excerpt: `Excerpt ${idx + 1}`,
                  body: `Body ${idx + 1}`,
                  date: "10 November 2026",
                  type: "article" as const,
                  status: "archived" as const,
                }));

          return {
            data: { items, totalCount: 11 },
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
          } as unknown as ReturnType<
            typeof writingsHook.usePagedArchivedArticles
          >;
        }

        return {
          data: {
            items: [
              {
                id: "note-arc-1",
                slug: "archived-insight-1",
                title: "archived insight one",
                excerpt: "",
                body: "Quiet attention waits without effort.",
                date: "2 November 2026",
                type: "note" as const,
                status: "archived" as const,
              },
            ],
            totalCount: 2,
          },
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        } as unknown as ReturnType<typeof writingsHook.usePagedArchivedArticles>;
      },
    );

    vi.spyOn(writingsHook, "usePagedArchivedSeries").mockReturnValue({
      data: {
        items: [
          {
            title: "Older Reflections",
            articles: [
              {
                id: "ser-arc-1",
                slug: "older-part-1",
                title: "older part 1",
                excerpt: "",
                body: "Series opening text.",
                date: "3 November 2026",
                type: "series" as const,
                seriesTitle: "Older Reflections",
                seriesPart: 1,
                seriesTotalParts: 1,
                status: "archived" as const,
              },
            ],
          },
        ],
        totalCount: 1,
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.usePagedArchivedSeries>);

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/archive"]}>
          <Archive />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Archive" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Archived Article 1")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Archived Article 11")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Insights/i }));
    fireEvent.click(screen.getByRole("tab", { name: /Insights/i }));
    expect(screen.getByText("Archived Insight One")).toBeInTheDocument();
    expect(
      screen.getByText("Quiet attention waits without effort."),
    ).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Series/i }));
    fireEvent.click(screen.getByRole("tab", { name: /Series/i }));
    expect(screen.getByText("Older Reflections")).toBeInTheDocument();
    expect(screen.getByText("Begin with Part 1 →")).toHaveAttribute(
      "href",
      "/read/older-part-1",
    );
  });

  it("adds Archive navigation in SiteLayout and opens archived writings on ReadingPage", () => {
    vi.spyOn(blogsHook, "usePublishedBlog").mockReturnValue({
      blog: {
        id: "arc-99",
        slug: "old-river-note",
        title: "Old River Note",
        excerpt: "",
        body: "Archived body",
        date: "Archived",
        type: "article",
        status: "archived",
      },
      loading: false,
      error: null,
    });

    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

    vi.spyOn(writingsHook, "useArchivedWriting").mockReturnValue({
      data: {
        article: {
          id: "arc-99",
          slug: "old-river-note",
          title: "old river note",
          excerpt: "",
          body: "Water moves effortlessly around the stones.",
          date: "Archived",
          type: "article",
          status: "archived",
        },
        siblings: [],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useArchivedWriting>);

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/read/old-river-note"]}>
          <SiteLayout wide>
            <Routes>
              <Route path="/read/:slug" element={<ReadingPage />} />
            </Routes>
          </SiteLayout>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("link", { name: "Archive" })).toHaveAttribute(
      "href",
      "/archive",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Old River Note" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Archived")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Back to Archive/i }),
    ).toHaveAttribute("href", "/archive");
  });

  it("counts unique series_title values in fetchArchivedCounts", async () => {
    const mockFrom = vi.fn().mockImplementation(() => {
      let selectedCols = "";
      let typeFilter = "";
      const chain: any = {
        select: (cols: string) => {
          selectedCols = cols;
          return chain;
        },
        eq: (col: string, val: string) => {
          if (col === "type") typeFilter = val;
          return chain;
        },
        then: (resolve: (val: unknown) => void) => {
          if (typeFilter === "series" && selectedCols.includes("series_title")) {
            resolve({
              data: [
                { series_title: "Upanishad Notes", title: "Part 1" },
                { series_title: "Upanishad Notes", title: "Part 2" },
                { series_title: "River Reflections", title: "Part 1" },
              ],
              error: null,
            });
            return;
          }
          resolve({
            count: typeFilter === "article" ? 5 : 2,
            error: null,
          });
        },
      };
      return chain;
    });

    const originalClient = supabaseLib.supabase;
    Object.defineProperty(supabaseLib, "supabase", {
      configurable: true,
      writable: true,
      value: { from: mockFrom },
    });

    try {
      const counts = await contentLib.fetchArchivedCounts();
      expect(counts).toEqual({
        article: 5,
        note: 2,
        series: 2,
      });
    } finally {
      Object.defineProperty(supabaseLib, "supabase", {
        configurable: true,
        writable: true,
        value: originalClient,
      });
    }
  });

  it("hides Archive tab in SiteLayout on home when there are no archived posts and shows it when present", () => {
    vi.spyOn(blogsHook, "usePublishedBlog").mockReturnValue({
      blog: null,
      loading: false,
      error: null,
    });
    const countsSpy = vi
      .spyOn(writingsHook, "useArchivedCounts")
      .mockReturnValue({
        data: { article: 0, note: 0, series: 0 },
      } as unknown as ReturnType<typeof writingsHook.useArchivedCounts>);

    const queryClient = new QueryClient();
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/"]}>
          <SiteLayout wide>
            <div>Home</div>
          </SiteLayout>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.queryByRole("link", { name: "Archive" }),
    ).not.toBeInTheDocument();

    countsSpy.mockReturnValue({
      data: { article: 1, note: 0, series: 0 },
    } as unknown as ReturnType<typeof writingsHook.useArchivedCounts>);

    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/"]}>
          <SiteLayout wide>
            <div>Home</div>
          </SiteLayout>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("link", { name: "Archive" })).toHaveAttribute(
      "href",
      "/archive",
    );
  });
});
