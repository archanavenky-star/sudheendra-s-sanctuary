import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import * as supabaseLib from "@/lib/supabase";
import {
  bulkDeleteBlogs,
  bulkUpdateBlogStatus,
  listAdminBlogCounts,
  listAdminBlogsPage,
} from "@/lib/blog";
import AdminBlogs from "@/pages/admin/AdminBlogs";

vi.mock("@/hooks/use-admin-auth", () => ({
  useAdminAuth: () => ({
    session: { user: { id: "admin-1", email: "admin@example.com" } },
    logout: vi.fn(),
  }),
}));

describe("admin blogs pagination and type separation", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
  });

  it("queries Supabase REST API with type filter, limit 20, offset, and sanitized search", async () => {
    const spy = vi.spyOn(supabaseLib, "supabaseFetchWithCount").mockResolvedValue({
      data: [
        {
          id: "1",
          slug: "article-21",
          title: "Article 21",
          excerpt: "",
          type: "article",
          status: "published",
          published_at: "2026-12-01T00:00:00Z",
        },
      ],
      count: 45,
    });

    const result = await listAdminBlogsPage({
      type: "article",
      page: 2,
      pageSize: 20,
      search: "quiet (mind)",
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const calledPath = spy.mock.calls[0][0];
    expect(calledPath).toContain("type=eq.article");
    expect(calledPath).toContain("limit=20");
    expect(calledPath).toContain("offset=20");
    expect(calledPath).toContain("or=%28title.ilike.*quiet+mind*");
    expect(result.totalCount).toBe(45);
    expect(result.items).toHaveLength(1);
  });

  it("fetches counts per type in listAdminBlogCounts", async () => {
    vi.spyOn(supabaseLib, "supabaseFetchWithCount")
      .mockResolvedValueOnce({ data: [], count: 24 })
      .mockResolvedValueOnce({ data: [], count: 15 })
      .mockResolvedValueOnce({ data: [], count: 8 });

    const counts = await listAdminBlogCounts();
    expect(counts).toEqual({ article: 24, note: 15, series: 8 });
  });

  it("renders separated tabs and 20-item pagination in AdminBlogs", async () => {
    const page1Articles = Array.from({ length: 20 }, (_, i) => ({
      id: `a-${i + 1}`,
      slug: `article-${i + 1}`,
      title: `Article ${i + 1}`,
      excerpt: "",
      type: "article",
      status: "published",
      published_at: "2026-12-01T00:00:00Z",
    }));
    const page2Articles = [
      {
        id: "a-21",
        slug: "article-21",
        title: "Article 21",
        excerpt: "",
        type: "article",
        status: "draft",
        published_at: null,
      },
    ];
    const insightItems = [
      {
        id: "n-1",
        slug: "insight-1",
        title: "Insight 1",
        excerpt: "",
        type: "note",
        status: "published",
        published_at: "2026-12-01T00:00:00Z",
      },
    ];
    const seriesItems = [
      {
        id: "s-1",
        slug: "series-part-1",
        title: "Series Part 1",
        excerpt: "",
        type: "series",
        series_title: "Upanishad",
        series_part: 1,
        status: "published",
        published_at: "2026-12-01T00:00:00Z",
      },
    ];

    vi.spyOn(supabaseLib, "supabaseFetchWithCount").mockImplementation(async (path) => {
      if (path.includes("select=id&type=eq.article")) return { data: [], count: 21 };
      if (path.includes("select=id&type=eq.note")) return { data: [], count: 1 };
      if (path.includes("select=id&type=eq.series")) return { data: [], count: 1 };
      if (path.includes("type=eq.note")) return { data: insightItems, count: 1 };
      if (path.includes("type=eq.series")) return { data: seriesItems, count: 1 };
      if (path.includes("offset=20")) return { data: page2Articles, count: 21 };
      return { data: page1Articles, count: 21 };
    });

    render(
      <MemoryRouter initialEntries={["/admin/blogs"]}>
        <AdminBlogs />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("Article 1")).toBeInTheDocument();
    });
    expect(screen.getByText("Showing 1–20 of 21")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(screen.getByText("Article 21")).toBeInTheDocument();
    });
    expect(screen.getByText("Showing 21–21 of 21")).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Insights/i }));
    fireEvent.click(screen.getByRole("tab", { name: /Insights/i }));
    await waitFor(() => {
      expect(screen.getByText("Insight 1")).toBeInTheDocument();
    });

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Series/i }));
    fireEvent.click(screen.getByRole("tab", { name: /Series/i }));
    await waitFor(() => {
      expect(screen.getByText("Series Part 1")).toBeInTheDocument();
      expect(screen.getByText("Upanishad · Part 1")).toBeInTheDocument();
    });
  });

  it("bulk publishes and drafts selected items via bulkUpdateBlogStatus", async () => {
    const fetchSpy = vi.spyOn(supabaseLib, "supabaseFetch").mockResolvedValue([]);

    await bulkUpdateBlogStatus(
      [
        { id: "id-1", published_at: null },
        { id: "id-2", published_at: "2026-01-01T00:00:00Z" },
      ],
      "published",
    );

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenCalledWith(
      "/rest/v1/blogs?id=in.(id-2)",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ status: "published" }),
      }),
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      "/rest/v1/blogs?id=in.(id-1)",
      expect.objectContaining({ method: "PATCH" }),
    );

    fetchSpy.mockClear();
    await bulkUpdateBlogStatus(
      [
        { id: "id-1", published_at: "2026-01-01T00:00:00Z" },
        { id: "id-2", published_at: "2026-01-02T00:00:00Z" },
      ],
      "draft",
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      "/rest/v1/blogs?id=in.(id-1,id-2)",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ status: "draft", published_at: null }),
      }),
    );
  });

  it("supports multiselect publish and move to draft in AdminBlogs UI", async () => {
    const items = [
      {
        id: "a-1",
        slug: "first-draft",
        title: "First Draft",
        excerpt: "",
        type: "article",
        status: "draft",
        published_at: null,
      },
      {
        id: "a-2",
        slug: "second-published",
        title: "Second Published",
        excerpt: "",
        type: "article",
        status: "published",
        published_at: "2026-12-01T00:00:00Z",
      },
    ];

    vi.spyOn(supabaseLib, "supabaseFetchWithCount").mockImplementation(async (path) => {
      if (path.includes("select=id&")) return { data: [], count: 2 };
      return { data: items, count: 2 };
    });
    const patchSpy = vi.spyOn(supabaseLib, "supabaseFetch").mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={["/admin/blogs"]}>
        <AdminBlogs />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("First Draft")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("checkbox", { name: "Select all on this page" }));
    expect(screen.getByText("2 writings selected")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Publish selected" }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        "/rest/v1/blogs?id=in.(a-1)",
        expect.objectContaining({ method: "PATCH" }),
      );
    });

    patchSpy.mockClear();
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Second Published" }));
    fireEvent.click(screen.getByRole("button", { name: "Move to draft" }));
    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(
        "/rest/v1/blogs?id=in.(a-2)",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ status: "draft", published_at: null }),
        }),
      );
    });
  });

  it("bulk deletes selected items with confirmation", async () => {
    const deleteSpy = vi.spyOn(supabaseLib, "supabaseFetch").mockResolvedValue(undefined);
    await bulkDeleteBlogs(["a-1", "a-2"]);
    expect(deleteSpy).toHaveBeenCalledWith("/rest/v1/blogs?id=in.(a-1,a-2)", {
      method: "DELETE",
    });

    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const items = [
      {
        id: "a-1",
        slug: "first-draft",
        title: "First Draft",
        excerpt: "",
        type: "article",
        status: "draft",
        published_at: null,
      },
      {
        id: "a-2",
        slug: "second-draft",
        title: "Second Draft",
        excerpt: "",
        type: "article",
        status: "draft",
        published_at: null,
      },
    ];
    vi.spyOn(supabaseLib, "supabaseFetchWithCount").mockImplementation(async (path) => {
      if (path.includes("select=id&")) return { data: [], count: 2 };
      return { data: items, count: 2 };
    });
    const fetchSpy = vi.spyOn(supabaseLib, "supabaseFetch").mockResolvedValue(undefined);

    render(
      <MemoryRouter initialEntries={["/admin/blogs"]}>
        <AdminBlogs />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText("First Draft")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("checkbox", { name: "Select all on this page" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete selected" }));

    expect(confirmSpy).toHaveBeenCalledWith(
      "Delete 2 selected writings? This cannot be undone.",
    );
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith("/rest/v1/blogs?id=in.(a-1,a-2)", {
        method: "DELETE",
      });
    });
  });
});
