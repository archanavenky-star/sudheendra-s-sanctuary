import { useQuery } from "@tanstack/react-query";
import { fetchPublishedArticles, type Article } from "@/data/content";

export const WRITINGS_QUERY_KEY = ["blogs", "published"] as const;
export const WRITINGS_STALE_TIME = 5 * 60 * 1000;

export function useWritings() {
  return useQuery<Article[], Error>({
    queryKey: WRITINGS_QUERY_KEY,
    queryFn: fetchPublishedArticles,
    staleTime: WRITINGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}
