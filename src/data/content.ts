import { supabase } from "@/lib/supabase";

export interface Article {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  published_at?: string;
  body: string;
  type: "article" | "note" | "series";
  seriesTitle?: string;
  seriesPart?: number;
  seriesTotalParts?: number;
  coverImageUrl?: string;
  authorName?: string;
  status?: "draft" | "published" | "archived";
}

export interface BlogRow {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body?: string | null;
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

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
}

export interface SeriesGroup {
  title: string;
  articles: Article[];
}

export interface InsightBlock {
  id: string;
  slug?: string;
  title?: string;
  excerpt?: string;
  body: string;
  position: number;
}

export interface NotesBatchResult {
  rows: Array<{ slug: string; title?: string; excerpt?: string; body: string }>;
  totalRows: number;
}

export interface InsightsPageResponse extends PagedResult<InsightBlock> {
  pageNumber: number;
}

export interface WritingMeta {
  id: string;
  slug: string;
  title: string;
  type: Article["type"];
}

export interface HomeWritingsData {
  articles: Article[];
  insight: Article | null;
  seriesGroups: SeriesGroup[];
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
  const published_at = row.published_at ?? row.created_at;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt ?? "",
    date: formatDisplayDate(published_at),
    published_at,
    body: row.body ?? "",
    type: row.type,
    seriesTitle: row.series_title ?? undefined,
    seriesPart: row.series_part ?? undefined,
    seriesTotalParts: row.series_total_parts ?? undefined,
    coverImageUrl: row.cover_image_url ?? undefined,
    authorName: row.author_name ?? undefined,
    status:
      row.status === "draft" ||
      row.status === "published" ||
      row.status === "archived"
        ? row.status
        : undefined,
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

export async function fetchSearchableWritings(): Promise<Article[]> {
  if (!supabase) {
    throw new Error("Supabase configuration is missing.");
  }

  const { data, error } = await supabase
    .from("blogs")
    .select(
      "id, slug, title, excerpt, body, type, series_title, series_part, series_total_parts, cover_image_url, author_name, status, published_at, created_at, updated_at",
    )
    .in("status", ["published", "archived"])
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data as BlogRow[] | null) ?? []).map(mapBlogRowToArticle);
}

export async function fetchPublishedWritingMeta(
  slug: string,
): Promise<WritingMeta | null> {
  if (!supabase) {
    throw new Error("Supabase configuration is missing.");
  }

  const { data, error } = await supabase
    .from("blogs")
    .select("id, slug, title, type")
    .eq("status", "published")
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return (data as WritingMeta | null) ?? null;
}

async function fetchArticlesPageByStatus(
  status: "published" | "archived",
  type: Article["type"],
  pageNumber: number,
  pageSize = 10,
): Promise<PagedResult<Article>> {
  if (!supabase) {
    throw new Error("Supabase configuration is missing.");
  }

  const start = (pageNumber - 1) * pageSize;
  const { data, error, count } = await supabase
    .from("blogs")
    .select(
      "id, slug, title, excerpt, body, type, series_title, series_part, series_total_parts, cover_image_url, author_name, status, published_at, created_at, updated_at",
      { count: "exact" },
    )
    .eq("status", status)
    .eq("type", type)
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(start, start + pageSize - 1);

  if (error) {
    throw new Error(error.message);
  }

  return {
    items: ((data as BlogRow[] | null) ?? []).map(mapBlogRowToArticle),
    totalCount: count ?? 0,
  };
}

export async function fetchPublishedArticlesPage(
  type: Article["type"],
  pageNumber: number,
  pageSize = 10,
): Promise<PagedResult<Article>> {
  return fetchArticlesPageByStatus("published", type, pageNumber, pageSize);
}

export async function fetchArchivedArticlesPage(
  type: Article["type"],
  pageNumber: number,
  pageSize = 10,
): Promise<PagedResult<Article>> {
  return fetchArticlesPageByStatus("archived", type, pageNumber, pageSize);
}

export async function fetchArchivedCounts(): Promise<
  Record<Article["type"], number>
