import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Archive,
  Edit3,
  ExternalLink,
  FileText,
  Search,
  Send,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import BulkUploadDialog from "@/components/BulkUploadDialog";
import LoadingState from "@/components/LoadingState";
import AdminLayout from "@/components/AdminLayout";
import PagePagination from "@/components/PagePagination";
import {
  bulkDeleteBlogs,
  bulkUpdateBlogStatus,
  deleteBlog,
  listAdminBlogCounts,
  listAdminBlogSlugs,
  listAdminBlogsPage,
  type Blog,
  type BlogStatus,
  type BlogType,
} from "@/lib/blog";
import { formatTitleCase } from "@/lib/text-formatter";

const ADMIN_PAGE_SIZE = 20;

type AdminTab = "articles" | "insights" | "series";

const TAB_CONFIG: Record<
  AdminTab,
  { label: string; type: BlogType; emptyLabel: string }
> = {
  articles: {
    label: "Articles",
    type: "article",
    emptyLabel: "No articles found.",
  },
  insights: {
    label: "Insights",
    type: "note",
    emptyLabel: "No insights found.",
  },
  series: { label: "Series", type: "series", emptyLabel: "No series found." },
};

const TYPE_TO_TAB: Record<BlogType, AdminTab> = {
  article: "articles",
  note: "insights",
  series: "series",
};

const parseTab = (value: string | null): AdminTab => {
  if (value === "insights" || value === "series") return value;
  return "articles";
};

