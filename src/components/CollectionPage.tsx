import { Link } from "react-router-dom";
import type { Article } from "@/data/content";
import PageMeta from "@/components/PageMeta";
import FadedCoverBackground from "@/components/FadedCoverBackground";
import { Button } from "@/components/ui/button";
import PagePagination from "@/components/PagePagination";

interface CollectionPageProps {
  title: string;
  description: string;
  items: Article[];
  emblem: React.ReactNode;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}

const CollectionPage = ({
  title,
  description,
  items,
  emblem,
  isLoading = false,
  isError = false,
  onRetry,
  page,
  pageCount,
  onPageChange,
}: CollectionPageProps) => (
  <>
    <PageMeta title={title} description={description} />
    <div className="mx-auto max-w-[1440px] px-6 pt-14 md:px-12 md:pt-24 xl:px-20">
      <header className="grid border-b border-border pb-14 md:grid-cols-12 md:pb-20">
        <div className="flex items-start text-primary/75 md:col-span-2">
          {emblem}
        </div>
        <div className="mt-8 md:col-span-7 md:col-start-4 md:mt-0">
          <h1 className="font-heading text-5xl leading-none text-primary md:text-7xl">
            {title}
          </h1>
          <p className="mt-7 max-w-xl font-heading text-xl italic leading-relaxed text-foreground/70 md:text-2xl">
            {description}
          </p>
        </div>
      </header>

      <div className="divide-y divide-border">
        {isLoading ? (
          <p className="py-20 font-heading text-2xl italic text-muted-foreground">
            Gathering writings…
          </p>
        ) : isError ? (
          <div className="py-20">
            <p className="font-heading text-2xl italic text-muted-foreground">
              Unable to load writings right now.
            </p>
            {onRetry && (
              <Button
                type="button"
                variant="ghost"
                onClick={onRetry}
                className="mt-4 rounded-none border-b border-primary/50 px-0 py-2 text-xs uppercase tracking-[0.18em] text-primary hover:bg-transparent"
              >
                Try again
              </Button>
            )}
          </div>
        ) : items.length === 0 ? (
          <p className="py-20 font-heading text-2xl italic text-muted-foreground">
            New writings will appear here in time.
          </p>
        ) : null}
        {items.map((article, index) => (
          <Link
            key={article.slug}
            to={`/read/${article.slug}`}
            className="writing-row group relative grid overflow-hidden py-10 md:grid-cols-12 md:py-14"
          >
            <FadedCoverBackground article={article} />
            <div className="relative z-10 flex items-baseline gap-4 md:col-span-2">
              <span className="font-heading text-3xl italic text-primary/25">
                {String((page - 1) * 10 + index + 1).padStart(2, "0")}
              </span>
            </div>
            <article className="relative z-10 mt-5 md:col-span-6 md:col-start-4 md:mt-0">
              <h2 className="font-heading text-3xl leading-tight text-foreground transition-colors duration-500 group-hover:text-primary md:text-4xl">
                {article.title}
              </h2>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground md:text-base">
                {article.excerpt}
              </p>
            </article>
            <div className="relative z-10 mt-6 flex items-end justify-end md:col-span-2 md:col-start-11 md:mt-0">
              <span
                className="text-2xl text-primary transition-transform duration-500 group-hover:translate-x-2 group-hover:text-foreground px-4"
                aria-hidden="true"
              >
                →
              </span>
            </div>
          </Link>
        ))}
      </div>
      {!isLoading && !isError && items.length > 0 && (
        <PagePagination
          page={page}
          pageCount={pageCount}
          onPageChange={onPageChange}
        />
      )}
    </div>
  </>
);

export default CollectionPage;
