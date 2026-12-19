import { useCallback, useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { getArticlesByType } from "@/data/content";
import InsightsEmblem from "@/components/InsightsEmblem";
import ReaderWatermark from "@/components/ReaderWatermark";
import SiteLayout from "@/components/SiteLayout";
import PageMeta from "@/components/PageMeta";
import { Button } from "@/components/ui/button";
import ShareWriting from "@/components/ShareWriting";

type InsightBlock = { id: string; body: string };

const insightBlocks: InsightBlock[] = getArticlesByType("note").flatMap((insight) =>
  insight.body.split("\n\n").map((body, paragraphIndex) => ({
    id: `${insight.slug}-${paragraphIndex + 1}`,
    body: body.trim().replace(/^>\s*/, ""),
  })),
).filter((insight) => Boolean(insight.body));

const openingFor = (body: string) => {
  const words = body.split(/\s+/);
  return `${words.slice(0, 17).join(" ")}${words.length > 17 ? "…" : ""}`;
};

const Notes = ({ manuscript = "parchment" }: { manuscript?: "parchment" | "bound" }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const readingPanel = useRef<HTMLDivElement>(null);
  const requestedId = searchParams.get("insight");
  const selectedIndex = Math.max(0, insightBlocks.findIndex((insight) => insight.id === requestedId));
  const selectedInsight = insightBlocks[selectedIndex];

  const selectInsight = useCallback((index: number, scroll = false) => {
    const insight = insightBlocks[index];
    if (!insight) return;
    setSearchParams({ insight: insight.id }, { replace: true });
    if (scroll && window.matchMedia("(max-width: 1023px)").matches) {
      window.requestAnimationFrame(() => readingPanel.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, [setSearchParams]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && selectedIndex > 0) selectInsight(selectedIndex - 1);
      if (event.key === "ArrowRight" && selectedIndex < insightBlocks.length - 1) selectInsight(selectedIndex + 1);
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selectInsight, selectedIndex]);

  const title = useMemo(() => selectedInsight ? `Insight ${selectedIndex + 1} of ${insightBlocks.length}` : "Insights", [selectedIndex, selectedInsight]);

  useEffect(() => {
    if (!requestedId && insightBlocks[0]) setSearchParams({ insight: insightBlocks[0].id }, { replace: true });
  }, [requestedId, setSearchParams]);

  return (
    <SiteLayout wide>
      <PageMeta title={title} description={selectedInsight?.body.slice(0, 155) ?? "Brief illuminations for quiet contemplation."} />
      <ReaderWatermark type="note" />
      <div className="fade-in relative z-10 mx-auto max-w-[1440px] px-6 pt-12 md:px-12 md:pt-20 xl:px-20">
        <header className="grid border-b border-border pb-12 md:grid-cols-12 md:pb-16">
          <InsightsEmblem className="h-20 w-20 text-primary/75 md:col-span-2 md:h-28 md:w-28" />
          <div className="mt-7 md:col-span-7 md:col-start-4 md:mt-0">
            <p className="mb-5 text-xs uppercase tracking-[0.28em] text-muted-foreground">Quiet fragments</p>
            <h1 className="font-heading text-5xl leading-none text-primary md:text-7xl">Insights</h1>
            <p className="mt-7 max-w-xl font-heading text-xl italic leading-relaxed text-foreground/70 md:text-2xl">Brief illuminations—small enough to carry, spacious enough to return to.</p>
          </div>
        </header>

        <nav aria-label="Compare manuscript designs" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-primary">
          <span className="uppercase tracking-[0.18em] text-muted-foreground">Compare designs</span>
          <Link to={`/notes?insight=${selectedInsight?.id ?? ""}`} aria-current={manuscript === "parchment" ? "page" : undefined} className={`border-b pb-1 ${manuscript === "parchment" ? "border-primary" : "border-transparent hover:border-primary/40"}`}>Option 1 · Parchment</Link>
          <Link to={`/notes-option-2?insight=${selectedInsight?.id ?? ""}`} aria-current={manuscript === "bound" ? "page" : undefined} className={`border-b pb-1 ${manuscript === "bound" ? "border-primary" : "border-transparent hover:border-primary/40"}`}>Option 2 · Bound manuscript</Link>
        </nav>

        {insightBlocks.length === 0 ? <p className="py-20 font-heading text-2xl italic text-muted-foreground">New insights will appear here in time.</p> : (
          <section className="relative my-10 border-y border-primary/20 md:my-16">
            <div className="relative grid min-h-[760px] lg:grid-cols-[minmax(320px,0.9fr)_minmax(0,1.7fr)]">
              <div className={`insights-manuscript ${manuscript === "bound" ? "insights-manuscript-bound" : ""} px-6 py-9 lg:px-8 lg:py-12`}>
                <div className="relative z-10">
                <div className="mb-5 border-b border-primary/25 pb-6"><div aria-hidden="true" className="manuscript-ornament mb-5"><span>✧</span></div><p className="text-center text-xs uppercase tracking-[0.25em] text-primary">All insights</p><p className="mt-3 text-center text-xs italic text-foreground/70">Select an opening to read</p></div>
                <ol className="divide-y divide-primary/15" aria-label="Insight openings">
                  {insightBlocks.map((insight, index) => {
                    const isSelected = index === selectedIndex;
                    return <li key={insight.id} className="py-2"><Button type="button" variant="ghost" onClick={() => selectInsight(index, true)} aria-pressed={isSelected} className={`manuscript-opening min-h-11 h-auto w-full justify-start whitespace-normal rounded-none border-l-2 px-3 py-4 text-left font-body font-normal hover:bg-primary/5 ${isSelected ? "border-primary bg-primary/[0.065] text-primary" : "border-transparent text-foreground/80 hover:text-primary"}`}><span className="grid w-full grid-cols-[26px_1fr] gap-2"><span className="pt-0.5 font-heading text-base italic text-primary/65">{String(index + 1).padStart(2, "0")}</span><span className="block text-sm leading-7">{openingFor(insight.body)}</span></span></Button></li>;
                  })}
                </ol>
                <div aria-hidden="true" className="manuscript-ornament mt-7"><span>✧</span></div>
                </div>
              </div>

              <div ref={readingPanel} className="scroll-mt-28 px-6 py-10 md:px-12 md:py-16 lg:min-h-[760px] lg:px-16 xl:px-24" aria-live="polite">
                <div className="mb-9 flex items-center justify-between border-b border-primary/20 pb-5">
                  <p className="text-xs uppercase tracking-[0.2em] text-primary">{selectedIndex + 1} of {insightBlocks.length}</p>
                  <div className="flex gap-2"><ShareWriting title={title} url={`/notes?insight=${selectedInsight?.id ?? ""}`} /><Button variant="ghost" size="icon" className="min-h-11 min-w-11 rounded-none text-primary" disabled={selectedIndex === 0} onClick={() => selectInsight(selectedIndex - 1)} aria-label="Previous insight"><ArrowLeft className="h-4 w-4" /></Button><Button variant="ghost" size="icon" className="min-h-11 min-w-11 rounded-none text-primary" disabled={selectedIndex === insightBlocks.length - 1} onClick={() => selectInsight(selectedIndex + 1)} aria-label="Next insight"><ArrowRight className="h-4 w-4" /></Button></div>
                </div>
                <article key={selectedIndex} className="max-w-[680px] animate-in fade-in-0 duration-300 motion-reduce:animate-none"><p className="font-heading text-2xl leading-[1.65] text-foreground md:text-3xl md:leading-[1.6]">{selectedInsight?.body}</p></article>
              </div>
            </div>
          </section>
        )}
      </div>
    </SiteLayout>
  );
};

export default Notes;