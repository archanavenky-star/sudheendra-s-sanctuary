import type { Article, PagedResult } from "@/data/content";
import { articles as fallbackArticles } from "@/data/content";
import {
  deleteBlogImages,
  extractBucketUrlsFromText,
  isSupabaseConfigured,
  supabaseFetch,
  supabaseFetchWithCount,
} from "@/lib/supabase";
import { autoFormat } from "@/lib/text-formatter";

export type BlogStatus = "draft" | "published" | "archived";
export type BlogType = Article["type"];

export interface Blog extends Article {
  id: string;
  status: BlogStatus;
  cover_image_url?: string | null;
  author_name?: string;
  published_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BlogInput {
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  type: BlogType;
  seriesTitle?: string;
  seriesPart?: number;
  seriesTotalParts?: number;
  coverImageUrl?: string;
  authorName?: string;
  status: BlogStatus;
  published_at?: string | null;
}

const fromRow = (row: any): Blog => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  excerpt: row.excerpt ?? "",
  body: row.body ?? "",
  type: row.type,
  date: row.published_at
    ? formatDate(row.published_at)
    : row.status === "archived"
      ? "Archived"
      : "Draft",
  seriesTitle: row.series_title ?? undefined,
  seriesPart: row.series_part ?? undefined,
  seriesTotalParts: row.series_total_parts ?? undefined,
  status: row.status,
  cover_image_url: row.cover_image_url ?? null,
  author_name: row.author_name ?? "Sudheendra Chaitanya",
  published_at: row.published_at ?? null,
  created_at: row.created_at,
  updated_at: row.updated_at,
});

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);

export const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
};

const fallback = (): Blog[] =>
  fallbackArticles.map((article) => ({
    ...article,
    status: "published" as const,
  }));

export async function listPublishedBlogs(): Promise<Blog[]> {
  if (!isSupabaseConfigured) return fallback();
  const rows = await supabaseFetch<any[]>(
    "/rest/v1/blogs?select=*&status=eq.published&order=published_at.desc",
  );
  return rows.map(fromRow);
}

export async function listAdminBlogs(): Promise<Blog[]> {
  const rows = await supabaseFetch<any[]>(
    "/rest/v1/blogs?select=*&order=updated_at.desc",
  );
  return rows.map(fromRow);
}

const ADMIN_LIST_COLUMNS =
  "id,slug,title,excerpt,type,series_title,series_part,series_total_parts,cover_image_url,author_name,status,published_at,created_at,updated_at";

const sanitizePostgrestSearch = (query: string) =>
  query
    .trim()
    .replace(/[,()*%]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export async function listAdminBlogsPage(options: {
  type: BlogType;
  page: number;
  pageSize?: number;
  search?: string;
}): Promise<PagedResult<Blog>> {
  const pageSize = options.pageSize ?? 20;
  const page = Math.max(1, options.page);
  const offset = (page - 1) * pageSize;

  const params = new URLSearchParams({
    select: ADMIN_LIST_COLUMNS,
    type: `eq.${options.type}`,
    order: "updated_at.desc",
    limit: String(pageSize),
    offset: String(offset),
  });

  const cleanSearch = options.search ? sanitizePostgrestSearch(options.search) : "";
  if (cleanSearch) {
    params.set(
      "or",
      `(title.ilike.*${cleanSearch}*,slug.ilike.*${cleanSearch}*,series_title.ilike.*${cleanSearch}*,status.ilike.*${cleanSearch}*)`,
    );
  }

  const { data, count } = await supabaseFetchWithCount<any[]>(
    `/rest/v1/blogs?${params.toString()}`,
  );

  return {
    items: (data ?? []).map(fromRow),
    totalCount: count,
  };
}

export async function listAdminBlogCounts(): Promise<Record<BlogType, number>> {
  const types: BlogType[] = ["article", "note", "series"];
  const results = await Promise.all(
    types.map((type) =>
      supabaseFetchWithCount<Array<{ id: string }>>(
        `/rest/v1/blogs?select=id&type=eq.${type}&limit=1`,
      ),
    ),
  );

  return {
    article: results[0].count,
    note: results[1].count,
    series: results[2].count,
  };
}

export async function listAdminBlogSlugs(): Promise<string[]> {
  const rows = await supabaseFetch<Array<{ slug: string }>>(
    "/rest/v1/blogs?select=slug",
  );
  return (rows ?? []).map((row) => row.slug).filter(Boolean);
}

export async function getReadableBlogBySlug(
  slug: string,
): Promise<Blog | undefined> {
  if (!isSupabaseConfigured)
    return fallback().find((article) => article.slug === slug);
  const rows = await supabaseFetch<any[]>(
    `/rest/v1/blogs?select=*&slug=eq.${encodeURIComponent(slug)}&status=in.(published,archived)&limit=1`,
  );
  return rows[0] ? fromRow(rows[0]) : undefined;
}

export async function getPublishedBlogBySlug(
  slug: string,
): Promise<Blog | undefined> {
  if (!isSupabaseConfigured)
    return fallback().find((article) => article.slug === slug);
  const rows = await supabaseFetch<any[]>(
    `/rest/v1/blogs?select=*&slug=eq.${encodeURIComponent(slug)}&status=eq.published&limit=1`,
  );
  return rows[0] ? fromRow(rows[0]) : undefined;
}

export async function getAdminBlog(id: string): Promise<Blog | undefined> {
  const rows = await supabaseFetch<any[]>(
    `/rest/v1/blogs?select=*&id=eq.${encodeURIComponent(id)}&limit=1`,
  );
  return rows[0] ? fromRow(rows[0]) : undefined;
}

const toRow = (input: BlogInput) => ({
  slug: input.slug,
  title: input.title,
  excerpt: input.excerpt,
  body: input.body,
  type: input.type,
  series_title: input.seriesTitle || null,
  series_part: input.seriesPart || null,
  series_total_parts: input.seriesTotalParts || null,
  cover_image_url: input.coverImageUrl || null,
  author_name: input.authorName || "Sudheendra Chaitanya",
  status: input.status,
  published_at:
    input.status === "published"
      ? input.published_at || new Date().toISOString()
      : input.status === "archived"
        ? input.published_at || null
        : null,
});


export interface CreateBlogOptions {
  autoFormat?: boolean;
}

export async function createBlog(
  input: BlogInput,
  options: CreateBlogOptions = {},
): Promise<Blog> {
  const row = toRow(input);
  const body = options.autoFormat ? autoFormat(row.body) : row.body;
  const formattedRow = body === row.body ? row : { ...row, body };

  const rows = await supabaseFetch<any[]>("/rest/v1/blogs", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(formattedRow),
  });

  return fromRow(rows[0]);
}