> {
  if (!supabase) {
    throw new Error("Supabase configuration is missing.");
  }

  const countByType = async (type: "article" | "note") => {
    const { count, error } = await supabase
      .from("blogs")
      .select("id", { count: "exact", head: true })
      .eq("status", "archived")
      .eq("type", type);
    if (error) throw new Error(error.message);
    return count ?? 0;
  };

  const countUniqueArchivedSeries = async () => {
    const { data, error } = await supabase
      .from("blogs")
      .select("series_title, title")
      .eq("status", "archived")
      .eq("type", "series");
    if (error) throw new Error(error.message);

    const uniqueSeries = new Set<string>();
    for (const row of (data as Array<{
      series_title: string | null;
      title: string;
    }> | null) ?? []) {
      const seriesKey = (row.series_title ?? "").trim() || row.title.trim();
      if (seriesKey) {
        uniqueSeries.add(seriesKey);
      }
    }
    return uniqueSeries.size;
  };

  const [articleCount, noteCount, seriesCount] = await Promise.all([
    countByType("article"),
    countByType("note"),
    countUniqueArchivedSeries(),
  ]);

  return {
    article: articleCount,
    note: noteCount,
    series: seriesCount,
  };
}

export async function fetchArchivedArticleBySlug(slug: string): Promise<{
  article: Article;
  siblings: Article[];
} | null> {
  if (!supabase) {
    return null;
  }

  const { data, error } = await supabase
    .from("blogs")
    .select(
      "id, slug, title, excerpt, body, type, series_title, series_part, series_total_parts, cover_image_url, author_name, status, published_at, created_at, updated_at",
    )
    .eq("status", "archived")
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  if (!data) return null;

  const article = mapBlogRowToArticle(data as BlogRow);
  const { data: siblingRows, error: siblingsError } = await supabase
    .from("blogs")
    .select(
      "id, slug, title, excerpt, body, type, series_title, series_part, series_total_parts, cover_image_url, author_name, status, published_at, created_at, updated_at",
    )
    .eq("status", "archived")
    .eq("type", article.type)
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (siblingsError) {
    throw new Error(siblingsError.message);
  }

  return {
    article,
    siblings: ((siblingRows as BlogRow[] | null) ?? []).map(mapBlogRowToArticle),
  };
}

async function fetchSeriesPageByStatus(
  status: "published" | "archived",
  pageNumber: number,
  pageSize = 10,
): Promise<PagedResult<SeriesGroup>> {
  if (!supabase) {
    throw new Error("Supabase configuration is missing.");
  }

  let metaQuery = supabase
    .from("blogs")
    .select("series_title, title")
    .eq("status", status)
    .eq("type", "series")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (status === "published") {
    metaQuery = metaQuery.not("series_title", "is", null);
  }

  const { data: metaRows, error: metaError } = await metaQuery;

  if (metaError) {
    throw new Error(metaError.message);
  }

  const orderedTitles: string[] = [];
  const seenTitles = new Set<string>();
  for (const row of (metaRows as Array<{
    series_title: string | null;
    title: string;
  }> | null) ?? []) {
    const title =
      status === "archived"
        ? row.series_title || row.title
        : row.series_title;
    if (!title || seenTitles.has(title)) continue;
    seenTitles.add(title);
    orderedTitles.push(title);
  }

  const totalCount = orderedTitles.length;
  const start = (pageNumber - 1) * pageSize;
  const pageTitles = orderedTitles.slice(start, start + pageSize);

  if (pageTitles.length === 0) {
    return { items: [], totalCount };
  }

  let dataQuery = supabase
    .from("blogs")
    .select(
      "id, slug, title, excerpt, type, series_title, body, series_part, series_total_parts, cover_image_url, author_name, status, published_at, created_at, updated_at",
    )
    .eq("status", status)
    .eq("type", "series")
    .order("series_part", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });

  if (status === "published") {
    dataQuery = dataQuery.in("series_title", pageTitles);
  }

  const { data, error } = await dataQuery;

  if (error) {
    throw new Error(error.message);
  }

  const articles = ((data as BlogRow[] | null) ?? []).map(mapBlogRowToArticle);
  const groupsByTitle = new Map<string, Article[]>();
  for (const title of pageTitles) {
    groupsByTitle.set(title, []);
  }
  for (const article of articles) {
    const groupKey =
      status === "archived"
        ? article.seriesTitle || article.title
        : article.seriesTitle;
    if (!groupKey) continue;
    groupsByTitle.get(groupKey)?.push(article);
  }

  return {
    items: pageTitles.map((title) => ({
      title,
      articles: (groupsByTitle.get(title) ?? []).sort(
        (a, b) => (a.seriesPart ?? 0) - (b.seriesPart ?? 0),
      ),
    })),
    totalCount,
  };
}

