import { Link } from "react-router-dom";
import type { Article } from "@/data/content";
import PageMeta from "@/components/PageMeta";
import FadedCoverBackground from "@/components/FadedCoverBackground";
import CollectionHeader from "@/components/CollectionHeader";
import { Button } from "@/components/ui/button";
import PagePagination from "@/components/PagePagination";
import { formatTitleCase } from "@/lib/text-formatter";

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
    <PageMeta
      title={title}
      description={description}
      canonicalPath={`/${title.toLowerCase()}${page > 1 ? `?page=${page}` : ""}`}
      breadcrumbs={[
        { name: "Home", path: "/" },
        { name: title, path: `/${title.toLowerCase()}` },
      ]}
    />
    <div className="mx-auto max-w-[1440px] px-6 pt-12 md:px-12 md:pt-20 xl:px-20">
      <CollectionHeader
        title={title}
        description={description}
        emblem={emblem}
      />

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
            <article className="relative z-10 mt-5 md:col-span-8 md:col-start-4 md:mt-0">
              <h2 className="font-heading text-3xl leading-tight text-foreground transition-colors duration-500 group-hover:text-primary md:text-4xl">
                {formatTitleCase(article.title)}
              </h2>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground md:text-base">
                {article.excerpt}
              </p>
              <span className="mt-5 inline-block border-b border-primary/45 pb-0.5 text-xs uppercase tracking-[0.18em] text-primary transition-colors duration-300 group-hover:border-foreground group-hover:text-foreground">
                Read more...
              </span>
            </article>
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
