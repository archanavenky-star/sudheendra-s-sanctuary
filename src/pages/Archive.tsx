import { useCallback, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Archive as ArchiveIcon } from "lucide-react";
import CollectionHeader from "@/components/CollectionHeader";
import FadedCoverBackground from "@/components/FadedCoverBackground";
import PageMeta from "@/components/PageMeta";
import PagePagination from "@/components/PagePagination";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Article } from "@/data/content";
import { useSeriesProgress } from "@/hooks/use-series-progress";
import {
  PAGE_SIZE,
  useArchivedCounts,
  usePagedArchivedArticles,
  usePagedArchivedSeries,
} from "@/hooks/use-writings";
import { truncateWords } from "@/lib/reading";
import { formatTitleCase } from "@/lib/text-formatter";

type ArchiveTab = "articles" | "insights" | "series";

const TAB_CONFIG: Record<
  ArchiveTab,
  { label: string; type: Article["type"]; emptyLabel: string }
> = {
  articles: {
    label: "Articles",
    type: "article",
    emptyLabel: "No archived articles yet.",
  },
  insights: {
    label: "Insights",
    type: "note",
    emptyLabel: "No archived insights yet.",
  },
  series: {
    label: "Series",
    type: "series",
    emptyLabel: "No archived series yet.",
  },
};

const parseTab = (value: string | null): ArchiveTab => {
  if (value === "insights" || value === "series") return value;
  return "articles";
};

