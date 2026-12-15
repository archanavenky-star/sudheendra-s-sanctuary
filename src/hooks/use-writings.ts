import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchArchivedArticleBySlug,
  fetchArchivedArticlesPage,
  fetchArchivedCounts,
  fetchArchivedSeriesPage,
  fetchHomeWritings,
  fetchPublishedArticles,
  fetchPublishedArticlesPage,
  fetchPublishedInsightsPage,
  fetchPublishedNotesBatch,
  fetchPublishedSeriesPage,
  fetchPublishedWritingMeta,
  fetchSearchableWritings,
  type Article,
  type HomeWritingsData,
} from "@/data/content";

export const PAGE_SIZE = 10;

export const WRITINGS_QUERY_KEY = ["blogs", "published"] as const;
export const ARCHIVED_WRITINGS_QUERY_KEY = ["blogs", "archived"] as const;
export const WRITINGS_STALE_TIME = 5 * 60 * 1000;

export function useWritings() {
  return useQuery<Article[], Error>({
    queryKey: WRITINGS_QUERY_KEY,
    queryFn: fetchPublishedArticles,
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function useSearchableWritings(enabled = true) {
  return useQuery<Article[], Error>({
    queryKey: ["blogs", "searchable"] as const,
    queryFn: fetchSearchableWritings,
    enabled,
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function useHomeWritings() {
  return useQuery<HomeWritingsData, Error>({
    queryKey: [...WRITINGS_QUERY_KEY, "home"] as const,
    queryFn: fetchHomeWritings,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function usePublishedWritingMeta(slug: string, enabled = true) {
  return useQuery({
    queryKey: [...WRITINGS_QUERY_KEY, "meta", slug] as const,
    queryFn: () => fetchPublishedWritingMeta(slug),
    enabled: enabled && Boolean(slug),
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function usePagedArticles(type: Article["type"], pageNumber: number) {
  return useQuery({
    queryKey: [...WRITINGS_QUERY_KEY, type, pageNumber, PAGE_SIZE] as const,
    queryFn: () => fetchPublishedArticlesPage(type, pageNumber, PAGE_SIZE),
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function usePagedSeries(pageNumber: number) {
  return useQuery({
    queryKey: [
      ...WRITINGS_QUERY_KEY,
      "series-groups",
      pageNumber,
      PAGE_SIZE,
    ] as const,
    queryFn: () => fetchPublishedSeriesPage(pageNumber, PAGE_SIZE),
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function usePagedInsights(pageNumber: number, insightId?: string) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: [
      ...WRITINGS_QUERY_KEY,
      "insights",
      pageNumber,
      PAGE_SIZE,
      insightId,
    ] as const,
    queryFn: () =>
      fetchPublishedInsightsPage(
        pageNumber,
        PAGE_SIZE,
        insightId,
        (batchIndex, batchSize) =>
          queryClient.fetchQuery({
            queryKey: [
              ...WRITINGS_QUERY_KEY,
              "notes-batch",
              batchIndex,
              batchSize,
            ] as const,
            queryFn: () => fetchPublishedNotesBatch(batchIndex, batchSize),
            staleTime: WRITINGS_STALE_TIME,
          }),
      ),
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function usePagedArchivedArticles(
  type: Article["type"],
  pageNumber: number,
  enabled = true,
) {
  return useQuery({
    queryKey: [...ARCHIVED_WRITINGS_QUERY_KEY, type, pageNumber, PAGE_SIZE] as const,
    queryFn: () => fetchArchivedArticlesPage(type, pageNumber, PAGE_SIZE),
    enabled,
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function usePagedArchivedSeries(pageNumber: number, enabled = true) {
  return useQuery({
    queryKey: [
      ...ARCHIVED_WRITINGS_QUERY_KEY,
      "series-groups",
      pageNumber,
      PAGE_SIZE,
    ] as const,
    queryFn: () => fetchArchivedSeriesPage(pageNumber, PAGE_SIZE),
    enabled,
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function useArchivedCounts() {
  return useQuery({
    queryKey: [...ARCHIVED_WRITINGS_QUERY_KEY, "counts"] as const,
    queryFn: fetchArchivedCounts,
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function useArchivedWriting(slug: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [...ARCHIVED_WRITINGS_QUERY_KEY, "by-slug", slug] as const,
    queryFn: () => fetchArchivedArticleBySlug(slug ?? ""),
    enabled: enabled && Boolean(slug),
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}