export async function fetchPublishedSeriesPage(
  pageNumber: number,
  pageSize = 10,
): Promise<PagedResult<SeriesGroup>> {
  return fetchSeriesPageByStatus("published", pageNumber, pageSize);
}

export async function fetchArchivedSeriesPage(
  pageNumber: number,
  pageSize = 10,
): Promise<PagedResult<SeriesGroup>> {
  return fetchSeriesPageByStatus("archived", pageNumber, pageSize);
}

export async function fetchPublishedNotesBatch(
  batchIndex: number,
  batchSize = 10,
): Promise<NotesBatchResult> {
  if (!supabase) {
    throw new Error("Supabase configuration is missing.");
  }

  const start = batchIndex * batchSize;
  const { data, error, count } = await supabase
    .from("blogs")
    .select("slug, title, excerpt, body", { count: "exact" })
    .eq("status", "published")
    .eq("type", "note")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(start, start + batchSize - 1);

  if (error) {
    throw new Error(error.message);
  }

  return {
    rows: (
      (data as Array<{
        slug: string;
        title?: string | null;
        excerpt?: string | null;
        body: string | null;
      }> | null) ?? []
    ).map((row) => ({
      slug: row.slug,
      title: row.title ?? undefined,
      excerpt: row.excerpt ?? undefined,
      body: row.body ?? "",
    })),
    totalRows: count ?? 0,
  };
}

function appendNoteRowBlocks(
  target: InsightBlock[],
  row: { slug: string; title?: string; excerpt?: string; body: string },
) {
  const body = row.body.trim();
  if (!body) return;
  target.push({
    id: `${row.slug}-1`,
    slug: row.slug,
    title: row.title?.trim() || undefined,
    excerpt: row.excerpt?.trim() || undefined,
    body,
    position: target.length + 1,
  });
}

export async function fetchPublishedInsightsPage(
  pageNumber: number,
  pageSize = 10,
  insightId?: string,
  loadBatch: (
    batchIndex: number,
    batchSize: number,
  ) => Promise<NotesBatchResult> = fetchPublishedNotesBatch,
): Promise<InsightsPageResponse> {
  const blocks: InsightBlock[] = [];
  let batchIndex = 0;
  let loadedRows = 0;
  let totalRows = 0;
  let matchedIndex = -1;

  while (true) {
    const batch = await loadBatch(batchIndex, pageSize);
    totalRows = batch.totalRows;
    loadedRows += batch.rows.length;

    for (const row of batch.rows) {
      appendNoteRowBlocks(blocks, row);
    }

    if (insightId && matchedIndex === -1) {
      matchedIndex = blocks.findIndex(
        (block) => block.id === insightId || block.slug === insightId,
      );
    }

    const reachedEnd = batch.rows.length === 0 || loadedRows >= totalRows;
    const neededEnd =
      matchedIndex >= 0
        ? (Math.floor(matchedIndex / pageSize) + 1) * pageSize
        : pageNumber * pageSize;

    const haveTargetBlock = !insightId || matchedIndex >= 0;
    if (reachedEnd || (haveTargetBlock && blocks.length >= neededEnd)) {
      break;
    }

    batchIndex += 1;
  }

  const remainingRows = Math.max(0, totalRows - loadedRows);
  const totalCount =
    remainingRows > 0 ? blocks.length + remainingRows : blocks.length;
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const resolvedPage =
    matchedIndex >= 0
      ? Math.floor(matchedIndex / pageSize) + 1
      : Math.max(1, Math.min(pageNumber, pageCount));

  const start = (resolvedPage - 1) * pageSize;
  return {
    items: blocks.slice(start, start + pageSize),
    totalCount,
    pageNumber: resolvedPage,
  };
}

