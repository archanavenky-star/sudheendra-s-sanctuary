import { Link } from "react-router-dom";
import InsightsEmblem from "@/components/InsightsEmblem";
import FadedCoverBackground from "@/components/FadedCoverBackground";
import PageMeta from "@/components/PageMeta";
import { useSeriesProgress } from "@/hooks/use-series-progress";
import { useHomeWritings } from "@/hooks/use-writings";
import { formatTitleCase } from "@/lib/text-formatter";
import { truncateWords } from "@/lib/reading";
import { Button } from "@/components/ui/button";
import banner from "@/assets/alternative-home-banner.jpg";
import bodhi from "@/assets/bodhi-leaf.png";
import lotus from "@/assets/lotus.png";

const Home = () => {
  const { data, isLoading, isError, refetch } = useHomeWritings();
  const articleEntries = data?.articles ?? [];
  const feature = articleEntries[0];
  const insight = data?.insight ?? null;
  const seriesGroups = data?.seriesGroups ?? [];
  const { progress } = useSeriesProgress();

  return (
    <>
      <PageMeta
        canonicalPath="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "I Am The World",
            description:
              "A quiet space for spiritual reflection. Writings by Sudheendra Chaitanya.",
          },
          {
            "@context": "https://schema.org",
            "@type": "Person",
            name: "Sudheendra Chaitanya",
            description: "A teacher of Advaita Vedanta.",
          },
        ]}
      />
      <div className="overflow-hidden">
        <header className="relative mx-auto mt-8 min-h-[280px] w-[calc(100%-2rem)] max-w-[1440px] overflow-hidden md:mt-12 md:aspect-[7/2] md:min-h-[280px] md:w-[calc(100%-6rem)]">
          <img
            src={banner}
            alt="Dawn opening across a Himalayan valley"
            width={1920}
            height={900}
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-foreground/65 via-foreground/20 to-transparent" />
          <div className="relative flex min-h-[280px] max-w-[760px] flex-col justify-end px-7 py-8 text-primary-foreground md:h-full md:min-h-[280px] md:px-14 md:py-9">
            <h1 className="font-heading text-4xl font-normal leading-[1.06] md:text-6xl">
              To look closely.
              <br />
              To remain still.
            </h1>
            <p className="mt-4 max-w-lg text-sm leading-7 text-primary-foreground/85 md:mt-5 md:text-base md:leading-7">
              Essays, insights, and unfolding enquiries into awareness and the
              life that moves through us.
            </p>
          </div>
        </header>

        <div className="mx-auto max-w-[1440px] px-6 pb-8 pt-14 md:px-12 md:pt-36 xl:px-20">
          {isLoading ? (
            <p className="py-12 font-heading text-2xl italic text-muted-foreground">
              Gathering the writings…
            </p>
          ) : isError ? (
            <div className="py-12">
              <p className="font-heading text-2xl italic text-muted-foreground">
                Unable to load writings right now.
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
          ) : (
            <div className="grid gap-y-16 md:grid-cols-12 md:gap-x-10 md:gap-y-40">
              {articleEntries.length > 0 && (
                <section className="md:col-span-8">
                  <div className="grid gap-10 border-t border-border md:grid-cols-[180px_1fr] md:gap-14">
                    <Link
                      to="/articles"
                      className="group w-32 self-start text-center md:w-40 pt-10"
                      aria-label="Browse all articles"
                    >
                      <img
                        src={bodhi}
                        alt=""
                        className="mx-auto h-auto w-[100px] opacity-75 transition-opacity duration-700 group-hover:opacity-100 md:w-[128px]"
                      />
                      <p className="mt-6 text-xs uppercase tracking-[0.28em] text-primary">
                        Articles
                      </p>
                    </Link>
                    <div>
                      {articleEntries.map((article) => (
                        <Link
                          key={article.slug}
                          to={`/read/${article.slug}`}
                          className="writing-row group relative block overflow-hidden py-10 md:py-14"
                        >
                          <FadedCoverBackground article={article} />
                          <article className="relative z-10">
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
                  </div>
                </section>
              )}

              {insight && (
                <section className="md:col-span-4 md:col-start-9 md:pt-40">
                  <Link
                    to="/notes"
                    className="group block border border-border bg-card/60 p-8 md:p-10"
                  >
                    <div className="flex items-start justify-between">
                      <p className="text-xs uppercase tracking-[0.28em] text-primary">
                        Insight
                      </p>
                      <InsightsEmblem className="h-28 w-28 text-primary/65 transition-transform duration-700 group-hover:rotate-12 md:h-32 md:w-32" />
                    </div>
                    <blockquote className="mt-12 font-heading text-2xl italic leading-relaxed text-foreground md:text-3xl">
                      “{truncateWords(insight.excerpt || insight.body, 20)}”
                    </blockquote>
                    <p className="mt-8 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                      {insight.date}
                    </p>
                  </Link>
                </section>
              )}

              {seriesGroups.length > 0 && (
                <section className="md:col-span-9 md:col-start-3">
                  <div className="grid overflow-hidden border border-primary bg-primary text-primary-foreground md:grid-cols-[0.8fr_1.2fr]">
                    <Link
                      to="/series"
                      className="group flex min-h-[330px] flex-col items-center justify-center border-b border-primary-foreground/25 p-10 hover:filter-none md:min-h-[470px] md:border-b-0 md:border-r"
                    >
                      <p className="mb-10 text-xs uppercase tracking-[0.28em] text-primary-foreground/80">
                        Series
                      </p>
                      <img
                        src={lotus}
                        alt=""
                        className="h-auto w-[190px] brightness-0 invert md:w-[230px]"
                      />
                    </Link>
                    <div className="flex flex-col justify-center p-9 md:p-14">
                      <h2 className="font-heading text-4xl font-normal leading-tight md:text-5xl">
                        Explore the series
                      </h2>
                      <p className="mt-6 max-w-lg text-sm leading-7 text-primary-foreground/75">
                        One question given the room to deepen, with each part
                        returning from a different point of view.
                      </p>
                      <div className="mt-10 border-t border-primary-foreground/25">
                        {seriesGroups.map((series) => {
                          const completed = progress[series.title] ?? 0;
                          const target =
                            series.articles.find(
                              (part) => (part.seriesPart ?? 0) > completed,
                            ) ?? series.articles[series.articles.length - 1];
                          const allFinished =
                            completed >= series.articles.length;
                          return target ? (
                            <Link
                              key={series.title}
                              to={`/read/${target.slug}`}
                              className="grid grid-cols-1 items-baseline gap-1.5 border-b border-primary-foreground/25 py-5 text-primary-foreground transition-opacity duration-500 hover:opacity-75 sm:grid-cols-[1fr_auto_auto] sm:gap-4"
                            >
                              <span className="font-heading text-xl">
                                {formatTitleCase(series.title)}
                              </span>
                              <span className="text-xs uppercase tracking-[0.18em] text-primary-foreground/70">
                                {allFinished
                                  ? "Read again"
                                  : completed > 0
                                    ? `Continue with Part ${target.seriesPart}`
                                    : `Begin with Part ${target.seriesPart}`}
                              </span>
                              <span aria-hidden="true">→</span>
                            </Link>
                          ) : null;
                        })}
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
export default Home;
