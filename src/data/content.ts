import { supabase } from "@/lib/supabase";

export interface Article {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  publishedAt: string;
  body: string;
  type: "article" | "note" | "series";
  seriesTitle?: string;
  seriesPart?: number;
  seriesTotalParts?: number;
  coverImageUrl?: string;
  authorName?: string;
}

export interface BlogRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  type: "article" | "note" | "series";
  series_title: string | null;
  series_part: number | null;
  series_total_parts: number | null;
  cover_image_url: string | null;
  author_name: string | null;
  status: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export function formatDisplayDate(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return "";
  return dateFormatter.format(new Date(timestamp));
}

export function mapBlogRowToArticle(row: BlogRow): Article {
  const publishedAt = row.published_at ?? row.created_at;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt ?? "",
    date: formatDisplayDate(publishedAt),
    publishedAt,
    body: row.body,
    type: row.type,
    seriesTitle: row.series_title ?? undefined,
    seriesPart: row.series_part ?? undefined,
    seriesTotalParts: row.series_total_parts ?? undefined,
    coverImageUrl: row.cover_image_url ?? undefined,
    authorName: row.author_name ?? undefined,
  };
}

export async function fetchPublishedArticles(): Promise<Article[]> {
  if (!supabase) {
    throw new Error("Supabase configuration is missing.");
  }

  const { data, error } = await supabase
    .from("blogs")
    .select(
      "id, slug, title, excerpt, body, type, series_title, series_part, series_total_parts, cover_image_url, author_name, status, published_at, created_at, updated_at",
    )
    .eq("status", "published")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data as BlogRow[] | null) ?? []).map(mapBlogRowToArticle);
}

export function getArticlesByType(items: Article[], type: Article["type"]): Article[] {
  return items.filter((a) => a.type === type);
}

export function getArticleBySlug(items: Article[], slug: string): Article | undefined {
  return items.find((a) => a.slug === slug);
}

export function getSeriesGroups(items: Article[]): { title: string; articles: Article[] }[] {
  const seriesMap = new Map<string, Article[]>();
  items
    .filter((a) => a.type === "series" && a.seriesTitle)
    .sort((a, b) => (a.seriesPart ?? 0) - (b.seriesPart ?? 0))
    .forEach((a) => {
      const title = a.seriesTitle;
      if (!title) return;
      const existing = seriesMap.get(title) ?? [];
      existing.push(a);
      seriesMap.set(title, existing);
    });
  return Array.from(seriesMap.entries()).map(([title, arts]) => ({ title, articles: arts }));
}