export async function fetchRandomPublishedInsight(): Promise<Article | null> {
  if (!supabase) {
    throw new Error("Supabase configuration is missing.");
  }

  const { count, error: countError } = await supabase
    .from("blogs")
    .select("id", { count: "exact", head: true })
    .eq("status", "published")
    .eq("type", "note");

  if (countError) {
    throw new Error(countError.message);
  }

  if (!count || count <= 0) {
    return null;
  }

  const randomIndex = Math.floor(Math.random() * count);
  const { data, error } = await supabase
    .from("blogs")
    .select(
      "id, slug, title, excerpt, body, type, series_title, series_part, series_total_parts, cover_image_url, author_name, status, published_at, created_at, updated_at",
    )
    .eq("status", "published")
    .eq("type", "note")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(randomIndex, randomIndex);

  if (error) {
    throw new Error(error.message);
  }

  const row = (data as BlogRow[] | null)?.[0];
  if (!row) return null;

  const article = mapBlogRowToArticle(row);
  if (!article.excerpt && article.body) {
    const firstBlock = article.body
      .split("\n\n")
      .map((part) => part.trim().replace(/^>\s*/, ""))
      .find(Boolean);
    if (firstBlock) {
      article.excerpt = firstBlock;
    }
  }

  return article;
}

export async function fetchHomeWritings(): Promise<HomeWritingsData> {
  const [articlesPage, insight, seriesPage] = await Promise.all([
    fetchPublishedArticlesPage("article", 1, 3),
    fetchRandomPublishedInsight(),
    fetchPublishedSeriesPage(1, 5),
  ]);

  return {
    articles: articlesPage.items,
    insight,
    seriesGroups: seriesPage.items.slice(0, 5),
  };
}

export function getArticlesByType(
  items: Article[],
  type: Article["type"],
): Article[] {
  return items.filter((a) => a.type === type);
}

export function getArticleBySlug(
  items: Article[],
  slug: string,
): Article | undefined {
  return items.find((a) => a.slug === slug);
}

export function getSeriesGroups(
  items: Article[],
): { title: string; articles: Article[] }[] {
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
  return Array.from(seriesMap.entries()).map(([title, arts]) => ({
    title,
    articles: arts,
  }));
}

export interface FallbackArticle {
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
}

