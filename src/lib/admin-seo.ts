export const ADMIN_NOINDEX_HEADERS = {
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store, max-age=0",
} as const;

export const ADMIN_ROBOTS_META = [
  { title: "Admin — I Am The World" },
  { name: "robots", content: "noindex, nofollow" },
  { name: "googlebot", content: "noindex, nofollow" },
];
