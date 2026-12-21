const COVER_WIDTH = 1200;

const WIKIMEDIA_API = "https://commons.wikimedia.org/w/api.php";

const PLANT_FLOWER_CATEGORIES = [
  "green leaves botanical",
  "green fern foliage",
  "flower blossom macro",
  "lotus flower pond",
  "wildflower meadow",
  "green moss forest",
  "green plant foliage",
  "garden flowers closeup",
  "tropical green leaves",
  "bamboo grove green",
  "white flower petals",
  "sunlit forest canopy",
  "dewdrops green leaf",
  "green grass meadow",
];

const EXCLUDED_QUERY_TERMS =
  "-people -person -portrait -man -woman -child -girl -boy -crowd -wedding -statue -painting -drawing -diagram -map -herbarium";

const ALLOWED_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

const EXCLUDED_METADATA_RE =
  /\b(?:people|person|persons|portrait|portraits|human|humans|man|men|woman|women|child|children|boy|boys|girl|girls|baby|family|crowd|tourist|tourists|hiker|hikers|walker|farmer|gardener|worker|workers|vendor|monk|priest|hand|hands|finger|fingers|holding|face|faces|selfie|wedding|bride|groom|statue|sculpture|bust|painting|drawing|illustration|sketch|logo|icon|diagram|chart|map|flag|stamp|coin|building|buildings|church|temple|house|street|road|car|cars|vehicle|sign|poster|book|herbarium|specimen|pressed|microscope|animal|animals|bird|birds|insect|insects|bee|bees|butterfly|butterflies|spider|beetle|deer|wildlife|zoo|mammal|fish|frog|snake|lizard)\b/i;

const stripHtml = (value?: string): string =>
  (value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

interface WikimediaImageInfo {
  thumburl?: string;
  url?: string;
  mime?: string;
  width?: number;
  height?: number;
  extmetadata?: {
    ImageDescription?: { value?: string };
    Categories?: { value?: string };
    ObjectName?: { value?: string };
  };
}

interface WikimediaPage {
  title?: string;
  imageinfo?: WikimediaImageInfo[];
}

function isCleanPlantOrFlowerImage(page: WikimediaPage): string | null {
  const info = page.imageinfo?.[0];
  if (!info) return null;

  const url = info.thumburl || info.url;
  if (!url) return null;

  if (info.mime && !ALLOWED_MIMES.has(info.mime.toLowerCase())) {
    return null;
  }

  if (info.width && info.height) {
    if (info.width < 600 || info.height < 300) return null;
    // Prefer landscape / wide framing for cover banners
    if (info.width / info.height < 1.05) return null;
  }

  const combinedText = [
    page.title ?? "",
    stripHtml(info.extmetadata?.ObjectName?.value),
    stripHtml(info.extmetadata?.ImageDescription?.value),
    stripHtml(info.extmetadata?.Categories?.value),
  ].join(" ");

  if (EXCLUDED_METADATA_RE.test(combinedText)) {
    return null;
  }

  return url;
}

/**
 * Dynamically generates a random royalty-free nature cover image URL
 * focused on green plants and flowers (excluding people, animals, and diagrams),
 * sized for wide cover banners and reading headers (1200px wide).
 */
export async function generateRandomNatureCoverImageUrl(
  usedUrls?: Set<string>,
): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const category =
      PLANT_FLOWER_CATEGORIES[
        Math.floor(Math.random() * PLANT_FLOWER_CATEGORIES.length)
      ];
    const params = new URLSearchParams({
      action: "query",
      generator: "search",
      gsrsearch: `${category} filetype:bitmap ${EXCLUDED_QUERY_TERMS}`,
      gsrnamespace: "6",
      gsrlimit: "30",
      prop: "imageinfo",
      iiprop: "url|size|mime|extmetadata",
      iiextmetadatafilter: "ImageDescription|Categories|ObjectName",
      iiurlwidth: String(COVER_WIDTH),
      format: "json",
      origin: "*",
    });
    const response = await fetch(`${WIKIMEDIA_API}?${params}`);

    if (!response.ok) {
      throw new Error("Nature image fetch failed");
    }

    const data = await response.json();
    const pages = Object.values(data.query?.pages || {}) as WikimediaPage[];

    const candidates = pages
      .map(isCleanPlantOrFlowerImage)
      .filter((url): url is string => Boolean(url) && (!usedUrls || !usedUrls.has(url!)));

    if (candidates.length > 0) {
      const selected = candidates[Math.floor(Math.random() * candidates.length)];
      usedUrls?.add(selected);
      return selected;
    }
  }

  throw new Error(
    "Could not find a suitable green plant or flower image right now. Please try again.",
  );
}
