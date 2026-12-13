import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { PAGE_SIZE, usePagedInsights } from "@/hooks/use-writings";
import InsightsEmblem from "@/components/InsightsEmblem";
import ReaderWatermark from "@/components/ReaderWatermark";
import PageMeta from "@/components/PageMeta";
import CollectionHeader from "@/components/CollectionHeader";
import { Button } from "@/components/ui/button";
import ShareWriting from "@/components/ShareWriting";
import BlogBody from "@/components/BlogBody";
import { formatTitleCase } from "@/lib/text-formatter";
import parchment from "@/assets/insights-parchment.jpg";

const openingFor = (body: string) => {
  const plain = body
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
  const words = plain.split(/\s+/).filter(Boolean);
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
  const sectionPlaceholderRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const listScrollRef = useRef<HTMLOListElement>(null);
  const articleScrollRef = useRef<HTMLElement>(null);
  const [stickyMetrics, setStickyMetrics] = useState<{
    phase: "top" | "fixed" | "bottom";
    stickyTop: number;
    left: number;
    width: number;
    sectionHeight: number;
    extraScroll: number;
  } | null>(null);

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
    },
    [pageCount, setSearchParams],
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
    },
    [activePage, insightBlocks, setSearchParams],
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

  const isFirstOverall = activePage <= 1 && selectedIndex === 0;
  const isLastOverall =
    activePage >= pageCount && selectedIndex >= insightBlocks.length - 1;

  useEffect(() => {
    const syncStickySection = () => {
      const placeholder = sectionPlaceholderRef.current;
      const section = sectionRef.current;
      const listEl = listScrollRef.current;
      const articleEl = articleScrollRef.current;

      if (!placeholder || !section || window.innerWidth < 1024) {
        setStickyMetrics((prev) => (prev === null ? prev : null));
        return;
      }

      const placeholderRect = placeholder.getBoundingClientRect();
      if (placeholderRect.width <= 0) {
        setStickyMetrics((prev) => (prev === null ? prev : null));
        return;
      }

      const siteHeader = document.querySelector("header");
      const headerBottom = siteHeader?.getBoundingClientRect().bottom ?? 0;
      const stickyTop = Math.max(0, Math.round(headerBottom)) + 16;
      const sectionHeight = Math.max(440, window.innerHeight - stickyTop - 24);

      const listMax = listEl
        ? Math.max(0, listEl.scrollHeight - listEl.clientHeight)
        : 0;
      const articleMax = articleEl
        ? Math.max(0, articleEl.scrollHeight - articleEl.clientHeight)
        : 0;
      const extraScroll = Math.max(listMax, articleMax);
      const scrollOffset = stickyTop - placeholderRect.top;

      let phase: "top" | "fixed" | "bottom" = "top";
      if (extraScroll > 0 && scrollOffset > 0) {
        phase = scrollOffset < extraScroll ? "fixed" : "bottom";
      }

      if (listEl) {
        listEl.scrollTop =
          phase === "top"
            ? 0
            : phase === "bottom"
              ? listMax
              : Math.min(scrollOffset, listMax);
      }
      if (articleEl) {
        articleEl.scrollTop =
          phase === "top"
            ? 0
            : phase === "bottom"
              ? articleMax
              : Math.min(scrollOffset, articleMax);
      }

      const nextLeft = Math.round(placeholderRect.left);
      const nextWidth = Math.round(placeholderRect.width);

      setStickyMetrics((prev) => {
        if (
          prev &&
          prev.phase === phase &&
          prev.stickyTop === stickyTop &&
          prev.left === nextLeft &&
          prev.width === nextWidth &&
          prev.sectionHeight === sectionHeight &&
          prev.extraScroll === extraScroll
        ) {
          return prev;
        }
        return {
          phase,
          stickyTop,
          left: nextLeft,
          width: nextWidth,
          sectionHeight,
          extraScroll,
        };
      });
    };

    const rafId = window.requestAnimationFrame(syncStickySection);
    window.addEventListener("scroll", syncStickySection, { passive: true });
    window.addEventListener("resize", syncStickySection);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", syncStickySection);
      window.removeEventListener("resize", syncStickySection);
    };
  }, [insightBlocks.length, isLoading, selectedInsight?.id]);

  const sectionStyle: CSSProperties | undefined = stickyMetrics
    ? stickyMetrics.phase === "fixed"
      ? {
          position: "fixed",
          top: stickyMetrics.stickyTop,
          left: stickyMetrics.left,
          width: stickyMetrics.width,
          height: stickyMetrics.sectionHeight,
          zIndex: 20,
        }
      : stickyMetrics.phase === "bottom"
        ? {
            position: "relative",
            top: stickyMetrics.extraScroll,
            height: stickyMetrics.sectionHeight,
          }
        : {
            position: "relative",
            height: stickyMetrics.sectionHeight,
          }
    : undefined;

  return (
    <>
      <PageMeta
        title={title}
        description={
          selectedInsight?.body.slice(0, 155) ??
          "Brief illuminations for quiet contemplation."
        }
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
          <div
            ref={sectionPlaceholderRef}
            className="relative my-10 md:my-16"
            style={
              stickyMetrics
                ? {
                    minHeight:
                      stickyMetrics.sectionHeight + stickyMetrics.extraScroll,
                  }
                : undefined
            }
          >
            <section
              ref={sectionRef}
              style={sectionStyle}
              className="relative overflow-hidden border-y border-primary/20 bg-background"
            >
              <img
                src={parchment}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 h-full w-full object-fill opacity-65 mix-blend-multiply"
              />
              <div className="relative grid min-h-[440px] lg:h-full lg:min-h-0 lg:grid-cols-[minmax(320px,0.9fr)_minmax(0,1.7fr)]">
                <div className="flex flex-col justify-between border-b border-primary/20 px-5 py-7 lg:min-h-0 lg:border-b-0 lg:border-r lg:px-8 lg:py-8">
                  <div className="flex min-h-0 flex-1 flex-col">
                    <div className="mb-6 flex shrink-0 items-baseline justify-between gap-4">
                      <p className="text-xs uppercase tracking-[0.22em] text-primary">
                        All insights
                      </p>
                      <p className="text-xs italic text-muted-foreground">
                        Select an opening to read
                      </p>
                    </div>
                    <ol
                      ref={listScrollRef}
                      className="divide-y divide-primary/15 lg:min-h-0 lg:flex-1 lg:overflow-hidden"
                      aria-label="Insight openings"
                    >
                      {insightBlocks.map((insight, index) => {
                        const isSelected = index === selectedIndex;
                        return (
                          <li key={insight.id} className="py-3">
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => selectInsight(index)}
                              aria-pressed={isSelected}
                              className={`min-h-11 h-auto w-full justify-start whitespace-normal rounded-none px-0 py-1 text-left font-body font-normal hover:bg-transparent ${
                                isSelected
                                  ? "text-primary"
                                  : "text-foreground/75 hover:text-primary"
                              }`}
                            >
                              <span className="grid w-full grid-cols-[32px_1fr] gap-3">
                                <span className="pt-0.5 font-heading text-sm italic text-primary/55">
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
                </div>

                <div
                  ref={readingPanel}
                  className="scroll-mt-28 px-6 py-10 md:px-12 md:py-12 lg:flex lg:min-h-0 lg:flex-col lg:px-16 xl:px-24"
                  aria-live="polite"
                >
                  <div className="mb-9 flex shrink-0 items-center justify-between border-b border-primary/20 pb-5">
                    <p className="text-xs uppercase tracking-[0.2em] text-primary">
                      {selectedInsight?.position ?? selectedIndex + 1} of{" "}
                      {totalCount}
                    </p>
                    <div className="flex gap-2">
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
                    ref={articleScrollRef}
                    key={selectedInsight?.id ?? selectedIndex}
                    className="content-enter max-w-[680px] lg:min-h-0 lg:flex-1 lg:overflow-hidden"
                  >
                    {selectedInsight?.title && (
                      <h2 className="mb-6 font-heading text-3xl font-medium leading-tight text-primary md:text-4xl">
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
          </div>
        )}
      </div>
    </>
  );
};
export default Notes;
