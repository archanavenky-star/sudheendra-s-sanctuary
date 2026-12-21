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
import PagePagination from "@/components/PagePagination";
import { Button } from "@/components/ui/button";
import ShareWriting from "@/components/ShareWriting";
import BlogBody from "@/components/BlogBody";
import { formatTitleCase } from "@/lib/text-formatter";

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
  const insightsListBarRef = useRef<HTMLDivElement>(null);
  const openingsListRef = useRef<HTMLOListElement>(null);
  const readingPanel = useRef<HTMLDivElement>(null);
  const [stickyListHeight, setStickyListHeight] = useState(0);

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

  useEffect(() => {
    const bar = insightsListBarRef.current;
    if (!bar) return;

    const updateHeight = () => {
      setStickyListHeight(Math.round(bar.getBoundingClientRect().height));
    };

    updateHeight();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(bar);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateHeight);
    return () => window.removeEventListener("resize", updateHeight);
  }, [insightBlocks.length]);

  useEffect(() => {
    const list = openingsListRef.current;
    if (!list) return;

    const activeButton = list.querySelector<HTMLElement>(
      '[aria-pressed="true"]',
    );
    const activeItem = activeButton?.closest("li") ?? activeButton;
    if (!activeItem) return;

    const behavior: ScrollBehavior = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "auto"
      : "smooth";

    const listRect = list.getBoundingClientRect();
    const itemRect = activeItem.getBoundingClientRect();

    // Vertical scroll keeping active item in view (desktop list)
    if (list.scrollHeight > list.clientHeight) {
      let nextScrollTop = list.scrollTop;
      if (itemRect.top < listRect.top) {
        nextScrollTop -= listRect.top - itemRect.top;
      } else if (itemRect.bottom > listRect.bottom) {
        nextScrollTop += itemRect.bottom - listRect.bottom;
      } else {
        nextScrollTop = list.scrollTop;
      }
      if (nextScrollTop !== list.scrollTop) {
        if (typeof list.scrollTo === "function") {
          list.scrollTo({ top: nextScrollTop, behavior });
        } else {
          list.scrollTop = nextScrollTop;
        }
      }
    }

    // Horizontal scroll keeping active item in view (mobile list)
    if (list.scrollWidth > list.clientWidth) {
      let nextScrollLeft = list.scrollLeft;
      if (itemRect.left < listRect.left) {
        nextScrollLeft -= listRect.left - itemRect.left;
      } else if (itemRect.right > listRect.right) {
        nextScrollLeft += itemRect.right - listRect.right;
      }
      if (nextScrollLeft !== list.scrollLeft) {
        if (typeof list.scrollTo === "function") {
          list.scrollTo({ left: nextScrollLeft, behavior });
        } else {
          list.scrollLeft = nextScrollLeft;
        }
      }
    }
  }, [selectedInsight?.id, selectedIndex]);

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
          <section
            className="relative my-10 border-y border-primary/20 md:my-16"
            style={
              {
                "--insights-list-height": `${stickyListHeight}px`,
              } as CSSProperties
            }
          >
            <div className="relative grid min-h-[760px] lg:grid-cols-[minmax(320px,0.9fr)_minmax(0,1.7fr)]">
              <div
                ref={insightsListBarRef}
                className="insights-manuscript-bound sticky top-[calc(var(--site-header-offset,0px))] z-30 min-w-0 border-b border-primary/20 bg-background/95 px-4 py-3 backdrop-blur-sm transition-[top] duration-300 scroll-mt-32 lg:static lg:flex lg:max-h-[78vh] lg:min-h-0 lg:flex-col lg:border-b-0 lg:bg-transparent lg:px-8 lg:py-12 lg:backdrop-blur-none"
              >
                <div className="relative z-10 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
                  <div className="mb-5 hidden shrink-0 border-b border-primary/25 pb-6 lg:block">
                    <div
                      aria-hidden="true"
                      className="manuscript-ornament mb-5"
                    >
                      <span>✧</span>
                    </div>
                    <p className="text-center text-xs uppercase tracking-[0.25em] text-primary">
                      All insights
                    </p>
                    <p className="mt-3 text-center text-xs italic text-foreground/70">
                      Select an opening to read
                    </p>
                  </div>
                  <ol
                    ref={openingsListRef}
                    className="flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-mt-32 lg:block lg:min-h-0 lg:flex-1 lg:divide-y lg:divide-primary/15 lg:overflow-x-visible lg:overflow-y-auto lg:pr-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                    aria-label="Insight openings"
                  >
                    {insightBlocks.map((insight, index) => {
                      const isSelected = index === selectedIndex;
                      return (
                        <li
                          key={insight.id}
                          className="w-[215px] shrink-0 snap-start py-0 lg:w-auto lg:py-2"
                        >
                          <Button
                            type="button"
                            variant="ghost"
                            onClick={() => selectInsight(index)}
                            aria-pressed={isSelected}
                            className={`manuscript-opening min-h-11 h-full w-full justify-start whitespace-normal rounded-none border-b-2 px-3 py-2.5 text-left font-body font-normal hover:bg-primary/5 lg:h-auto lg:border-b-0 lg:border-l-2 lg:py-4 ${isSelected ? "border-primary bg-primary/[0.065] text-primary" : "border-transparent text-foreground/80 hover:text-primary"}`}
                          >
                            <span className="grid w-full grid-cols-[24px_1fr] gap-2 lg:grid-cols-[26px_1fr]">
                              <span className="pt-0.5 font-heading text-sm italic text-primary/65 lg:text-base">
                                {String(index + 1).padStart(2, "0")}
                              </span>
                              <span className="line-clamp-2 block text-xs leading-5 lg:line-clamp-none lg:text-sm lg:leading-7">
                                {openingFor(insight.body)}
                              </span>
                            </span>
                          </Button>
                        </li>
                      );
                    })}
                  </ol>
                  <div
                    aria-hidden="true"
                    className="manuscript-ornament mt-7 hidden shrink-0 lg:flex"
                  >
                    <span>✧</span>
                  </div>
                </div>
              </div>

              <div
                ref={readingPanel}
                className="min-w-0 scroll-mt-[calc(var(--site-header-offset,0px)+var(--insights-list-height,0px))] px-5 pb-8 pt-0 sm:px-8 md:px-12 lg:flex lg:max-h-[78vh] lg:min-h-0 lg:flex-col lg:scroll-mt-32 lg:px-14 lg:py-12 xl:px-20"
                aria-live="polite"
              >
                <div className="sticky top-[calc(var(--site-header-offset,0px)+var(--insights-list-height,0px))] z-20 -mx-5 mb-8 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-primary/20 bg-background/95 px-5 py-3 pb-4 backdrop-blur-sm transition-[top] duration-300 sm:-mx-8 sm:px-8 md:-mx-12 md:px-12 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:py-0 lg:pb-4 lg:backdrop-blur-none">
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