export const articles: FallbackArticle[] = [
  {
    id: "1",
    slug: "namami-tam-vinayakam",
    title: "नमामि तं विनायकम्",
    excerpt:
      "What do we seek when we visit Gaṇapati during the festival and offer our worship? Do we want him to quickly eliminate obstacles to our desires? Do we want him to prevent any external force from disturbing our peace?",
    date: "13 September 2026",
    type: "article",
    body: `नताशुभाशु नाशकं
नमामि तं विनायकम्

Observe yourself clinically. Consider your recent initiatives—both in thought and in action. Continue this observation for several more days without judgment; neither criticise nor defend yourself. Record the facts somewhere. Make this a daily practice over many days and months.

When humans step out of themselves and act, it is typically either to maintain the status quo or to gain something. For example, doing your daily chores maintains the status quo, while buying a new car is for gain. This is easy to understand, isn’t it?

Sir Isaac Newton stated that all physical objects are governed by the law of inertia, remember? Objects tend to remain at rest or in continuous mechanical motion. Most of us humans also behave similarly. The tendency to preserve oneself—one’s svabhāva, idiosyncrasies, and the arrangements we create in this world to suit our nature and convenience—is nothing but inertia. We want no disruption, no forced or compelled actions. We seek to remain as we are and follow a simple value that sustains this inertia: “I won’t hurt you, and you please don’t do anything that will disrupt my peace.”

We cling to systems and families to avoid unnecessary disruption. We desire a sustainable income and want our expenditures to stay within their designated slots. The goal, the purpose, is to avoid worry. So, create a financial arrangement that ensures that.

Do you see what I’m pointing to?

We seek self-preservation, which translates to seeking inertia. We crave a predictable daily routine free from major surprises that could disrupt our meticulous plans and their execution. Even excessive work is avoided because it demands more effort and causes stress, potentially encroaching on others’ territories and ruffling feathers. This is how societal and familial roles are fulfilled, with the express purpose of maintaining peace and a state of unchanging inertia.

Naturally, desire is our sole source of happiness and liberation, isn’t it? And if desires can be easily fulfilled without disrupting anyone’s carefully crafted equilibrium, all the more better. Satisfy your desire, find liberation and happiness, and ensure no one else is disturbed. Since they’re not disturbed, they can also be happy for you.

A life dedicated to such carefully maintained peace and occasional soul-liberating desires. Of course, wisdom lies in knowing that fewer desires are better. Therefore, as we age, we avoid actively pursuing our desires, or at least restrain ourselves from doing so, to maintain peace.

Now, this being our condition and long-term purpose, what do we seek when we visit Gaṇapati during the festival and offer our worship? Do we want him to quickly eliminate obstacles to our desires? Do we want him to prevent any external force from disturbing our peace? We desire शुभ लाभ, isn’t it? Lābha is gain, but that gain must not be at the cost of someone else’s peace and equilibrium, right? Therefore, not only should the process of gain be auspicious, śubha, but the gain itself must be śubha, isn’t it? We want no disruption to anyone while we keep on gaining; that is the general plan!

However, we fail to realise that Gaṇapati, by his very nature, embodies the opposite of what we seek. He is inherently anti-inertia, and he is the very force that disrupts our carefully crafted peace plans. But he disrupts peacefully, if you know what I mean. He doesn’t oppose desire or its fulfilment per se, but he doubts the liberation experienced through desire’s fulfilment. Gaṇapati observes that the soul initially confines itself in a jail of inertia for its own peace and then experiences liberation through desire, as though on parole, only to return to confinement upon fulfilling desire.

Gaṇapati discovers for us that noble initiative–a gentle nudging force that frees you from your self-imposed prison and the inertia that sustains it. He rescues you from a confined life, lifting you into a vast, infinite expanse where the sun shines brightly, and life feels invigorating. A single noble initiative can liberate you as well as those involved in the project too.

This is how ‘Unblockedness’, the blessing of Gaṇapati, works for you. Gaṇapati is relentless, continually finding opportunities to guide you to that open sky even when you stubbornly cling to your self-made prison. So when you offer him worship the next time, remember: you’re asking to be freed from inertia. You seek a life of nobility; you realise that the liberation promised by desire is, in fact, an escape from reality.

Ask Gaṇapati to take you to that space that already is in perfect order; it’s easier for him to do that. Seek his blessings to nudge you out of the grip of certainty. He waits patiently, with infinite understanding, but his direction is set.

ॐ गं गणपतये नमः ।।`,
    publishedAt: "",
  },
  {
    id: "2",

    slug: "water-finds-its-level",
    title: "Water Finds Its Level",
    excerpt:
      "On the nature of surrender — not as defeat, but as the deepest intelligence of life itself.",
    date: "28 January 2026",
    type: "article",
    body: `Watch water. It never struggles against the shape of the vessel. It never argues with gravity. And yet, it carves canyons.

There is a teaching in this that the mind resists: the most powerful force in nature is the one that yields.

## The Misunderstanding of Surrender

We have been taught that surrender means giving up. That to yield is to lose. But look at the river — does it lose anything by flowing around the rock? It arrives at the ocean regardless. The rock, in time, is worn smooth.

Surrender, in the spiritual sense, is not passivity. It is the cessation of unnecessary resistance. It is the recognition that life has an intelligence of its own, and that our constant interference — born of fear and the need to control — often creates the very suffering we seek to avoid.

> "The willow bends in the storm and survives. The oak, in its rigidity, breaks."

## The Art of Non-Resistance

This does not mean we stop acting. It means we stop acting from a place of anxiety. There is a vast difference between action born of clarity and action born of fear. One flows; the other grasps.

When you release the need for a particular outcome, something remarkable happens: you become available to outcomes far greater than anything you could have planned. Life begins to move through you rather than being pushed by you.

## The Practice

Today, notice one place where you are resisting what is. Not a grand resistance — perhaps just a subtle tension, a wish that this moment were different. And then, gently, let it be as it is. Not forever. Just for now.

You may find that in that letting go, something loosens. Something breathes. And like water, you begin to find your level.`,
    publishedAt: "",
  },
  {
    id: "3",

    slug: "the-world-within",
    title: "The World Within",
    excerpt:
      "What we meet as the world is never separate from the mind through which we meet it.",
    date: "21 January 2026",
    type: "article",
    body: `We speak of the world as though it exists at a distance — a vast arrangement of people, places, and events unfolding somewhere outside us. Yet every world we have ever known has appeared here, within awareness.

The tree, the voice, the remembered face, the distant mountain: each arrives as an experience. We do not meet life apart from perception. We meet the movement of life and the movement of ourselves together.

## The Inner Measure

When the mind is restless, the world seems restless. When the mind is guarded, every encounter carries the possibility of threat. This does not mean that circumstance is imaginary. It means that circumstance and the one who perceives it cannot be neatly divided.

To understand the world, then, is also to understand the lens through which it is seen.

## Looking Without Conclusion

Can we look before naming? Can we listen before preparing a reply? In that brief openness, the familiar world becomes new. What seemed fixed reveals itself as a living relationship between awareness and appearance.

The invitation is not to withdraw from life, but to meet it more intimately. When the division between inner and outer softens, care is no longer an ideal. It becomes the natural movement of seeing that nothing is truly apart.`,
    publishedAt: "",
  },
  {
    id: "4",

    slug: "on-presence",
    title: "On Presence",
    excerpt: "You are not your past. You are not your future. You are this.",
    date: "15 January 2026",
    type: "note",
    body: `Presence is not something you achieve. It is what remains when you stop trying to be somewhere else.

Notice: right now, as you read this, you are here. The mind may wander to what happened yesterday or what must be done tomorrow, but you — the one who notices the wandering — you are always here.

> This is the great paradox: we search everywhere for what we already are.

The practice is absurdly simple, which is why we overlook it. Stop. Breathe. Notice that you are noticing. That is all. That is everything.`,
    publishedAt: "",
  },
  {
    id: "5",

    slug: "the-weight-of-a-name",
    title: "The Weight of a Name",
    excerpt:
      "We carry our identities like stones in a pocket, forgetting we placed them there ourselves.",
    date: "8 January 2026",
    type: "note",
    body: `You were given a name before you could speak. Before you knew what a name was. And from that moment, a story began to be written — not by you, but around you.

Son. Daughter. Student. Employee. Successful. Failing. Good. Bad.

Each label, a thread. And over time, the threads became a garment so familiar you forgot you were wearing it. You began to believe you were the garment.

> Who are you without your story?

This question is not meant to frighten. It is meant to free. Beneath every name, every role, every memory — there is something unnamed, unborn, and utterly at peace.

You do not need to discard your name. Simply hold it lightly. Like a leaf on an open palm, not a stone in a clenched fist.`,
    publishedAt: "",
  },
  {
    id: "6",
    slug: "the-nature-of-awareness-part-1",
    title: "The Nature of Awareness — Part I: The Mirror",
    excerpt:
      "Awareness is like a mirror. It reflects everything and holds nothing. This is the first in a series exploring what we truly are.",
    date: "1 January 2026",
    type: "series",
    seriesTitle: "The Nature of Awareness",
    seriesPart: 1,
    seriesTotalParts: 3,
    body: `A mirror reflects everything placed before it — beauty and ugliness, light and shadow — without preference, without judgement, without effort. And when the objects are removed, the mirror remains, unchanged.

Your awareness is like this mirror.

## What Awareness Is Not

Awareness is not thought. Thought appears within awareness. Awareness is not emotion. Emotion rises and falls within awareness. Awareness is not the body. The body is perceived by awareness.

This is not a belief to adopt. It is an observation to verify for yourself. Right now, notice that you are aware. That awareness — is it located somewhere specific? Does it have a colour? A shape? A boundary?

## The Unchanging Witness

Thoughts change. Moods change. The body ages. But the awareness in which all of this occurs — has it ever changed? When you were five, you were aware. Now, you are aware. The content of experience has changed utterly. But awareness itself?

> "I am not what happened to me. I am what I choose to become." — But even before choosing, there is the one who is aware of the choosing.

## An Invitation

For the rest of today, see if you can notice awareness itself — not what you are aware of, but the fact that you are aware. This simple shift in attention is the beginning of everything.

In Part II, we will explore why awareness is often overlooked, and what happens when we begin to rest in it.`,
    publishedAt: "",
  },
  {
    id: "7",

    slug: "the-nature-of-awareness-part-2",
    title: "The Nature of Awareness — Part II: The Overlooked Obvious",
    excerpt:
      "We search for peace in experiences, never realising it is the space in which all experience occurs.",
    date: "10 January 2026",
    type: "series",
    seriesTitle: "The Nature of Awareness",
    seriesPart: 2,
    seriesTotalParts: 3,
    body: `A fish does not know it is in water. Not because the water is hidden, but because it is so ever-present, so intimate, that the fish looks past it in search of something more exotic.

We are like this with awareness.

## Why We Miss It

Awareness is not an object. It cannot be seen the way you see a tree or hear a sound. It is the seeing itself. It is the hearing itself. And because we are trained from birth to focus on objects — things, people, events — we overlook the subject, the knower, the space in which all objects appear.

It is like looking for your glasses while wearing them. The search itself is the obstacle.

## The Habit of Seeking

The mind is a seeker by nature. It moves from one experience to the next, always looking for satisfaction, peace, completion. But notice: every experience ends. Every pleasure fades. Every achievement eventually feels insufficient.

This is not a flaw. It is a teaching. The mind is showing you, through its endless dissatisfaction, that what you seek cannot be found in the realm of experience. It must be found in what is prior to experience — in awareness itself.

> "You are not the wave. You are the ocean pretending to be a wave."

## Resting in Awareness

To rest in awareness is not to stop thinking. It is to notice that you are aware, and to let that noticing become primary. Thoughts continue. Sounds continue. Life continues. But there is a background peace that was always there, now gently foregrounded.

This takes no effort. In fact, effort obscures it. It is what is left when all effort ceases.

In Part III, we will explore how living from awareness transforms our relationship with the world.`,
    publishedAt: "",
  },
  {
    id: "8",

    slug: "the-nature-of-awareness-part-3",
    title: "The Nature of Awareness — Part III: Living as Awareness",
    excerpt:
      "When the search ends, life begins. Not a different life — this very life, seen with new eyes.",
    date: "20 January 2026",
    type: "series",
    seriesTitle: "The Nature of Awareness",
    seriesPart: 3,
    seriesTotalParts: 3,
    body: `To discover that you are awareness is one thing. To live as awareness is another — not because it is difficult, but because the habits of a lifetime do not dissolve overnight.

And yet, something has shifted. Once you see that you are the mirror and not the reflections, you cannot entirely unsee it.

## The World Does Not Change

Let us be honest: the external world does not rearrange itself because of your insight. Bills still arrive. Relationships still challenge. The body still aches. What changes is your relationship to all of it.

Where once there was resistance, there is space. Where once there was reactivity, there is a pause — brief, almost imperceptible — in which a different response becomes possible. Not suppression. Not detachment. Simply clarity.

## Compassion Arises Naturally

When you recognise awareness in yourself, you begin to recognise it in others. Beneath the personality, beneath the behaviour, there is the same awareness looking out through every pair of eyes. This recognition is the root of genuine compassion — not as a moral obligation, but as a natural seeing.

> "The person who has truly understood themselves has understood everyone."

## No Destination

There is no final state to achieve. Awareness is not a summit to reach but a ground to stand on. Some days, the clouds of thought are thick. Other days, they are thin. But the sky — your sky — remains.

This is the end of the series, but it is not a conclusion. It is an ongoing invitation: to meet each moment freshly, to hold your experience lightly, and to remember — again and again — that you are not what you see. You are the seeing.

And that is enough. That has always been enough.`,
    publishedAt: "",
  },
];
