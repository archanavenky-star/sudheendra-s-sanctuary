import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Archive,
  ArrowLeft,
  ExternalLink,
  ImagePlus,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import AdminLayout from "@/components/AdminLayout";
import LoadingState from "@/components/LoadingState";
import { sanitizeHtml } from "@/lib/sanitize";
import {
  createBlog,
  getAdminBlog,
  slugify,
  updateBlog,
  type BlogInput,
  type BlogType,
  type BlogStatus,
} from "@/lib/blog";
import { uploadBlogImage } from "@/lib/supabase";
import { generateRandomNatureCoverImageUrl } from "@/lib/nature-images";
import { getBlogPreviewUrl, saveBlogPreviewDraft } from "@/lib/blog-preview";
import {
  clearEditorFormatting,
  toggleEditorBlockTag,
  type ToggleableBlockTag,
} from "@/lib/editor-formatting";
import { parseMarkdownTable } from "@/lib/text-formatter";

const todayIso = () => new Date().toISOString();

const AdminEditor = () => {
  const { id } = useParams<{ id: string }>();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<{ stack: string[]; index: number }>({
    stack: [""],
    index: 0,
  });
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const coverBusy = uploading || generatingImage || previewLoading;
  const [form, setForm] = useState<BlogInput>({
    slug: "",
    title: "",
    excerpt: "",
    body: "",
    type: "article",
    status: "draft",
    authorName: "Sudheendra Chaitanya",
  });

  useEffect(() => {
    if (!id) return;
    void getAdminBlog(id)
      .then((blog) => {
        if (!blog) {
          setError("Writing not found.");
          setLoading(false);
          return;
        }
        setForm({
          slug: blog.slug,
          title: blog.title,
          excerpt: blog.excerpt,
          body: blog.body,
          type: blog.type,
          seriesTitle: blog.seriesTitle,
          seriesPart: blog.seriesPart,
          seriesTotalParts: blog.seriesTotalParts,
          coverImageUrl: blog.cover_image_url ?? undefined,
          authorName: blog.author_name,
          status: blog.status,
          published_at: blog.published_at,
        });
        setLoading(false);
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "Could not load this writing.",
        );
        setLoading(false);
      });
  }, [id]);

  useEffect(() => {
    if (!editorRef.current || loading) return;
    const body = form.body || "";
    const initialHtml =
      /<\/?(p|h2|h3|strong|b|em|i|u|s|del|strike|blockquote|ul|ol|li|table|thead|tbody|tr|th|td|a|img|br)(\s|>)/i.test(
        body,
      )
        ? sanitizeHtml(body)
        : markdownToHtml(body);
    editorRef.current.innerHTML = initialHtml;
    historyRef.current = { stack: [initialHtml], index: 0 };
  }, [loading, id]);

  const set = <K extends keyof BlogInput>(key: K, value: BlogInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const insertMarkdown = (
    prefix: string,
    suffix = "",
    placeholder = "text",
  ) => {
    const textarea = document.getElementById(
      "body",
    ) as HTMLTextAreaElement | null;
    if (!textarea) return;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = form.body.slice(start, end) || placeholder;
    const next = `${form.body.slice(0, start)}${prefix}${selected}${suffix}${form.body.slice(end)}`;
    set("body", next);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(
        start + prefix.length,
        start + prefix.length + selected.length,
      );
    });
  };

  const save = async (status: BlogStatus) => {
    if (!form.title.trim() || !form.body.trim()) {
      setError("Title and content are required.");
      return;
    }
    const slug = form.slug.trim() || slugify(form.title);
    if (!slug) {
      setError("Please provide a valid slug.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        slug,
        excerpt:
          form.type === "article" || form.type === "note" ? form.excerpt : "",
        status,
        published_at:
          status === "published" ? form.published_at || todayIso() : null,
      };
      const saved =
        editing && id
          ? await updateBlog(id, payload)
          : await createBlog(payload);
      navigate(`/admin/blogs/${saved.id}/edit`, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the writing.",
      );
    } finally {
      setSaving(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await save(form.status);
  };

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const nextUrl = await uploadBlogImage(file);
      if (nextUrl && nextUrl !== form.coverImageUrl) {
        setPreviewLoading(true);
      }
      set("coverImageUrl", nextUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const generateRandomCover = async () => {
    setGeneratingImage(true);
    setError(null);
    try {
      const used = form.coverImageUrl
        ? new Set([form.coverImageUrl])
        : undefined;
      const nextUrl = await generateRandomNatureCoverImageUrl(used);
      if (!nextUrl) {
        throw new Error("Could not find a nature image right now. Try again.");
      }
      if (nextUrl !== form.coverImageUrl) {
        setPreviewLoading(true);
      }
      set("coverImageUrl", nextUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate a random image.",
      );
    } finally {
      setGeneratingImage(false);
    }
  };

  const openPreviewPage = () => {
    const previewKey = saveBlogPreviewDraft(form, id);
    const previewUrl = getBlogPreviewUrl(previewKey, id);
    window.open(previewUrl, "_blank", "noopener,noreferrer");
  };

  const pushHistorySnapshot = (html: string) => {
    const history = historyRef.current;
    if (history.stack[history.index] === html) return;
    const nextStack = history.stack.slice(0, history.index + 1);
    nextStack.push(html);
    if (nextStack.length > 200) nextStack.shift();
    historyRef.current = {
      stack: nextStack,
      index: nextStack.length - 1,
    };
  };

  const captureBeforeCommand = () => {
    if (editorRef.current) {
      pushHistorySnapshot(sanitizeHtml(editorRef.current.innerHTML));
    }
  };

  const syncEditorBody = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const html = sanitizeHtml(editor.innerHTML);
    set("body", html);
    pushHistorySnapshot(html);
  };

  const applyRestoredHtml = (html: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.innerHTML = html;
    editor.focus();
    const selection = window.getSelection();
    if (selection) {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    set("body", html);
  };

  const handleUndo = () => {
    const history = historyRef.current;
    if (history.index <= 0) return;
    history.index -= 1;
    applyRestoredHtml(history.stack[history.index]);
  };

  const handleRedo = () => {
    const history = historyRef.current;
    if (history.index >= history.stack.length - 1) return;
    history.index += 1;
    applyRestoredHtml(history.stack[history.index]);
  };

  const exec = (command: string, value?: string) => {
    captureBeforeCommand();
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncEditorBody();
  };

  const formatNormalParagraph = () => {
    const editor = editorRef.current;
    if (!editor) return;
    captureBeforeCommand();
    clearEditorFormatting(editor);
    editor.focus();
    syncEditorBody();
  };

  const toggleBlock = (tagName: ToggleableBlockTag) => {
    const editor = editorRef.current;
    if (!editor) return;
    captureBeforeCommand();
    if (!toggleEditorBlockTag(editor, tagName)) {
      editor.focus();
      document.execCommand("formatBlock", false, tagName);
    } else {
      editor.focus();
    }
    syncEditorBody();
  };

  const insertHtml = (html: string) => {
    captureBeforeCommand();
    editorRef.current?.focus();
    document.execCommand("insertHTML", false, html);
    syncEditorBody();
  };

  const markdownToHtml = (markdown: string) => {
    const escape = (value: string) =>
      value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const inline = (value: string) =>
      escape(value)
        .replace(/!\[([^\]]*)\]\(([^\s)]+)\)/g, '<img src="$2" alt="$1" />')
        .replace(/\[([^\]]+)\]\(([^\s)]+)\)/g, '<a href="$2">$1</a>')
        .replace(
          /\*\*\*(\S(?:[\s\S]*?\S)?)\*\*\*/g,
          "<strong><em>$1</em></strong>",
        )
        .replace(/\*\*(\S(?:[\s\S]*?\S)?)\*\*/g, "<strong>$1</strong>")
        .replace(/\*(\S(?:[^\n*]*?\S)?)\*/g, "<em>$1</em>")
        .replace(/\+\+(\S(?:[\s\S]*?\S)?)\+\+/g, "<u>$1</u>")
        .replace(/~~(\S(?:[\s\S]*?\S)?)~~/g, "<s>$1</s>");
    return markdown
      .split(/\n\s*\n/)
      .map((block) => {
        const b = block.trim();
        if (!b) return "";
        if (b.startsWith("### ")) return `<h3>${inline(b.slice(4))}</h3>`;
        if (b.startsWith("## ")) return `<h2>${inline(b.slice(3))}</h2>`;
        if (b.startsWith("# ")) return `<h2>${inline(b.slice(2))}</h2>`;
        if (b.split("\n").every((line) => line.startsWith("> ")))
          return `<blockquote><p>${inline(
            b
              .split("\n")
              .map((line) => line.slice(2))
              .join(" "),
          )}</p></blockquote>`;
        if (
          b
            .split("\n")
            .every((line) => line.startsWith("- ") || line.startsWith("* "))
        )
          return `<ul>${b
            .split("\n")
            .map((line) => `<li>${inline(line.slice(2))}</li>`)
            .join("")}</ul>`;
        if (b.split("\n").every((line) => /^\d+\.\s+/.test(line)))
          return `<ol>${b
            .split("\n")
            .map((line) => `<li>${inline(line.replace(/^\d+\.\s+/, ""))}</li>`)
            .join("")}</ol>`;
        const table = parseMarkdownTable(b.split("\n"));
        if (table) {
          const head = `<thead><tr>${table.headers
            .map((cell) => `<th>${inline(cell)}</th>`)
            .join("")}</tr></thead>`;
          const rows =
            table.rows.length > 0
              ? `<tbody>${table.rows
                  .map(
                    (row) =>
                      `<tr>${table.headers
                        .map((_, ci) => `<td>${inline(row[ci] ?? "")}</td>`)
                        .join("")}</tr>`,
                  )
                  .join("")}</tbody>`
              : "";
          return `<table>${head}${rows}</table>`;
        }
        return `<p>${inline(b).replace(/\n/g, "<br>")}</p>`;
      })
      .join("");
  };

  if (loading)
    return (
      <AdminLayout>
        <LoadingState />;
      </AdminLayout>
    );

  return (
    <AdminLayout>
      <div className="mb-8 flex flex-wrap items-center gap-4">
        <Button variant="ghost" size="sm" asChild>
          <Button variant="ghost" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            All writings
          </Button>
        </Button>
        <Badge
          variant={
            form.status === "published"
              ? "default"
              : form.status === "archived"
                ? "outline"
                : "secondary"
          }
        >
          {form.status}
        </Badge>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={openPreviewPage}
        >
          <ExternalLink className="mr-2 h-4 w-4" />
          Preview page
        </Button>
      </div>
      <form onSubmit={submit}>
        {error && (
          <div className="mb-6 border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </div>
        )}
        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_360px]">
          <section className="space-y-6">
            <div className="border border-border bg-card/30 p-6 md:p-8">
              <div className="space-y-2">
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  value={form.title}
                  onChange={(e) => {
                    set("title", e.target.value);
                    if (!editing && !form.slug)
                      set("slug", slugify(e.target.value));
                  }}
                  placeholder="A title for your writing"
                  className="h-12 text-lg"
                />
              </div>
              <div className="mt-6 space-y-2">
                <Label htmlFor="slug">Slug</Label>
                <Input
                  id="slug"
                  value={form.slug}
                  onChange={(e) => set("slug", slugify(e.target.value))}
                  placeholder="my-writing"
                />
                <p className="text-xs text-muted-foreground">
                  Public URL: /read/{form.slug || "your-slug"}
                </p>
              </div>
              {(form.type === "article" || form.type === "note") && (
                <div className="mt-6 space-y-2">
                  <Label htmlFor="excerpt">Excerpt</Label>
                  <Textarea
                    id="excerpt"
                    value={form.excerpt}
                    onChange={(e) => set("excerpt", e.target.value)}
                    rows={3}
                    placeholder="A short introduction shown in listings."
                  />
                </div>
              )}
            </div>

            <div className="border border-border bg-card/30 p-6 md:p-8">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Label>Content</Label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Markdown is supported. Use the toolbar for common
                    formatting.
                  </p>
                </div>
              </div>
                  <div
                    role="toolbar"
                    aria-label="Formatting toolbar"
                    className="sticky top-[var(--admin-header-height,5rem)] z-30 mb-3 flex flex-wrap gap-1 rounded-md border border-border bg-background/95 p-2 shadow-sm backdrop-blur-sm"
                  >
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => exec("bold")}
                    >
                      <strong>B</strong>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => exec("italic")}
                    >
                      <em>I</em>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => exec("underline")}
                    >
                      <u>U</u>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => exec("strikeThrough")}
                    >
                      <s>S</s>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      title="Normal paragraph"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={formatNormalParagraph}
                    >
                      Paragraph
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => toggleBlock("h2")}
                    >
                      H2
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => toggleBlock("h3")}
                    >
                      H3
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => toggleBlock("blockquote")}
                    >
                      Quote
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => exec("insertUnorderedList")}
                    >
                      • List
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        const url = window.prompt("Link URL");
                        if (url) exec("createLink", url);
                      }}
                    >
                      Link
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleUndo}
                    >
                      Undo
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleRedo}
                    >
                      Redo
                    </Button>
                  </div>
                  <div
                    id="body"
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={syncEditorBody}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
                        const key = e.key.toLowerCase();
                        if (key === "z" && !e.shiftKey) {
                          e.preventDefault();
                          handleUndo();
                        } else if (key === "y" || (key === "z" && e.shiftKey)) {
                          e.preventDefault();
                          handleRedo();
                        }
                      }
                    }}
                    data-placeholder="Begin writing…"
                    className="min-h-[600px] rounded-b-md border border-border bg-background p-5 font-body text-base leading-8 outline-none focus:ring-2 focus:ring-ring [&_blockquote]:border-l-2 [&_blockquote]:border-primary [&_blockquote]:pl-5 [&_del]:line-through [&_h2]:mb-4 [&_h2]:mt-8 [&_h2]:font-heading [&_h2]:text-3xl [&_h2]:text-primary [&_h3]:mb-3 [&_h3]:mt-6 [&_h3]:font-heading [&_h3]:text-2xl [&_h3]:text-primary [&_img]:my-6 [&_img]:max-h-[500px] [&_img]:w-full [&_img]:object-contain [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-5 [&_s]:line-through [&_table]:my-6 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-border [&_th]:bg-muted/40 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_u]:underline [&_ul]:list-disc [&_ul]:pl-6"
                  />
            </div>
          </section>

          <aside className="space-y-6">
            <div className="border border-border bg-card/30 p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-2xl text-primary">
                  Publishing
                </h2>
                <Badge
                  variant={
                    form.status === "published"
                      ? "default"
                      : form.status === "archived"
                        ? "outline"
                        : "secondary"
                  }
                >
                  {form.status}
                </Badge>
              </div>
              <div className="mt-6 space-y-2">
                <Label>Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(value) => set("type", value as BlogType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="article">Article</SelectItem>
                    <SelectItem value="note">Insight</SelectItem>
                    <SelectItem value="series">Series</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="mt-5 space-y-2">
                <Label htmlFor="author">Author</Label>
                <Input
                  id="author"
                  value={form.authorName ?? ""}
                  onChange={(e) => set("authorName", e.target.value)}
                />
              </div>
              {form.type === "series" && (
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="seriesTitle">Series title</Label>
                    <Input
                      id="seriesTitle"
                      value={form.seriesTitle ?? ""}
                      onChange={(e) => set("seriesTitle", e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="seriesPart">Part</Label>
                    <Input
                      id="seriesPart"
                      type="number"
                      min="1"
                      value={form.seriesPart ?? ""}
                      onChange={(e) =>
                        set(
                          "seriesPart",
                          e.target.value ? Number(e.target.value) : undefined,
                        )
                      }
                    />
                  </div>
                  <div className="col-span-2 space-y-2">
                    <Label htmlFor="seriesTotalParts">Total parts</Label>
                    <Input
                      id="seriesTotalParts"
                      type="number"
                      min="1"
                      value={form.seriesTotalParts ?? ""}
                      onChange={(e) =>
                        set(
                          "seriesTotalParts",
                          e.target.value ? Number(e.target.value) : undefined,
                        )
                      }
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="border border-border bg-card/30 p-6">
              <h2 className="font-heading text-2xl text-primary">
                Cover image
              </h2>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                Images are stored in Supabase Storage.
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void upload(file);
                  e.target.value = "";
                }}
              />
              {(form.coverImageUrl || generatingImage || uploading) && (
                <div className="relative mt-5 min-h-40 w-full overflow-hidden border border-border/60 bg-muted/30">
                  {form.coverImageUrl && (
                    <img
                      src={form.coverImageUrl}
                      alt="Cover preview"
                      onLoad={() => setPreviewLoading(false)}
                      onError={() => {
                        setPreviewLoading(false);
                        setError("Could not load cover image preview.");
                      }}
                      className={`max-h-64 w-full object-cover transition-opacity duration-200 ${previewLoading ? "opacity-40" : "opacity-100"}`}
                    />
                  )}
                  {coverBusy && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/65 text-xs text-primary backdrop-blur-[1px]"
                    >
                      <RefreshCw className="h-5 w-5 animate-spin" />
                      <span>
                        {uploading
                          ? "Uploading…"
                          : previewLoading
                            ? "Loading preview…"
                            : "Finding image…"}
                      </span>
                    </div>
                  )}
                </div>
              )}
              <Button
                type="button"
                variant="outline"
                className="mt-5 w-full"
                disabled={coverBusy}
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus className="mr-2 h-4 w-4" />
                {uploading ? "Uploading…" : "Upload image"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="mt-2 w-full"
                disabled={coverBusy}
                onClick={() => void generateRandomCover()}
              >
                <RefreshCw
                  className={`mr-2 h-4 w-4 ${generatingImage || previewLoading ? "animate-spin" : ""}`}
                />
                {generatingImage || previewLoading
                  ? "Generating…"
                  : "Generate random image"}
              </Button>
              {form.coverImageUrl && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    className="mt-2 w-full"
                    disabled={coverBusy}
                    onClick={() =>
                      insertHtml(
                        `<img src="${form.coverImageUrl}" alt="Cover image" />`,
                      )
                    }
                  >
                    Insert image into content
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="mt-1 w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={coverBusy}
                    onClick={() => {
                      setPreviewLoading(false);
                      set("coverImageUrl", undefined);
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Remove image
                  </Button>
                </>
              )}
            </div>

            <div className="sticky top-24 border border-primary/20 bg-primary p-6 text-primary-foreground">
              <p className="text-[10px] uppercase tracking-[0.2em] text-primary-foreground/65">
                Ready?
              </p>
              <Button
                type="button"
                variant="secondary"
                className="mt-5 w-full"
                disabled={saving}
                onClick={() => void save("published")}
              >
                <Send className="mr-2 h-4 w-4" />
                {saving ? "Saving…" : "Publish"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="mt-2 w-full text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
                disabled={saving}
                onClick={() => void save("draft")}
              >
                <Save className="mr-2 h-4 w-4" />
                Save draft
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="mt-2 w-full text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
                disabled={saving}
                onClick={() => void save("archived")}
              >
                <Archive className="mr-2 h-4 w-4" />
                Move to archive
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="mt-2 w-full border border-primary-foreground/25 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
                onClick={openPreviewPage}
              >
                <ExternalLink className="mr-2 h-4 w-4" />
                Open preview
              </Button>
            </div>
          </aside>
        </div>
      </form>
    </AdminLayout>
  );
};

export default AdminEditor;
