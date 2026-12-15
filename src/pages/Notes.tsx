import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PAGE_SIZE, usePagedInsights } from "@/hooks/use-writings";
import InsightsEmblem from "@/components/InsightsEmblem";
import ReaderWatermark from "@/components/ReaderWatermark";
import PageMeta from "@/components/PageMeta";
import CollectionHeader from "@/components/CollectionHeader";
import PagePagination from "@/components/PagePagination";
import { Button } from "@/components/ui/button";
import ShareWriting from "@/components/ShareWriting";
import BlogBody from "@/components/BlogBody";
import { formatTitleCase } from "@/lib/text-formatter";
import parchment from "@/assets/insights-parchment.jpg";

const plainSummary = (body: string) =>
  body
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\+\+([^+]+)\+\+/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const openingFor = (body: string) => {
  const words = plainSummary(body).split(/\s+/).filter(Boolean);
  return `${words.slice(0, 17).join(" ")}${words.length > 17 ? "…" : ""}`;
};

const Notes = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const hasExplicitPage = searchParams.has("page");
  const requestedPage = Math.max(1, Number(searchParams.get("page")) || 1);
  const requestedId = searchParams.get("insight");
  const [lookupInsightId, setLookupInsightId] = useState<string | undefined>(
    () => (!searchParams.has("page") && requestedId ? requestedId : undefined),
  );
  const pendingEdgeRef = useRef<"first" | "last" | null>(null);
  const readingPanel = useRef<HTMLDivElement>(null);

  const { data, isLoading, isError, refetch } = usePagedInsights(
    requestedPage,
    lookupInsightId,
  );

  const insightBlocks = useMemo(() => data?.items ?? [], [data?.items]);
  const totalCount = data?.totalCount ?? 0;
  const activePage = data?.pageNumber ?? requestedPage;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const matchedIndex = insightBlocks.findIndex(
    (insight) => insight.id === requestedId,
  );
  const selectedIndex = Math.max(0, matchedIndex);
  const selectedInsight = insightBlocks[selectedIndex];

  const scrollToReadingOnMobile = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const behavior: ScrollBehavior = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "auto"
      : "smooth";
    window.requestAnimationFrame(() => {
      readingPanel.current?.scrollIntoView({ behavior, block: "start" });
    });
  }, []);

  const changePage = useCallback(
    (nextPage: number, edge: "first" | "last" = "first") => {
      const clamped = Math.max(1, Math.min(nextPage, pageCount));
      pendingEdgeRef.current = edge;
      setLookupInsightId(undefined);
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        next.delete("insight");
        if (clamped === 1) next.delete("page");
        else next.set("page", String(clamped));
        return next;
      });
      scrollToReadingOnMobile();
    },
    [pageCount, scrollToReadingOnMobile, setSearchParams],
  );

  const selectInsight = useCallback(
    (index: number) => {
      const insight = insightBlocks[index];
      if (!insight) return;
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("insight", insight.id);
          if (activePage === 1) next.delete("page");
          else next.set("page", String(activePage));
          return next;
        },
        { replace: true },
      );
      scrollToReadingOnMobile();
    },
    [activePage, insightBlocks, scrollToReadingOnMobile, setSearchParams],
  );

  const goToPreviousInsight = useCallback(() => {
    if (selectedIndex > 0) {
      selectInsight(selectedIndex - 1);
    } else if (activePage > 1) {
      changePage(activePage - 1, "last");
    }
  }, [activePage, changePage, selectInsight, selectedIndex]);

  const goToNextInsight = useCallback(() => {
    if (selectedIndex < insightBlocks.length - 1) {
      selectInsight(selectedIndex + 1);
    } else if (activePage < pageCount) {
      changePage(activePage + 1, "first");
    }
  }, [
    activePage,
    changePage,
    insightBlocks.length,
    pageCount,
    selectInsight,
    selectedIndex,
  ]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowLeft") goToPreviousInsight();
      if (event.key === "ArrowRight") goToNextInsight();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [goToNextInsight, goToPreviousInsight]);

  useEffect(() => {
    if (isLoading || !data) return;

    if (
      !hasExplicitPage &&
      requestedId &&
      matchedIndex === -1 &&
      lookupInsightId !== requestedId
    ) {
      setLookupInsightId(requestedId);
      return;
    }

    if (insightBlocks.length === 0) return;

    if (pendingEdgeRef.current) {
      const targetIndex =
        pendingEdgeRef.current === "last" ? insightBlocks.length - 1 : 0;
      pendingEdgeRef.current = null;
      const target = insightBlocks[targetIndex];
      if (target) {
        setSearchParams(
          (current) => {
            const next = new URLSearchParams(current);
            next.set("insight", target.id);
            if (activePage === 1) next.delete("page");
            else next.set("page", String(activePage));
            return next;
          },
          { replace: true },
        );
      }
      return;
    }

    if ((!requestedId || matchedIndex === -1) && insightBlocks[0]) {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("insight", insightBlocks[0].id);
          if (activePage === 1) next.delete("page");
          else next.set("page", String(activePage));
          return next;
        },
        { replace: true },
      );
    }
  }, [
    activePage,
    data,
    hasExplicitPage,
    insightBlocks,
    isLoading,
    lookupInsightId,
    matchedIndex,
    requestedId,
    setSearchParams,
  ]);

  const title = useMemo(
    () =>
      selectedInsight
        ? `Insight ${selectedInsight.position} of ${totalCount}`
        : "Insights",
    [selectedInsight, totalCount],
  );

  const shareUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (activePage > 1) params.set("page", String(activePage));
    if (selectedInsight?.id) params.set("insight", selectedInsight.id);
    const query = params.toString();
    return query ? `/notes?${query}` : "/notes";
  }, [activePage, selectedInsight?.id]);

  const metaDescription = selectedInsight?.body
    ? plainSummary(selectedInsight.body).slice(0, 155)
    : "Brief illuminations for quiet contemplation.";

  const isFirstOverall = activePage <= 1 && selectedIndex === 0;
  const isLastOverall =
    activePage >= pageCount && selectedIndex >= insightBlocks.length - 1;

  return (
    <>
      <PageMeta
        title={title}
        description={metaDescription}
        canonicalPath={shareUrl}
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Insights", path: "/notes" },
        ]}
      />
      <ReaderWatermark type="note" />
      <div className="relative z-10 mx-auto max-w-[1440px] px-6 pt-12 md:px-12 md:pt-20 xl:px-20">
        <CollectionHeader
          title="Insights"
          description="Brief illuminations—small enough to carry, spacious enough to return to."
          emblem={<InsightsEmblem className="h-full w-full text-primary/75" />}
        />

        {isLoading ? (
          <p className="py-20 font-heading text-2xl italic text-muted-foreground">
            Gathering insights…
          </p>
        ) : isError ? (
          <div className="py-20">
            <p className="font-heading text-2xl italic text-muted-foreground">
              Unable to load insights right now.
            </p>
            <Button
              type="button"
              variant="ghost"
              onClick={() => void refetch()}
              className="mt-4 rounded-none border-b border-primary/50 px-0 py-2 text-xs uppercase tracking-[0.18em] text-primary hover:bg-transparent"
            >
              Try again
            </Button>
          </div>
        ) : insightBlocks.length === 0 ? (
          <p className="py-20 font-heading text-2xl italic text-muted-foreground">
            New insights will appear here in time.
          </p>
        ) : (
          <section className="relative my-10 overflow-hidden border-y border-primary/20 bg-background md:my-16">
            <img
              src={parchment}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-65 mix-blend-multiply"
            />
            <div className="relative grid min-h-[440px] lg:grid-cols-[minmax(300px,0.88fr)_minmax(0,1.7fr)]">
              <div className="flex flex-col justify-between border-b border-primary/20 px-5 py-7 lg:max-h-[78vh] lg:border-b-0 lg:border-r lg:px-8 lg:py-8">
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="mb-5 flex shrink-0 flex-wrap items-baseline justify-between gap-2">
                    <p className="text-xs uppercase tracking-[0.22em] text-primary">
                      All insights
                    </p>
                    <p className="text-xs italic text-muted-foreground">
                      Select an opening to read
                    </p>
                  </div>
                  <ol
                    className="divide-y divide-primary/15 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-2"
                    aria-label="Insight openings"
                  >
                    {insightBlocks.map((insight, index) => {
                      const isSelected = index === selectedIndex;
                      return (
                        <li key={insight.id} className="py-2.5">
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => selectInsight(index)}
                            aria-pressed={isSelected}
                            className={`min-h-11 h-auto w-full justify-start whitespace-normal rounded-none px-2 py-2 text-left font-body font-normal transition-colors hover:bg-primary/[0.04] ${
                              isSelected
                                ? "border-l-2 border-primary bg-primary/[0.05] text-primary"
                                : "border-l-2 border-transparent text-foreground/80 hover:text-primary"
                            }`}
                          >
                            <span className="grid w-full grid-cols-[32px_1fr] gap-3">
                              <span className="pt-0.5 font-heading text-sm italic text-primary/60">
                                {String(insight.position).padStart(2, "0")}
                              </span>
                              <span className="block text-sm leading-6">
                                {insight.title
                                  ? formatTitleCase(insight.title)
                                  : openingFor(insight.body)}
                              </span>
                            </span>
                          </Button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
                <PagePagination
                  page={activePage}
                  pageCount={pageCount}
                  onPageChange={(nextPage) => changePage(nextPage, "first")}
                  className="mt-4 shrink-0 border-t border-primary/15 pb-1 pt-4"
                />
              </div>

              <div
                ref={readingPanel}
                className="scroll-mt-32 px-5 py-8 sm:px-8 md:px-12 md:py-12 lg:flex lg:max-h-[78vh] lg:min-h-0 lg:flex-col lg:px-14 xl:px-20"
                aria-live="polite"
              >
                <div className="mb-8 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-primary/20 pb-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-primary">
                    {selectedInsight?.position ?? selectedIndex + 1} of{" "}
                    {totalCount}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <ShareWriting title={title} url={shareUrl} />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="min-h-11 min-w-11 rounded-none text-primary"
                      disabled={isFirstOverall}
                      onClick={goToPreviousInsight}
                      aria-label="Previous insight"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="min-h-11 min-w-11 rounded-none text-primary"
                      disabled={isLastOverall}
                      onClick={goToNextInsight}
                      aria-label="Next insight"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <article
                  key={selectedInsight?.id ?? selectedIndex}
                  className="content-enter max-w-[680px] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-3"
                >
                  {selectedInsight?.title && (
                    <h2 className="mb-6 font-heading text-2xl font-medium leading-tight text-primary sm:text-3xl md:text-4xl">
                      {formatTitleCase(selectedInsight.title)}
                    </h2>
                  )}
                  <div className="prose-reading">
                    <BlogBody
                      body={selectedInsight?.body ?? ""}
                      titleCaseHeadings
                    />
                  </div>
                </article>
              </div>
            </div>
          </section>
        )}
      </div>
    </>
  );
};
export default Notes;
