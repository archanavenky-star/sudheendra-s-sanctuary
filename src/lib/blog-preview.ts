import type { Article } from "@/data/content";
import { formatDate, slugify, type BlogInput } from "@/lib/blog";

const PREVIEW_KEY_PREFIX = "iatw-blog-preview:";
const MAX_PREVIEW_ENTRIES = 10;
const MAX_PREVIEW_AGE_MS = 24 * 60 * 60 * 1000;

export interface BlogPreviewRecord {
  id?: string;
  form: BlogInput;
  updatedAt: number;
}

function prunePreviewStorage(): void {
  if (typeof window === "undefined") return;
  try {
    const entries: Array<{ key: string; updatedAt: number }> = [];
    const now = Date.now();
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const storageKey = window.localStorage.key(i);
      if (!storageKey?.startsWith(PREVIEW_KEY_PREFIX)) continue;
      let updatedAt = 0;
      try {
        const parsed = JSON.parse(
          window.localStorage.getItem(storageKey) ?? "{}",
        ) as Partial<BlogPreviewRecord>;
        updatedAt = typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0;
      } catch {
        updatedAt = 0;
      }
      if (!updatedAt || now - updatedAt > MAX_PREVIEW_AGE_MS) {
        window.localStorage.removeItem(storageKey);
      } else {
        entries.push({ key: storageKey, updatedAt });
      }
    }
    if (entries.length >= MAX_PREVIEW_ENTRIES) {
      entries.sort((a, b) => a.updatedAt - b.updatedAt);
      const excess = entries.length - MAX_PREVIEW_ENTRIES + 1;
      for (let i = 0; i < excess; i += 1) {
        window.localStorage.removeItem(entries[i].key);
      }
    }
  } catch {
    // Ignore storage quota or access errors.
  }
}

export function saveBlogPreviewDraft(form: BlogInput, id?: string): string {
  const key = `${id ? `id-${id}-` : "new-"}${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;

  if (typeof window === "undefined") return key;

  prunePreviewStorage();
  const payload: BlogPreviewRecord = {
    id,
    form,
    updatedAt: Date.now(),
  };
  try {
    window.localStorage.setItem(
      `${PREVIEW_KEY_PREFIX}${key}`,
      JSON.stringify(payload),
    );
  } catch {
    // Preview route falls back to saved blog by id when storage is unavailable.
  }
  return key;
}

export function loadBlogPreviewDraft(key: string): BlogPreviewRecord | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${PREVIEW_KEY_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BlogPreviewRecord>;
    if (!parsed || !parsed.form) return null;
    return {
      id: parsed.id,
      form: parsed.form,
      updatedAt:
        typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function blogInputToPreviewArticle(
  form: BlogInput,
  id?: string,
): Article {
  const title = form.title.trim() || "Untitled writing";
  const slug = form.slug.trim() || slugify(title) || "preview";
  return {
    id: id || "preview",
    slug,
    title,
    excerpt:
      form.type === "article" || form.type === "note" ? form.excerpt : "",
    body: form.body.trim() ? form.body : "Nothing to preview yet.",
    type: form.type,
    date: form.published_at ? formatDate(form.published_at) : "Draft preview",
    seriesTitle: form.seriesTitle?.trim() || undefined,
    seriesPart: form.seriesPart,
    seriesTotalParts: form.seriesTotalParts,
    coverImageUrl: form.coverImageUrl,
  };
}

export function getBlogPreviewUrl(key: string, id?: string): string {
  const query = `?key=${encodeURIComponent(key)}`;
  return id ? `/admin/blogs/${id}/preview${query}` : `/admin/blogs/preview${query}`;
}
