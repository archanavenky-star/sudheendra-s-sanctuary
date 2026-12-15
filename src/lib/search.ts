import type { Article } from "@/data/content";
import type { PianoPiece } from "@/data/piano-playlists";

export interface SearchResultItem {
  id: string;
  title: string;
  href: string;
  categoryLabel: string;
  snippet: string;
  kind: "writing" | "piano";
}

const stripFormatting = (value: string): string =>
  value
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\+\+([^+]+)\+\+/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export function buildMatchSnippet(
  article: Article,
  normalizedQuery: string,
): string {
  const source = stripFormatting(article.excerpt || article.body);
  if (!source) return "";

  const lower = source.toLocaleLowerCase();
  const matchIdx = lower.indexOf(normalizedQuery);

  if (matchIdx === -1) {
    const bodyPlain = stripFormatting(article.body);
    const bodyIdx = bodyPlain.toLocaleLowerCase().indexOf(normalizedQuery);
    if (bodyIdx === -1) {
      return source.length > 120 ? `${source.slice(0, 120).trim()}…` : source;
    }
    const start = Math.max(0, bodyIdx - 40);
    const end = Math.min(bodyPlain.length, bodyIdx + normalizedQuery.length + 70);
    const prefix = start > 0 ? "…" : "";
    const suffix = end < bodyPlain.length ? "…" : "";
    return `${prefix}${bodyPlain.slice(start, end).trim()}${suffix}`;
  }

  const start = Math.max(0, matchIdx - 35);
  const end = Math.min(source.length, matchIdx + normalizedQuery.length + 75);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < source.length ? "…" : "";
  return `${prefix}${source.slice(start, end).trim()}${suffix}`;
}

export function searchPublishedWritings(
  articles: Article[],
  rawQuery: string,
  limit = 8,
): SearchResultItem[] {
  const normalized = rawQuery.trim().toLocaleLowerCase();
  if (!normalized) return [];

  return articles
    .filter((item) => item.status !== "draft" && item.status !== "archived")
    .filter((item) => {
      const haystack = [
        item.title,
        item.seriesTitle ?? "",
        item.excerpt,
        item.body,
      ]
        .join(" ")
        .toLocaleLowerCase();
      return haystack.includes(normalized);
    })
    .slice(0, limit)
    .map((article) => {
      const categoryLabel =
        article.type === "note"
          ? "Insight"
          : article.type === "series" && article.seriesPart
            ? `${article.seriesTitle ?? "Series"} · Part ${article.seriesPart}`
            : article.type === "series"
              ? "Series"
              : "Article";

      const href =
        article.type === "note"
          ? `/notes?insight=${encodeURIComponent(`${article.slug}-1`)}`
          : `/read/${article.slug}`;

      return {
        id: `writing-${article.slug}`,
        title: article.title,
        href,
        categoryLabel,
        snippet: buildMatchSnippet(article, normalized),
        kind: "writing",
      };
    });
}

export function searchPianoPieces(
  pieces: PianoPiece[],
  rawQuery: string,
  limit = 4,
): SearchResultItem[] {
  const normalized = rawQuery.trim().toLocaleLowerCase();
  if (!normalized) return [];

  return pieces
    .filter((piece) =>
      `${piece.title} ${piece.composer} ${piece.era} ${piece.mood} ${piece.note}`
        .toLocaleLowerCase()
        .includes(normalized),
    )
    .slice(0, limit)
    .map((piece) => ({
      id: `piano-${piece.id}`,
      title: piece.title,
      href: "/piano",
      categoryLabel: `${
        piece.category === "classical" ? "Classical Piano" : "Modern Piano"
      } · ${piece.composer}`,
      snippet: piece.note,
      kind: "piano",
    }));
}
