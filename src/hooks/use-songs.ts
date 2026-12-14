import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listPublishedSongs, type Song } from "@/lib/songs";

export const SONGS_QUERY_KEY = ["songs", "published"] as const;
export const SONGS_STALE_TIME = 5 * 60 * 1000;

export function usePublishedSongs() {
  return useQuery<Song[], Error>({
    queryKey: SONGS_QUERY_KEY,
    queryFn: listPublishedSongs,
    staleTime: SONGS_STALE_TIME,
    refetchOnWindowFocus: false,
  });
}

export function useInvalidateSongs() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["songs"] });
}