const AdminBlogs = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));
  const activeType = TAB_CONFIG[activeTab].type;
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [counts, setCounts] = useState<Record<BlogType, number> | null>(null);
  const [existingSlugs, setExistingSlugs] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkUpdating, setBulkUpdating] = useState<
    BlogStatus | "delete" | null
  >(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const trimmed = search.trim();
    if (!trimmed) {
      setDebouncedSearch("");
      return;
    }
    const timer = window.setTimeout(() => setDebouncedSearch(trimmed), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadCounts = useCallback(async () => {
    try {
      setCounts(await listAdminBlogCounts());
    } catch {
      // Non-critical: the active list still shows its own exact totalCount.
    }
  }, []);

  const loadPage = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    try {
      const result = await listAdminBlogsPage({
        type: activeType,
        page,
        pageSize: ADMIN_PAGE_SIZE,
        search: debouncedSearch,
      });
      if (requestId !== requestIdRef.current) return;
      setBlogs(result.items);
      setTotalCount(result.totalCount);
      setSelectedIds(new Set());
      setError(null);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(err instanceof Error ? err.message : "Could not load writings.");
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [activeType, debouncedSearch, page]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const pageCount = Math.max(1, Math.ceil(totalCount / ADMIN_PAGE_SIZE));

  const setTabAndPage = useCallback(
    (nextTab: AdminTab, nextPage: number) => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        if (nextTab === "articles") next.delete("tab");
        else next.set("tab", nextTab);
        if (nextPage <= 1) next.delete("page");
        else next.set("page", String(nextPage));
        return next;
      });
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (!loading && page > pageCount) {
      setTabAndPage(activeTab, pageCount);
    }
  }, [activeTab, loading, page, pageCount, setTabAndPage]);

  const changeTab = (nextTab: AdminTab) => {
    if (nextTab === activeTab) return;
    setTabAndPage(nextTab, 1);
  };

  const changePage = (nextPage: number) => {
    setTabAndPage(activeTab, nextPage);
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (page !== 1) {
      setTabAndPage(activeTab, 1);
    }
  };

  const openBulkUpload = async () => {
    setBulkOpen(true);
    try {
      setExistingSlugs(await listAdminBlogSlugs());
    } catch {
      setExistingSlugs(blogs.map((blog) => blog.slug));
    }
  };

  const remove = async (blog: Blog) => {
    if (
      !blog.id ||
      !window.confirm(`Delete “${blog.title}”? This cannot be undone.`)
    )
      return;
    setDeleting(blog.id);
    try {
      await deleteBlog(blog.id);
      await Promise.all([loadPage(), loadCounts()]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete the writing.",
      );
    } finally {
      setDeleting(null);
    }
  };

  const handleUploaded = (created: Blog[]) => {
    setExistingSlugs((prev) =>
      Array.from(new Set([...prev, ...created.map((item) => item.slug)])),
    );
    void loadCounts();
    const uploadedTab = created[0] ? TYPE_TO_TAB[created[0].type] : activeTab;
    if (uploadedTab !== activeTab) {
      setTabAndPage(uploadedTab, 1);
    } else if (page !== 1) {
      setTabAndPage(activeTab, 1);
    } else {
      void loadPage();
    }
  };

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * ADMIN_PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalCount, page * ADMIN_PAGE_SIZE);

  const selectedBlogs = blogs.filter((blog) => selectedIds.has(blog.id));
  const allSelected = blogs.length > 0 && selectedBlogs.length === blogs.length;
  const someSelected =
    selectedBlogs.length > 0 && selectedBlogs.length < blogs.length;
  const hasSelectedPublishable = selectedBlogs.some(
    (blog) => blog.status !== "published",
  );
  const hasSelectedDraftable = selectedBlogs.some(
    (blog) => blog.status !== "draft",
  );
  const hasSelectedArchivable = selectedBlogs.some(
    (blog) => blog.status !== "archived",
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(blogs.map((blog) => blog.id)));
    }
  };

  const applyBulkStatus = async (status: BlogStatus) => {
    if (selectedBlogs.length === 0 || bulkUpdating) return;
    setBulkUpdating(status);
    try {
      await bulkUpdateBlogStatus(selectedBlogs, status);
      setSelectedIds(new Set());
      await loadPage();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Could not update writings to ${status}.`,
      );
    } finally {
      setBulkUpdating(null);
    }
  };

  const applyBulkDelete = async () => {
    if (selectedBlogs.length === 0 || bulkUpdating) return;
    const label = selectedBlogs.length === 1 ? "writing" : "writings";
    if (
      !window.confirm(
        `Delete ${selectedBlogs.length} selected ${label}? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBulkUpdating("delete");
    try {
      await bulkDeleteBlogs(selectedBlogs.map((blog) => blog.id));
      setSelectedIds(new Set());
      await Promise.all([loadPage(), loadCounts()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not delete selected writings.",
      );
    } finally {
      setBulkUpdating(null);
    }
  };

  return (
    <AdminLayout>
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div>
          <h1 className="mt-2 font-heading text-5xl text-primary">Writings</h1>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-72 md:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder={`Search ${TAB_CONFIG[activeTab].label.toLowerCase()}…`}
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => void openBulkUpload()}
          >
            <Upload className="mr-2 h-4 w-4" />
            Bulk upload .txt / .docx
          </Button>
        </div>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => changeTab(value as AdminTab)}
        className="mt-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <TabsList className="h-auto flex-wrap justify-start">
            {(Object.keys(TAB_CONFIG) as AdminTab[]).map((tabKey) => {
              const config = TAB_CONFIG[tabKey];
              const tabCount = counts?.[config.type];
              return (
                <TabsTrigger
                  key={tabKey}
                  value={tabKey}
                  className="gap-2 px-4 py-2"
                >
                  <span>{config.label}</span>
                  {tabCount !== undefined && (
                    <span className="text-xs text-muted-foreground">
                      ({tabCount})
                    </span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
          {!loading && totalCount > 0 && (
            <p className="text-xs text-muted-foreground">
              Showing {rangeStart}–{rangeEnd} of {totalCount}
            </p>
          )}
        </div>
      </Tabs>

      <BulkUploadDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        existingSlugs={existingSlugs}
        onUploaded={handleUploaded}
      />

      {error && (
        <div className="mt-6 border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : (
        <>
          {selectedBlogs.length > 0 && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-primary/25 bg-primary/5 px-4 py-3">
              <p className="text-sm font-medium text-primary">
                {selectedBlogs.length}{" "}
                {selectedBlogs.length === 1 ? "writing" : "writings"} selected
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={Boolean(bulkUpdating) || !hasSelectedPublishable}
                  onClick={() => void applyBulkStatus("published")}
                >
                  <Send className="mr-2 h-3.5 w-3.5" />
                  {bulkUpdating === "published"
                    ? "Publishing…"
                    : "Publish selected"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(bulkUpdating) || !hasSelectedDraftable}
                  onClick={() => void applyBulkStatus("draft")}
                >
                  {bulkUpdating === "draft"
                    ? "Moving to draft…"
                    : "Move to draft"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(bulkUpdating) || !hasSelectedArchivable}
                  onClick={() => void applyBulkStatus("archived")}
                >
                  <Archive className="mr-2 h-3.5 w-3.5" />
                  {bulkUpdating === "archived"
                    ? "Archiving…"
                    : "Archive selected"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={Boolean(bulkUpdating)}
                  onClick={() => void applyBulkDelete()}
                >
                  <Trash2 className="mr-2 h-3.5 w-3.5" />
                  {bulkUpdating === "delete" ? "Deleting…" : "Delete selected"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={Boolean(bulkUpdating)}
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear
                </Button>
              </div>
            </div>
          )}

          <div className="mt-6 overflow-hidden border border-border">
            <div className="flex items-center gap-3 border-b border-border bg-muted/30 px-5 py-3 text-[10px] uppercase tracking-[0.18em] text-muted-foreground md:grid md:grid-cols-[28px_1fr_180px_120px_130px] md:gap-4">
              <Checkbox
                checked={
                  allSelected ? true : someSelected ? "indeterminate" : false
                }
                onCheckedChange={toggleSelectAll}
                disabled={blogs.length === 0 || Boolean(bulkUpdating)}
                aria-label="Select all on this page"
              />
              <span className="md:hidden">Select all on page</span>
              <span className="hidden md:inline">Writing</span>
              <span className="hidden md:inline">
                {activeTab === "series" ? "Series" : "Date"}
              </span>
              <span className="hidden md:inline">Status</span>
              <span className="hidden text-right md:inline">Actions</span>
            </div>
            {blogs.length === 0 && (
              <div className="p-10 text-center text-sm text-muted-foreground">
                {TAB_CONFIG[activeTab].emptyLabel}
              </div>
            )}
            {blogs.map((blog) => {
              const isSelected = selectedIds.has(blog.id);
              return (
                <div
                  key={blog.id}
                  className={`grid gap-4 border-b border-border p-5 last:border-b-0 md:grid-cols-[28px_1fr_180px_120px_130px] md:items-center ${
                    isSelected ? "bg-primary/[0.03]" : ""
                  }`}
                >
                  <div className="flex items-center gap-3 md:contents">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSelect(blog.id)}
                      disabled={Boolean(bulkUpdating)}
                      aria-label={`Select ${blog.title}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-primary/60" />
                        <h2 className="truncate font-heading text-xl text-primary">
                          {formatTitleCase(blog.title)}
                        </h2>
                      </div>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        /read/{blog.slug}
                      </p>
                    </div>
                  </div>
                  <span className="truncate text-xs text-muted-foreground">
                    {activeTab === "series"
                      ? [
                          blog.seriesTitle
                            ? formatTitleCase(blog.seriesTitle)
                            : null,
                          blog.seriesPart ? `Part ${blog.seriesPart}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "—"
                      : blog.date}
                  </span>
                  <span>
                    <Badge
                      variant={
                        blog.status === "published"
                          ? "default"
                          : blog.status === "archived"
                            ? "outline"
                            : "secondary"
                      }
                    >
                      {blog.status}
                    </Badge>
                  </span>
                  <div className="flex justify-start gap-1 md:justify-end">
                    <Button variant="ghost" size="icon" asChild title="Edit">
                      <Link to={`/admin/blogs/${blog.id}/edit`}>
                        <Edit3 className="h-4 w-4" />
                      </Link>
                    </Button>
                    {(blog.status === "published" ||
                      blog.status === "archived") && (
                      <Button variant="ghost" size="icon" asChild title="View">
                        <Link to={`/read/${blog.slug}`} target="_blank">
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Delete"
                      disabled={deleting === blog.id || Boolean(bulkUpdating)}
                      onClick={() => void remove(blog)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <PagePagination
            page={page}
            pageCount={pageCount}
            onPageChange={changePage}
            className="py-8"
          />
        </>
      )}
    </AdminLayout>
  );
};

export default AdminBlogs;