const Archive = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = parseTab(searchParams.get("tab"));
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const { data: counts } = useArchivedCounts();
  const articlesQuery = usePagedArchivedArticles(
    "article",
    page,
    activeTab === "articles",
  );
  const insightsQuery = usePagedArchivedArticles(
    "note",
    page,
    activeTab === "insights",
  );
  const seriesQuery = usePagedArchivedSeries(page, activeTab === "series");
  const { progress } = useSeriesProgress();

  const activeQuery =
    activeTab === "articles"
      ? articlesQuery
      : activeTab === "insights"
        ? insightsQuery
        : seriesQuery;

  const totalCount = activeQuery.data?.totalCount ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const updateTabAndPage = useCallback(
    (nextTab: ArchiveTab, nextPage: number, shouldScroll = true) => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        if (nextTab === "articles") next.delete("tab");
        else next.set("tab", nextTab);
        if (nextPage <= 1) next.delete("page");
        else next.set("page", String(nextPage));
        return next;
      });
      if (shouldScroll) {
        const behavior: ScrollBehavior = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches
          ? "auto"
          : "smooth";
        window.scrollTo({ top: 0, left: 0, behavior });
      }
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (!activeQuery.isLoading && page > pageCount) {
      updateTabAndPage(activeTab, pageCount, false);
    }
  }, [activeQuery.isLoading, activeTab, page, pageCount, updateTabAndPage]);

  const changeTab = (nextTab: ArchiveTab) => {
    if (nextTab === activeTab) return;
    updateTabAndPage(nextTab, 1);
  };

  const changePage = (nextPage: number) => {
    updateTabAndPage(activeTab, nextPage);
  };

  const articleItems =
    activeTab === "articles"
      ? (articlesQuery.data?.items ?? [])
      : activeTab === "insights"
        ? (insightsQuery.data?.items ?? [])
        : [];
  const seriesGroups =
    activeTab === "series" ? (seriesQuery.data?.items ?? []) : [];

  const hasItems =
    activeTab === "series" ? seriesGroups.length > 0 : articleItems.length > 0;

  return (
    <>
      <PageMeta
        title="Archive"
        description="Archived articles, insights, and series preserved for quiet reading."
        canonicalPath={`/archive${activeTab !== "articles" ? `?tab=${activeTab}` : ""}`}
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Archive", path: "/archive" },
        ]}
      />
      <div className="mx-auto max-w-[1440px] px-6 pt-12 md:px-12 md:pt-20 xl:px-20">
        <CollectionHeader
          title="Archive"
          description="Archived articles, insights, and series preserved for quiet reading."
          emblem={
            <ArchiveIcon
              aria-hidden="true"
              className="h-full w-full stroke-[1.5] p-3 text-primary"
            />
          }
        />

        <Tabs
          value={activeTab}
          onValueChange={(value) => changeTab(value as ArchiveTab)}
          className="pt-8"
        >
          <TabsList className="h-auto flex-wrap justify-start">
            {(Object.keys(TAB_CONFIG) as ArchiveTab[]).map((tabKey) => {
              const config = TAB_CONFIG[tabKey];
              const tabCount = counts?.[config.type];
              return (
                <TabsTrigger
                  key={tabKey}
                  value={tabKey}
                  className="gap-2 px-4 py-2"
                >
                  <span>{config.label}</span>
                  {tabCount !== undefined && (
                    <span className="text-xs text-muted-foreground">
                      ({tabCount})
                    </span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <div className="divide-y divide-border">
          {activeQuery.isLoading ? (
            <p className="py-20 font-heading text-2xl italic text-muted-foreground">
              Gathering archived writings…
            </p>
          ) : activeQuery.isError ? (
            <div className="py-20">
              <p className="font-heading text-2xl italic text-muted-foreground">
                Unable to load archived writings right now.
              </p>
              <Button
                type="button"
                variant="ghost"
                onClick={() => void activeQuery.refetch()}
                className="mt-4 rounded-none border-b border-primary/50 px-0 py-2 text-xs uppercase tracking-[0.18em] text-primary hover:bg-transparent"
              >
                Try again
              </Button>
            </div>
          ) : !hasItems ? (
            <p className="py-20 font-heading text-2xl italic text-muted-foreground">
              {TAB_CONFIG[activeTab].emptyLabel}
            </p>
          ) : activeTab === "series" ? (
            seriesGroups.map((group) => {
              const completed = progress[group.title] ?? 0;
              const target =
                group.articles.find(
                  (part) => (part.seriesPart ?? 0) > completed,
                ) ?? group.articles[group.articles.length - 1];
              const allFinished = completed >= group.articles.length;
              return (
                <section
                  key={group.title}
                  className="grid py-12 md:grid-cols-12 md:py-20"
                >
                  <div className="md:col-span-4">
                    <h2 className="max-w-xs font-heading text-3xl leading-tight text-primary md:text-4xl">
                      {formatTitleCase(group.title)}
                    </h2>
                    {target && (
                      <Link
                        to={`/read/${target.slug}`}
                        className="mt-6 inline-block border-b border-primary/50 pb-1 text-xs uppercase tracking-[0.16em] text-primary"
                      >
                        {allFinished
                          ? "Read again"
                          : completed > 0 && target.seriesPart
                            ? `Continue with Part ${target.seriesPart}`
                            : target.seriesPart
                              ? `Begin with Part ${target.seriesPart}`
                              : "Read series"}{" "}
                        →
                      </Link>
                    )}
                  </div>
                  <div className="mt-10 divide-y divide-border md:col-span-7 md:col-start-6 md:mt-0">
                    {group.articles.map((article, partIdx) => (
                      <Link
                        key={article.slug}
                        to={`/read/${article.slug}`}
                        className="group grid grid-cols-[52px_1fr] py-6 first:pt-0"
                      >
                        <span className="font-heading text-2xl italic text-primary/50">
                          {String(article.seriesPart ?? partIdx + 1).padStart(
                            2,
                            "0",
                          )}
                        </span>
                        <div>
                          <p className="inline-block border-b border-primary/50 pb-1 text-xs uppercase tracking-[0.16em] text-primary">
                            {truncateWords(
                              article.body || article.excerpt || article.title,
                              5,
                            )}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })
          ) : (
            articleItems.map((article, index) => (
              <Link
                key={article.slug}
                to={`/read/${article.slug}`}
                className="writing-row group relative grid overflow-hidden py-10 md:grid-cols-12 md:py-14"
              >
                <FadedCoverBackground article={article} />
                <div className="relative z-10 flex items-baseline gap-4 md:col-span-2">
                  <span className="font-heading text-3xl italic text-primary/25">
                    {String((page - 1) * PAGE_SIZE + index + 1).padStart(
                      2,
                      "0",
                    )}
                  </span>
                </div>
                <article className="relative z-10 mt-5 md:col-span-8 md:col-start-4 md:mt-0">
                  <h2 className="font-heading text-3xl leading-tight text-foreground transition-colors duration-500 group-hover:text-primary md:text-4xl">
                    {formatTitleCase(article.title)}
                  </h2>
                  <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground md:text-base">
                    {article.excerpt || truncateWords(article.body, 36)}
                  </p>
                  <span className="mt-5 inline-block border-b border-primary/45 pb-0.5 text-xs uppercase tracking-[0.18em] text-primary transition-colors duration-300 group-hover:border-foreground group-hover:text-foreground">
                    Read more...
                  </span>
                </article>
              </Link>
            ))
          )}
        </div>

        {!activeQuery.isLoading && !activeQuery.isError && hasItems && (
          <PagePagination
            page={page}
            pageCount={pageCount}
            onPageChange={changePage}
          />
        )}
      </div>
    </>
  );
};

export default Archive;