export async function updateBlog(id: string, input: BlogInput): Promise<Blog> {
  const rows = await supabaseFetch<any[]>(
    `/rest/v1/blogs?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(toRow(input)),
    },
  );
  return fromRow(rows[0]);
}

const collectBlogImageTargets = (
  rows: Array<{ cover_image_url?: string | null; body?: string | null }>,
): string[] =>
  rows.flatMap((row) => [
    ...(row.cover_image_url ? [row.cover_image_url] : []),
    ...extractBucketUrlsFromText("blog-images", [row.body]),
  ]);

export async function deleteBlog(id: string): Promise<void> {
  let imageTargets: string[] = [];
  try {
    const existing = await supabaseFetch<
      Array<{ cover_image_url?: string | null; body?: string | null }>
    >(
      `/rest/v1/blogs?id=eq.${encodeURIComponent(id)}&select=cover_image_url,body`,
    );
    if (Array.isArray(existing)) {
      imageTargets = collectBlogImageTargets(existing);
    }
  } catch {
    // Still delete the blog row even if storage metadata lookup fails.
  }

  await supabaseFetch(`/rest/v1/blogs?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  await deleteBlogImages(imageTargets);
}

export async function bulkUpdateBlogStatus(
  items: Array<Pick<Blog, "id" | "published_at">>,
  status: BlogStatus,
): Promise<void> {
  if (items.length === 0) return;

  const patchIds = async (
    ids: string[],
    payload: { status: BlogStatus; published_at?: string | null },
  ) => {
    if (ids.length === 0) return;
    const filter = ids.map((id) => encodeURIComponent(id)).join(",");
    await supabaseFetch(`/rest/v1/blogs?id=in.(${filter})`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  };

  if (status === "draft") {
    await patchIds(
      items.map((item) => item.id),
      { status: "draft", published_at: null },
    );
    return;
  }

  if (status === "archived") {
    await patchIds(
      items.map((item) => item.id),
      { status: "archived" },
    );
    return;
  }

  const withPublishedAt = items
    .filter((item) => Boolean(item.published_at))
    .map((item) => item.id);
  const withoutPublishedAt = items
    .filter((item) => !item.published_at)
    .map((item) => item.id);

  await Promise.all([
    patchIds(withPublishedAt, { status: "published" }),
    patchIds(withoutPublishedAt, {
      status: "published",
      published_at: new Date().toISOString(),
    }),
  ]);
}

export async function bulkDeleteBlogs(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const filter = ids.map((id) => encodeURIComponent(id)).join(",");

  let imageTargets: string[] = [];
  try {
    const existing = await supabaseFetch<
      Array<{ cover_image_url?: string | null; body?: string | null }>
    >(`/rest/v1/blogs?id=in.(${filter})&select=cover_image_url,body`);
    if (Array.isArray(existing)) {
      imageTargets = collectBlogImageTargets(existing);
    }
  } catch {
    // Still delete selected rows even if metadata lookup fails.
  }

  await supabaseFetch(`/rest/v1/blogs?id=in.(${filter})`, {
    method: "DELETE",
  });
  await deleteBlogImages(imageTargets);
}

export function getSeriesGroups(
  items: Blog[],
): { title: string; articles: Blog[] }[] {
  const seriesMap = new Map<string, Blog[]>();
  items
    .filter((a) => a.type === "series" && a.seriesTitle)
    .sort((a, b) => (a.seriesPart ?? 0) - (b.seriesPart ?? 0))
    .forEach((a) => {
      const existing = seriesMap.get(a.seriesTitle!) ?? [];
      existing.push(a);
      seriesMap.set(a.seriesTitle!, existing);
    });
  return Array.from(seriesMap.entries()).map(([title, arts]) => ({
    title,
    articles: arts,
  }));
}
