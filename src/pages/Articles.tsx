import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import bodhi from "@/assets/bodhi-leaf.png";
import { PAGE_SIZE, usePagedArticles } from "@/hooks/use-writings";
import CollectionPage from "@/components/CollectionPage";

const Articles = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const { data, isLoading, isError, refetch } = usePagedArticles(
    "article",
    page,
  );
  const items = data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil((data?.totalCount ?? 0) / PAGE_SIZE));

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
    <CollectionPage
      title="Articles"
      description="Standalone enquiries into life, awareness, and the ground beneath experience."
      items={items}
      emblem={
        <img
          src={bodhi}
          alt=""
          className="h-full w-full object-contain object-center opacity-80"
        />
      }
      isLoading={isLoading}
      isError={isError}
      onRetry={() => void refetch()}
      page={page}
      pageCount={pageCount}
      onPageChange={changePage}
    />
  );
};
export default Articles;
