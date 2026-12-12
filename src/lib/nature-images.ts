const COVER_WIDTH = 1200;
const COVER_HEIGHT = 675;

const WIKIMEDIA_API = "https://commons.wikimedia.org/w/api.php";

const NATURE_CATEGORIES = [
  "landscape",
  "forest",
  "mountain",
  "waterfall",
  "ocean",
  "lake",
  "flower",
  "nature",
  "wildlife",
];
/**
 * Dynamically generates a random royalty-free nature cover image URL
 * sized for wide cover banners and reading headers (1200x675).
 */
export async function generateRandomNatureCoverImageUrl(
  usedUrls?: Set<string>,
): Promise<string> {
  let url = "";
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const category =
      NATURE_CATEGORIES[Math.floor(Math.random() * NATURE_CATEGORIES.length)];
    const params = new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: `${category} nature photograph`,
      gsrnamespace: "6",
      gsrlimit: "30",
      prop: "imageinfo",
      iiprop: "url",
      iiurlwidth: String(COVER_WIDTH),
      format: "json",
      origin: "*",
    });
    const response = await fetch(`${WIKIMEDIA_API}?${params}`);

    if (!response.ok) {
      throw new Error("Nature image fetch failed");
    }

    const data = await response.json();

    const pages = Object.values(data.query?.pages || {}) as any[];

    if (!pages.length) {
      throw new Error("No images found");
    }

    const selected = pages[Math.floor(Math.random() * pages.length)];
    url = selected.imageinfo?.[0]?.thumburl;
    if (!usedUrls || !usedUrls.has(url)) {
      break;
    }
  }
  usedUrls?.add(url);
  console.log("🚀 ~ generateRandomNatureCoverImageUrl ~ url:", url)
  return url;
}
