import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminEditor from "@/pages/admin/AdminEditor";
import AdminPreview from "@/pages/admin/AdminPreview";
import SiteLayout from "@/components/SiteLayout";
import * as writingsHook from "@/hooks/use-writings";
import * as blogLib from "@/lib/blog";
import {
  blogInputToPreviewArticle,
  getBlogPreviewUrl,
  loadBlogPreviewDraft,
  saveBlogPreviewDraft,
} from "@/lib/blog-preview";

vi.mock("@/hooks/use-admin-auth", () => ({
  useAdminAuth: () => ({
    session: { user: { id: "admin-1", email: "admin@example.com" } },
    logout: vi.fn(),
  }),
}));

describe("blog editor full-page preview", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.scrollTo = vi.fn();
  });

  it("serializes unsaved form fields and builds preview URLs", () => {
    const key = saveBlogPreviewDraft({
      slug: "",
      title: "stillness in the valley",
      excerpt: "Brief excerpt",
      body: "## quiet morning\n\nStillness speaks before words.",
      type: "article",
      status: "draft",
      authorName: "Sudheendra Chaitanya",
    });

    const loaded = loadBlogPreviewDraft(key);
    expect(loaded?.form.title).toBe("stillness in the valley");

    const article = blogInputToPreviewArticle(loaded!.form);
    expect(article.slug).toBe("stillness-in-the-valley");
    expect(article.date).toBe("Draft preview");
    expect(getBlogPreviewUrl(key)).toBe(
      `/admin/blogs/preview?key=${encodeURIComponent(key)}`,
    );
    expect(getBlogPreviewUrl(key, "42")).toBe(
      `/admin/blogs/42/preview?key=${encodeURIComponent(key)}`,
    );
  });

  it("opens a new preview tab from AdminEditor with current unsaved content", () => {
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);

    render(
      <MemoryRouter initialEntries={["/admin/blogs/new"]}>
        <Routes>
          <Route path="/admin/blogs/new" element={<AdminEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const titleInput = screen.getByLabelText("Title");
    fireEvent.change(titleInput, { target: { value: "dawn over kailash" } });

    const editor = document.getElementById("body")!;
    editor.innerHTML = "<p>First light rests on snow.</p>";
    fireEvent.input(editor);

    fireEvent.click(screen.getByRole("button", { name: /preview page/i }));

    expect(openSpy).toHaveBeenCalledTimes(1);
    const [url, target] = openSpy.mock.calls[0];
    expect(target).toBe("_blank");
    expect(String(url)).toMatch(/^\/admin\/blogs\/preview\?key=/);

    const key = new URLSearchParams(String(url).split("?")[1]).get("key")!;
    const saved = loadBlogPreviewDraft(key);
    expect(saved?.form.title).toBe("dawn over kailash");
    expect(saved?.form.body).toContain("First light rests on snow.");
  });

  it("strips all formatting and markdown with Paragraph and toggles H2 without adding p or br tags", () => {
    render(
      <MemoryRouter initialEntries={["/admin/blogs/new"]}>
        <Routes>
          <Route path="/admin/blogs/new" element={<AdminEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const toolbar = screen.getByRole("toolbar", {
      name: "Formatting toolbar",
    });
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(toolbar.className).toContain("sticky");
    expect(toolbar.className).toContain(
      "top-[var(--admin-header-height,5rem)]",
    );

    const editor = document.getElementById("body")!;
    editor.innerHTML =
      '<h2><strong>## **Bold**</strong> <em>*italic*</em> <a href="https://example.com">link</a></h2>';

    const selectNodeContents = (node: Node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    };

    selectNodeContents(editor.querySelector("h2")!);
    fireEvent.click(screen.getByRole("button", { name: "Paragraph" }));

    expect(editor.innerHTML).toBe("Bold italic link");
    expect(editor.querySelector("p")).toBeNull();
    expect(editor.querySelector("br")).toBeNull();
    expect(editor.querySelector("h2,strong,em,a")).toBeNull();

    // Toggling H2 adds <h2> only and re-clicking H2 removes it without inserting <br> or <p>.
    selectNodeContents(editor);
    fireEvent.click(screen.getByRole("button", { name: "H2" }));
    expect(editor.innerHTML).toBe("<h2>Bold italic link</h2>");
    expect(editor.querySelector("br")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "H2" }));
    expect(editor.innerHTML).toBe("Bold italic link");
    expect(editor.querySelector("h2")).toBeNull();
    expect(editor.querySelector("br")).toBeNull();
    expect(editor.querySelector("p")).toBeNull();
  });

  it("strips inline and block markdown when Paragraph is clicked on plain markdown text", () => {
    render(
      <MemoryRouter initialEntries={["/admin/blogs/new"]}>
        <Routes>
          <Route path="/admin/blogs/new" element={<AdminEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const editor = document.getElementById("body")!;
    editor.textContent = "> **Quiet** ~~old~~ ++underline++ [note](https://example.com)";
    const range = document.createRange();
    range.selectNodeContents(editor);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    fireEvent.click(screen.getByRole("button", { name: "Paragraph" }));

    expect(editor.innerHTML).toBe("Quiet old underline note");
    expect(editor.querySelector("p,br")).toBeNull();
  });

  it("preserves pre-existing br tags and supports Undo and Redo across formatting and typing", () => {
    render(
      <MemoryRouter initialEntries={["/admin/blogs/new"]}>
        <Routes>
          <Route path="/admin/blogs/new" element={<AdminEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const editor = document.getElementById("body")!;
    editor.innerHTML = "<h2><strong>Line one</strong><br>Line two</h2>";
    fireEvent.input(editor);

    const selectAllIn = (node: Node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
    };

    // Paragraph removes <h2> and <strong> while preserving the pre-existing <br>
    selectAllIn(editor.querySelector("h2")!);
    fireEvent.click(screen.getByRole("button", { name: "Paragraph" }));
    expect(editor.innerHTML).toBe("Line one<br>Line two");

    // Re-applying H2 then toggling off preserves the pre-existing <br>
    selectAllIn(editor);
    fireEvent.click(screen.getByRole("button", { name: "H2" }));
    expect(editor.innerHTML).toBe("<h2>Line one<br>Line two</h2>");

    fireEvent.click(screen.getByRole("button", { name: "H2" }));
    expect(editor.innerHTML).toBe("Line one<br>Line two");

    // Undo / Redo toolbar buttons step cleanly through formatting history
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(editor.innerHTML).toBe("<h2>Line one<br>Line two</h2>");

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(editor.innerHTML).toBe("Line one<br>Line two");

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(editor.innerHTML).toBe(
      "<h2><strong>Line one</strong><br>Line two</h2>",
    );

    fireEvent.click(screen.getByRole("button", { name: "Redo" }));
    expect(editor.innerHTML).toBe("Line one<br>Line two");

    // Keyboard Ctrl+Z / Ctrl+Y also trigger Undo / Redo
    fireEvent.keyDown(editor, { key: "z", ctrlKey: true });
    expect(editor.innerHTML).toBe(
      "<h2><strong>Line one</strong><br>Line two</h2>",
    );

    fireEvent.keyDown(editor, { key: "y", ctrlKey: true });
    expect(editor.innerHTML).toBe("Line one<br>Line two");
  });

  it("preserves paragraph structure and line breaks across 3 selected paragraphs on Paragraph click", () => {
    render(
      <MemoryRouter initialEntries={["/admin/blogs/new"]}>
        <Routes>
          <Route path="/admin/blogs/new" element={<AdminEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const editor = document.getElementById("body")!;
    editor.innerHTML =
      "<p>First <strong>bold</strong><br>line</p><p><em>Second</em> paragraph</p><p>Third <u>underline</u></p>";
    fireEvent.input(editor);

    const range = document.createRange();
    range.selectNodeContents(editor);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);

    fireEvent.click(screen.getByRole("button", { name: "Paragraph" }));

    expect(editor.innerHTML).toBe(
      "<p>First bold<br>line</p><p>Second paragraph</p><p>Third underline</p>",
    );
  });

  it("allows removing an existing cover image in AdminEditor", async () => {
    vi.spyOn(blogLib, "getAdminBlog").mockResolvedValue({
      id: "blog-with-cover",
      slug: "mountain-dawn",
      title: "Mountain Dawn",
      excerpt: "Quiet morning",
      body: "<p>Light arrives gently.</p>",
      type: "article",
      cover_image_url: "https://example.com/cover.jpg",
      coverImageUrl: "https://example.com/cover.jpg",
      date: "Draft",
      status: "draft",
    });

    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);

    render(
      <MemoryRouter initialEntries={["/admin/blogs/blog-with-cover/edit"]}>
        <Routes>
          <Route path="/admin/blogs/:id/edit" element={<AdminEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByAltText("Cover preview")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /remove image/i }));
    expect(screen.queryByAltText("Cover preview")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /preview page/i }));
    const previewUrl = String(openSpy.mock.calls[0][0]);
    const key = new URLSearchParams(previewUrl.split("?")[1]).get("key")!;
    expect(loadBlogPreviewDraft(key)?.form.coverImageUrl).toBeUndefined();
  });

  it("renders AdminPreview inside SiteLayout matching the public ReadingPage", () => {
    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

    const key = saveBlogPreviewDraft({
      slug: "dawn-over-kailash",
      title: "dawn over kailash",
      excerpt: "",
      body: "## silent peaks\n\nFirst light rests on snow.",
      type: "article",
      coverImageUrl: "https://example.com/kailash-cover.jpg",
      status: "draft",
      authorName: "Sudheendra Chaitanya",
    });

    const queryClient = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[getBlogPreviewUrl(key)]}>
          <SiteLayout wide>
            <Routes>
              <Route path="/admin/blogs/preview" element={<AdminPreview />} />
            </Routes>
          </SiteLayout>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      screen.getByText(/Preview mode · Matches published reading page/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Main navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Dawn over Kailash" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Silent Peaks" }),
    ).toBeInTheDocument();
    expect(screen.getByText("First light rests on snow.")).toBeInTheDocument();
    const headerImg = container.querySelector(
      'article header img[src="https://example.com/kailash-cover.jpg"]',
    );
    expect(headerImg).toBeInTheDocument();
  });

  it("falls back to loading the saved admin blog when preview key is absent", async () => {
    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: [],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

    vi.spyOn(blogLib, "getAdminBlog").mockResolvedValue({
      id: "blog-99",
      slug: "saved-draft",
      title: "the river knows",
      excerpt: "",
      body: "Water finds every quiet bend.",
      type: "series",
      seriesTitle: "Mountain Rivers",
      seriesPart: 2,
      seriesTotalParts: 4,
      date: "Draft",
      status: "draft",
    });

    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/admin/blogs/blog-99/preview"]}>
          <Routes>
            <Route
              path="/admin/blogs/:id/preview"
              element={<AdminPreview />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "The River Knows" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Part 2 of 4")).toBeInTheDocument();
    expect(
      screen.getByText("Water finds every quiet bend."),
    ).toBeInTheDocument();
  });
});
