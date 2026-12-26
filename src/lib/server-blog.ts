import { createClient } from "@supabase/supabase-js";
import {
  mapBlogRowToArticle,
  type Article,
  type BlogRow,
} from "@/data/content";
import { supabase as sharedSupabase } from "@/lib/supabase";

export type RuntimeEnv = Record<string, string | undefined>;

const resolveSupabaseClient = (env?: RuntimeEnv) => {
  if (sharedSupabase) return sharedSupabase;
  const url = env?.VITE_SUPABASE_URL || env?.SUPABASE_URL;
  const key = env?.VITE_SUPABASE_ANON_KEY || env?.SUPABASE_ANON_KEY;
  if (url && key) {
    return createClient(url, key);
  }
  return null;
};

const WRITING_COLUMNS =
  "id, slug, title, excerpt, body, type, series_title, series_part, series_total_parts, cover_image_url, author_name, status, published_at, created_at, updated_at";

export const SSR_CDN_CACHE_HEADERS = {
  "Cache-Control":
    "public, max-age=60, s-maxage=300, stale-while-revalidate=86400",
  "Netlify-CDN-Cache-Control":
    "public, s-maxage=300, stale-while-revalidate=86400",
} as const;

export interface SsrWritingPayload {
  article: Article;
  siblings: Article[];
}

/**
 * Fetches a published or archived writing by slug along with its navigation siblings
 * for SSR loaders on Netlify Functions.
 */
export async function fetchWritingForSsr(
  slug: string,
  env?: RuntimeEnv,
): Promise<SsrWritingPayload | null> {
  const client = resolveSupabaseClient(env);
  if (!client || !slug) return null;

  const { data, error } = await client
    .from("blogs")
    .select(WRITING_COLUMNS)
    .in("status", ["published", "archived"])
    .eq("slug", slug)
    .maybeSingle();

  if (error || !data) return null;

  const article = mapBlogRowToArticle(data as BlogRow);
  const status = article.status === "archived" ? "archived" : "published";

  let siblingsQuery = client
    .from("blogs")
    .select(WRITING_COLUMNS)
    .eq("status", status)
    .eq("type", article.type);

  if (article.type === "series" && article.seriesTitle) {
    siblingsQuery = siblingsQuery.eq("series_title", article.seriesTitle);
  }

  const { data: siblingRows } = await siblingsQuery
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  const siblings = ((siblingRows as BlogRow[] | null) ?? []).map(
    mapBlogRowToArticle,
  );

  return { article, siblings };
}

export function buildWritingMetaTags(
  article: Article | null,
  requestUrl?: string,
) {
  const siteName = "I Am The World";
  const defaultTitle = "I Am The World — Sudheendra Chaitanya";
  const defaultDescription =
    "A quiet space for spiritual reflection. Writings by Sudheendra Chaitanya.";

  if (!article) {
    return [
      { title: `Writing not found — ${siteName}` },
      { name: "description", content: defaultDescription },
      { name: "robots", content: "noindex, nofollow" },
    ];
  }

  const title = `${article.title} — ${siteName}`;
  const description = (article.excerpt || article.body.slice(0, 155))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim() || defaultDescription;

  let origin = (
    (import.meta.env?.VITE_DOMAIN_URL as string | undefined) || ""
  ).replace(/\/+$/, "");
  if (!origin && requestUrl) {
    try {
      origin = new URL(requestUrl).origin;
    } catch {
      origin = "";
    }
  }

  const image = article.coverImageUrl
    ? /^https?:\/\//i.test(article.coverImageUrl)
      ? article.coverImageUrl
      : `${origin}${article.coverImageUrl.startsWith("/") ? "" : "/"}${article.coverImageUrl}`
    : `${origin}/og-image.jpg`;

  const tags: Array<Record<string, string>> = [
    { title: title || defaultTitle },
    { name: "description", content: description },
    { name: "author", content: article.authorName || "Sudheendra Chaitanya" },
    { property: "og:site_name", content: siteName },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: "article" },
    { property: "og:image", content: image },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: image },
  ];

  if (article.published_at && article.type !== "note") {
    tags.push({
      property: "article:published_time",
      content: article.published_at,
    });
  }

  if (origin && requestUrl) {
    try {
      const canonical = `${origin}${new URL(requestUrl).pathname}`;
      tags.push({ property: "og:url", content: canonical });
      tags.push({ tagName: "link", rel: "canonical", href: canonical });
    } catch {
      // Ignore malformed request URLs
    }
  }

  return tags;
}
