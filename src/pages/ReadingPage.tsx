import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
import { ArrowLeft, ArrowRight, Download } from "lucide-react";
import ReaderWatermark from "@/components/ReaderWatermark";
import ReadingProgress from "@/components/ReadingProgress";
import SeriesIndex from "@/components/SeriesIndex";
import PageMeta from "@/components/PageMeta";
import ShareWriting from "@/components/ShareWriting";
import { Button } from "@/components/ui/button";
import type { Article } from "@/data/content";
import { getArticleBySlug, getArticlesByType } from "@/data/content";
import { newestFirst } from "@/lib/reading";
import { useSeriesProgress } from "@/hooks/use-series-progress";
import { useArchivedWriting, useWritings } from "@/hooks/use-writings";
import BlogBody from "@/components/BlogBody";
import FadedCoverBackground from "@/components/FadedCoverBackground";
import { formatTitleCase } from "@/lib/text-formatter";
import { downloadArticleAsPdf } from "@/lib/pdf";
import { toast } from "@/hooks/use-toast";

export type ReadingArticleViewProps = {
  article: Article;
  writings: Article[];
  isPreview?: boolean;
};

export const ReadingArticleView = ({
  article,
  writings,
  isPreview = false,
}: ReadingArticleViewProps) => {
  const location = useLocation();
  const contentRef = useRef<HTMLDivElement>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const { progress, markFinished } = useSeriesProgress();

  const seriesArticles = useMemo(() => {
    if (article.type !== "series" || !article.seriesTitle) return [];
    const others = writings.filter(
      (item) =>
        item.seriesTitle === article.seriesTitle &&
        item.id !== article.id &&
        item.slug !== article.slug,
    );
    return [...others, article].sort(
      (a, b) => (a.seriesPart ?? 0) - (b.seriesPart ?? 0),
    );
  }, [article, writings]);

  useEffect(() => {
    if (
      isPreview ||
      article.type !== "series" ||
      !article.seriesTitle ||
      !article.seriesPart
    )
      return;
    const completeAtEnd = () => {
      const content = contentRef.current;
      if (!content) return;
      const rect = content.getBoundingClientRect();
      if (rect.height <= 0) return;
      if (rect.bottom + 75 <= window.innerHeight) {
        markFinished(article.seriesTitle ?? "", article.seriesPart ?? 0);
      }
    };
    window.addEventListener("scroll", completeAtEnd, { passive: true });
    window.addEventListener("resize", completeAtEnd);
    completeAtEnd();
    return () => {
      window.removeEventListener("scroll", completeAtEnd);
      window.removeEventListener("resize", completeAtEnd);
    };
  }, [article, isPreview, markFinished]);

  const currentSeriesIndex = seriesArticles.findIndex(
    (item) => item.slug === article.slug,
  );
  const seriesPrev =
    currentSeriesIndex > 0 ? seriesArticles[currentSeriesIndex - 1] : undefined;
  const seriesNext =
    currentSeriesIndex >= 0 && currentSeriesIndex < seriesArticles.length - 1
      ? seriesArticles[currentSeriesIndex + 1]
      : undefined;
  const sameType = newestFirst(getArticlesByType(writings, article.type));
  const typeIndex = sameType.findIndex((item) => item.slug === article.slug);
  const prevSameType = typeIndex > 0 ? sameType[typeIndex - 1] : undefined;
  const nextSameType =
    typeIndex >= 0 && typeIndex < sameType.length - 1
      ? sameType[typeIndex + 1]
      : undefined;
  const back =
    article.status === "archived"
      ? {
          to:
            article.type === "note"
              ? "/archive?tab=insights"
              : article.type === "series"
                ? "/archive?tab=series"
                : "/archive",
          label: "Archive",
        }
      : article.type === "article"
        ? { to: "/articles", label: "Articles" }
        : article.type === "series"
          ? { to: "/series", label: "Series" }
          : { to: "/notes", label: "Insights" };
  const prevWriting = article.type === "series" ? seriesPrev : prevSameType;
  const nextWriting = article.type === "series" ? seriesNext : nextSameType;
  const labelForWriting = (item: Article) =>
    article.type === "series" && item.seriesPart
      ? `Part ${item.seriesPart}`
      : formatTitleCase(item.title);

  const displayTitle = formatTitleCase(article.title);
  const articleDescription = (article.excerpt || article.body)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`~>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);
  const coverImage =
    article.coverImageUrl ||
    ("cover_image_url" in article
      ? ((article as Article & { cover_image_url?: string | null })
          .cover_image_url ?? undefined)
      : undefined);

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const filename = await downloadArticleAsPdf(article, contentRef.current);
      toast({
        title: "PDF downloaded",
        description: `${filename} has been downloaded.`,
      });
    } catch {
      toast({
        title: "Could not create PDF",
        description: "Please try again.",
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <>
      <PageMeta
        title={isPreview ? `Preview: ${displayTitle}` : displayTitle}
        description={articleDescription}
        canonicalPath={`/read/${article.slug}`}
        type="article"
        image={coverImage}
        publishedTime={article.published_at || undefined}
        author={article.authorName || "Sudheendra Chaitanya"}
        noIndex={isPreview}
        breadcrumbs={
          isPreview
            ? undefined
            : [
                { name: "Home", path: "/" },
                { name: back.label, path: back.to },
                { name: displayTitle, path: `/read/${article.slug}` },
              ]
        }
        jsonLd={
          isPreview
            ? null
            : {
                "@context": "https://schema.org",
                "@type": "Article",
                headline: displayTitle,
                description: articleDescription,
                author: {
                  "@type": "Person",
                  name: article.authorName || "Sudheendra Chaitanya",
                },
                ...(article.published_at
                  ? { datePublished: article.published_at }
                  : {}),
                ...(coverImage ? { image: coverImage } : {}),
                publisher: {
                  "@type": "Organization",
                  name: "I Am The World",
                },
              }
        }
      />
      <ReadingProgress key={article.slug} targetRef={contentRef} />
      <ReaderWatermark type={article.type} />
      <article className="relative z-10 mx-auto max-w-[1440px] px-6 md:px-12 xl:px-20">
        <header className="relative grid overflow-hidden border-b border-border py-10 md:grid-cols-12 md:py-14">
          <div className="print:hidden">
            <FadedCoverBackground article={article} />
          </div>
          <div className="relative z-10 md:col-span-8 md:col-start-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <h1 className="max-w-4xl font-heading text-3xl font-medium leading-[1.12] text-primary sm:text-4xl md:text-5xl lg:text-6xl">
                {displayTitle}
              </h1>
              <div className="flex shrink-0 items-center gap-1 self-start print:hidden">
                {!isPreview && article.status !== "draft" && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={downloadingPdf}
                    onClick={() => void handleDownloadPdf()}
                    aria-label={`Download ${displayTitle} as PDF`}
                    title="Download as PDF"
                    className="h-11 gap-1.5 rounded-full px-3 text-xs uppercase tracking-[0.14em] text-primary hover:bg-primary/10 hover:text-primary"
                  >
                    <Download className="h-[17px] w-[17px]" strokeWidth={1.6} />
                    <span>{downloadingPdf ? "Saving…" : "PDF"}</span>
                  </Button>
                )}
                <ShareWriting
                  title={displayTitle}
                  url={`${location.pathname}${location.search}`}
                />
              </div>
            </div>
            <p className="mt-4 hidden text-xs uppercase tracking-[0.2em] text-muted-foreground print:block">
              I Am The World · {article.authorName || "Sudheendra Chaitanya"}
              {article.date ? ` · ${article.date}` : ""}
            </p>
            {article.status === "archived" && (
              <p className="mt-3 text-xs uppercase tracking-[0.22em] text-muted-foreground">
                Archived
              </p>
            )}
            {article.type === "series" && article.seriesPart && (
              <p className="mt-5 font-heading text-lg text-foreground">
                Part {article.seriesPart} of {article.seriesTotalParts}
              </p>
            )}
          </div>
        </header>

        {seriesArticles.length > 0 && (
          <details className="border-b border-border py-5 md:hidden print:hidden">
            <summary className="min-h-11 cursor-pointer py-3 text-xs uppercase tracking-[0.18em] text-primary">
              In this series
            </summary>
            <div className="pt-4">
              <SeriesIndex
                parts={seriesArticles}
                currentSlug={article.slug}
                completedPart={progress[article.seriesTitle ?? ""] ?? 0}
              />
            </div>
          </details>
        )}

        <div className="grid py-6 md:grid-cols-12 md:py-8">
          <aside className="hidden md:col-span-2 md:block print:hidden">
            {seriesArticles.length > 0 ? (
              <nav
                aria-label="Parts in this series"
                className="sticky top-32 border-t border-primary/30 pt-4"
              >
                <p className="mb-5 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                  In this series
                </p>
                <SeriesIndex
                  parts={seriesArticles}
                  currentSlug={article.slug}
                  completedPart={progress[article.seriesTitle ?? ""] ?? 0}
                />
              </nav>
            ) : (
              <div className="sticky top-32 border-t border-primary/30 pt-4 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                Read slowly
                <br />
                Return often
              </div>
            )}
          </aside>
          <div
            ref={contentRef}
            className="prose-reading md:col-span-7 md:col-start-4 md:mx-0"
          >
            <BlogBody body={article.body} titleCaseHeadings />
          </div>
        </div>

        <div className="mx-auto max-w-[820px] border-t border-border pt-10 text-center print:hidden">
          <span
            aria-hidden="true"
            className="font-heading text-2xl text-primary"
          >
            ❦
          </span>
          <nav
            aria-label="Reading navigation"
            className="mt-6 flex items-center justify-between gap-4 border-b border-border/70 pb-6"
          >
            {prevWriting ? (
              <Button
                type="button"
                variant="ghost"
                asChild
                className="h-auto min-h-11 max-w-[46%] justify-start gap-2.5 rounded-none px-2 py-2 text-left text-primary hover:bg-primary/5 hover:text-primary"
              >
                <Link to={`/read/${prevWriting.slug}`}>
                  <ArrowLeft className="h-4 w-4 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-xs uppercase tracking-[0.18em]">
                      Previous
                    </span>
                    <span className="mt-0.5 block truncate font-heading text-base font-normal text-foreground/80">
                      {labelForWriting(prevWriting)}
                    </span>
                  </span>
                </Link>
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                disabled
                className="h-auto min-h-11 gap-2 rounded-none px-2 py-2 text-xs uppercase tracking-[0.18em] text-primary"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>Previous</span>
              </Button>
            )}

            {nextWriting ? (
              <Button
                type="button"
                variant="ghost"
                asChild
                className="ml-auto h-auto min-h-11 max-w-[46%] justify-end gap-2.5 rounded-none px-2 py-2 text-right text-primary hover:bg-primary/5 hover:text-primary"
              >
                <Link to={`/read/${nextWriting.slug}`}>
                  <span className="min-w-0">
                    <span className="block text-xs uppercase tracking-[0.18em]">
                      Next
                    </span>
                    <span className="mt-0.5 block truncate font-heading text-base font-normal text-foreground/80">
                      {labelForWriting(nextWriting)}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                disabled
                className="ml-auto h-auto min-h-11 gap-2 rounded-none px-2 py-2 text-xs uppercase tracking-[0.18em] text-primary"
              >
                <span>Next</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Button>
            )}
          </nav>
        </div>
        <div className="mx-auto mb-2 mt-5 max-w-[820px] text-center print:hidden">
          <Link
            to={back.to}
            className="inline-block min-h-11 py-3 text-sm text-primary"
          >
            ← Back to {back.label}
          </Link>
        </div>
      </article>
    </>
  );
};

const ReadingPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const { data: writings = [], isLoading, isError, refetch } = useWritings();
  const publishedArticle = getArticleBySlug(writings, slug ?? "");
  const archivedQuery = useArchivedWriting(
    slug,
    Boolean(slug) && !isLoading && !publishedArticle,
  );
  const article = publishedArticle ?? archivedQuery.data?.article;
  const contextWritings = publishedArticle
    ? writings
    : archivedQuery.data?.siblings ?? [];

  if (isLoading || (!publishedArticle && archivedQuery.isLoading)) {
    return (
      <>
        <PageMeta title="Opening reading" />
        <div className="py-24 text-center">
          <p className="font-heading text-2xl italic text-muted-foreground">
            Opening the reading…
          </p>
        </div>
      </>
    );
  }

  if (isError || (!publishedArticle && archivedQuery.isError)) {
    return (
      <>
        <PageMeta title="Unable to load writing" />
        <div className="py-24 text-center">
          <p className="font-heading text-2xl italic text-muted-foreground">
            Unable to load this writing right now.
          </p>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              void refetch();
              if (!publishedArticle) void archivedQuery.refetch();
            }}
            className="mt-6 rounded-none border-b border-primary/50 px-0 py-2 text-xs uppercase tracking-[0.18em] text-primary hover:bg-transparent"
          >
            Try again
          </Button>
        </div>
      </>
    );
  }

  if (!article) {
    return (
      <>
        <PageMeta title="Writing not found" />
        <div className="py-20 text-center">
          <p className="font-heading text-2xl text-muted-foreground">
            This writing could not be found.
          </p>
          <Link
            to="/"
            className="mt-6 inline-block min-h-11 py-3 text-sm text-primary"
          >
            Return home →
          </Link>
        </div>
      </>
    );
  }

  return <ReadingArticleView article={article} writings={contextWritings} />;
};
export default ReadingPage;
