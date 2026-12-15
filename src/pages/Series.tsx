import { useCallback, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import PageMeta from "@/components/PageMeta";
import CollectionHeader from "@/components/CollectionHeader";
import { useSeriesProgress } from "@/hooks/use-series-progress";
import { PAGE_SIZE, usePagedSeries } from "@/hooks/use-writings";
import { Button } from "@/components/ui/button";
import PagePagination from "@/components/PagePagination";
import { formatTitleCase } from "@/lib/text-formatter";
import lotus from "@/assets/lotus.png";
import { truncateWords } from "@/lib/reading";

const Series = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const { data, isLoading, isError, refetch } = usePagedSeries(page);
  const groups = data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil((data?.totalCount ?? 0) / PAGE_SIZE));
  const { progress } = useSeriesProgress();

  const changePage = useCallback(
    (nextPage: number) => {
      setSearchParams((current) => {
        const next = new URLSearchParams(current);
        if (nextPage === 1) next.delete("page");
        else next.set("page", String(nextPage));
        return next;
      });
      const behavior: ScrollBehavior = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches
        ? "auto"
        : "smooth";
      window.scrollTo({ top: 0, left: 0, behavior });
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (!isLoading && page > pageCount) changePage(pageCount);
  }, [changePage, isLoading, page, pageCount]);

  return (
    <>
      <PageMeta
        title="Series"
        description="Ideas given the room to deepen, one part at a time."
        canonicalPath={`/series${page > 1 ? `?page=${page}` : ""}`}
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Series", path: "/series" },
        ]}
      />
      <div className="mx-auto max-w-[1440px] px-6 pt-12 md:px-12 md:pt-20 xl:px-20">
        <CollectionHeader
          title="Series"
          description="Ideas given the room to deepen, one part at a time."
          emblem={
            <img
              src={lotus}
              alt=""
              className="h-full w-full object-contain object-center opacity-80"
            />
          }
        />
        <div className="divide-y divide-border">
          {isLoading ? (
            <p className="py-20 font-heading text-2xl italic text-muted-foreground">
              Gathering series…
            </p>
          ) : isError ? (
            <div className="py-20">
              <p className="font-heading text-2xl italic text-muted-foreground">
                Unable to load series right now.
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
          ) : groups.length === 0 ? (
            <p className="py-20 font-heading text-2xl italic text-muted-foreground">
              New series will appear here in time.
            </p>
          ) : null}
          {groups.map((group) => {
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
                        : completed > 0
                          ? `Continue with Part ${target.seriesPart}`
                          : `Begin with Part ${target.seriesPart}`}{" "}
                      →
                    </Link>
                  )}
                </div>
                <div className="mt-10 divide-y divide-border md:col-span-7 md:col-start-6 md:mt-0">
                  {group.articles.map((article) => (
                    <Link
                      key={article.slug}
                      to={`/read/${article.slug}`}
                      className="group grid grid-cols-[52px_1fr] py-6 first:pt-0"
                    >
                      <span className="font-heading text-2xl italic text-primary/50">
                        {String(article.seriesPart).padStart(2, "0")}
                      </span>
                      <div>
                        {/* <h3 className="font-heading text-2xl leading-snug text-primary transition-colors duration-500 group-hover:text-foreground">
                          Part {String(article.seriesPart).padStart(2, "0")}
                        </h3> */}
                        <p className="inline-block border-b border-primary/50 pb-1 text-xs uppercase tracking-[0.16em] text-primary">
                          {truncateWords(article.body, 5)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
        {!isLoading && !isError && groups.length > 0 && (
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
export default Series;
