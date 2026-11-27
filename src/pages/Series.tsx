import { Link } from "react-router-dom";
import { getSeriesGroups } from "@/data/content";
import PageMeta from "@/components/PageMeta";
import { useSeriesProgress } from "@/hooks/use-series-progress";
import { useWritings } from "@/hooks/use-writings";
import { Button } from "@/components/ui/button";
import lotus from "@/assets/lotus.png";

const Series = () => {
  const { data: writings = [], isLoading, isError, refetch } = useWritings();
  const groups = getSeriesGroups(writings);
  const { progress } = useSeriesProgress();

  return (
    <>
      <PageMeta title="Series" description="Ideas given the room to deepen, one part at a time." />
      <div className="mx-auto max-w-[1440px] px-6 pt-14 md:px-12 md:pt-24 xl:px-20">
        <header className="grid border-b border-border pb-14 md:grid-cols-12 md:pb-20">
          <div className="md:col-span-2"><img src={lotus} alt="" className="h-auto w-[142px] opacity-80" /></div>
          <div className="mt-8 md:col-span-7 md:col-start-4 md:mt-0">
            <h1 className="font-heading text-5xl leading-none text-primary md:text-7xl">Series</h1>
            <p className="mt-7 max-w-xl font-heading text-xl italic leading-relaxed text-foreground/70 md:text-2xl">Ideas given the room to deepen, one part at a time.</p>
          </div>
        </header>
        <div className="divide-y divide-border">
          {isLoading ? (
            <p className="py-20 font-heading text-2xl italic text-muted-foreground">Gathering series…</p>
          ) : isError ? (
            <div className="py-20">
              <p className="font-heading text-2xl italic text-muted-foreground">Unable to load series right now.</p>
              <Button type="button" variant="ghost" onClick={() => void refetch()} className="mt-4 rounded-none border-b border-primary/50 px-0 py-2 text-xs uppercase tracking-[0.18em] text-primary hover:bg-transparent">
                Try again
              </Button>
            </div>
          ) : groups.length === 0 ? (
            <p className="py-20 font-heading text-2xl italic text-muted-foreground">New series will appear here in time.</p>
          ) : null}
          {groups.map((group) => {
            const completed = progress[group.title] ?? 0;
            const target = group.articles.find((part) => (part.seriesPart ?? 0) > completed) ?? group.articles[group.articles.length - 1];
            const allFinished = completed >= group.articles.length;
            return (
              <section key={group.title} className="grid py-12 md:grid-cols-12 md:py-20">
                <div className="md:col-span-4">
                  <h2 className="max-w-xs font-heading text-3xl leading-tight text-primary md:text-4xl">{group.title}</h2>
                  {target && <Link to={`/read/${target.slug}`} className="mt-6 inline-block border-b border-primary/50 pb-1 text-xs uppercase tracking-[0.16em] text-primary">{allFinished ? "Read again" : completed > 0 ? `Continue with Part ${target.seriesPart}` : `Begin with Part ${target.seriesPart}`} →</Link>}
                </div>
                <div className="mt-10 divide-y divide-border md:col-span-7 md:col-start-6 md:mt-0">
                  {group.articles.map((article) => (
                    <Link
                      key={article.slug}
                      to={`/read/${article.slug}`}
                      className="group grid grid-cols-[52px_1fr] py-6 first:pt-0"
                    >
                      <span className="font-heading text-2xl italic text-primary/50">{String(article.seriesPart).padStart(2, "0")}</span>
                      <div><h3 className="font-heading text-2xl leading-snug text-primary transition-colors duration-500 group-hover:text-foreground">{article.title}</h3></div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
};

export default Series;
