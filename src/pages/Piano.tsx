import { useMemo, useState } from "react";
import { ExternalLink, Music } from "lucide-react";
import CollectionHeader from "@/components/CollectionHeader";
import PageMeta from "@/components/PageMeta";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  PIANO_PIECES,
  type PianoCategory,
  type PianoPiece,
} from "@/data/piano-playlists";

type FilterTab = "all" | PianoCategory;

const PieceCard = ({
  piece,
  index,
}: {
  piece: PianoPiece;
  index: number;
}) => (
  <article className="border-b border-border py-7 first:pt-2 last:border-b-0">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <span className="font-heading text-xl italic text-primary/45">
        {String(index + 1).padStart(2, "0")}
      </span>
      <span className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
        {piece.era}
      </span>
    </div>

    <h3 className="mt-2 font-heading text-2xl leading-snug text-foreground">
      {piece.title}
    </h3>
    <p className="mt-1 text-sm font-medium text-primary">{piece.composer}</p>
    <p className="mt-1 text-xs uppercase tracking-[0.14em] text-muted-foreground">
      {piece.mood}
    </p>
    <p className="mt-3 max-w-xl text-sm leading-7 text-foreground/80">
      {piece.note}
    </p>

    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
      <a
        href={piece.youtubeSearchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 border-b border-primary/45 pb-0.5 text-xs uppercase tracking-[0.16em] text-primary transition-colors hover:border-foreground hover:text-foreground"
      >
        <span>YouTube</span>
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
      <a
        href={piece.spotifySearchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 border-b border-primary/45 pb-0.5 text-xs uppercase tracking-[0.16em] text-primary transition-colors hover:border-foreground hover:text-foreground"
      >
        <span>Spotify</span>
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
      {piece.imslpUrl && (
        <a
          href={piece.imslpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 border-b border-border pb-0.5 text-xs uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:border-primary hover:text-primary"
        >
          <span>IMSLP Score</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      )}
    </div>
  </article>
);

const Piano = () => {
  const [activeTab, setActiveTab] = useState<FilterTab>("all");

  const classicalPieces = useMemo(
    () => PIANO_PIECES.filter((piece) => piece.category === "classical"),
    [],
  );
  const modernPieces = useMemo(
    () => PIANO_PIECES.filter((piece) => piece.category === "modern"),
    [],
  );

  const showClassical = activeTab === "all" || activeTab === "classical";
  const showModern = activeTab === "all" || activeTab === "modern";

  return (
    <>
      <PageMeta
        title="Piano"
        description="A quiet curation of classical and modern solo piano pieces to accompany reading and contemplation."
        canonicalPath="/piano"
        breadcrumbs={[
          { name: "Home", path: "/" },
          { name: "Piano", path: "/piano" },
        ]}
      />
      <div className="mx-auto max-w-[1440px] px-6 pt-12 md:px-12 md:pt-20 xl:px-20">
        <CollectionHeader
          title="Piano"
          description="Classical and modern solo piano selections—companions for unhurried reading and quiet reflection."
          emblem={
            <Music
              aria-hidden="true"
              className="h-full w-full stroke-[1.35] p-4 text-primary/75"
            />
          }
        />

        <div className="flex flex-col gap-4 border-b border-border py-6 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as FilterTab)}
          >
            <TabsList className="h-auto flex-wrap justify-start">
              <TabsTrigger value="all" className="gap-2 px-4 py-2">
                All ({PIANO_PIECES.length})
              </TabsTrigger>
              <TabsTrigger value="classical" className="gap-2 px-4 py-2">
                Classical ({classicalPieces.length})
              </TabsTrigger>
              <TabsTrigger value="modern" className="gap-2 px-4 py-2">
                Modern ({modernPieces.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <p className="text-xs italic text-muted-foreground">
            Links open official recordings and public-domain scores on external platforms.
          </p>
        </div>

        <div
          className={`grid gap-12 py-10 md:py-14 ${
            showClassical && showModern ? "lg:grid-cols-2 lg:gap-16" : "max-w-3xl"
          }`}
        >
          {showClassical && (
            <section aria-labelledby="classical-piano-heading">
              <div className="mb-6 border-b border-primary/30 pb-4">
                <p className="text-xs uppercase tracking-[0.22em] text-primary">
                  Tradition &amp; Form
                </p>
                <h2
                  id="classical-piano-heading"
                  className="mt-2 font-heading text-3xl text-foreground md:text-4xl"
                >
                  Classical Piano
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Baroque, Classical, Romantic, and Impressionist works rooted in enduring acoustic form.
                </p>
              </div>
              <div>
                {classicalPieces.map((piece, idx) => (
                  <PieceCard key={piece.id} piece={piece} index={idx} />
                ))}
              </div>
            </section>
          )}

          {showModern && (
            <section aria-labelledby="modern-piano-heading">
              <div className="mb-6 border-b border-primary/30 pb-4">
                <p className="text-xs uppercase tracking-[0.22em] text-primary">
                  Minimal &amp; Contemporary
                </p>
                <h2
                  id="modern-piano-heading"
                  className="mt-2 font-heading text-3xl text-foreground md:text-4xl"
                >
                  Modern Piano
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Contemporary, felt-piano, and neoclassical pieces shaped around space and resonance.
                </p>
              </div>
              <div>
                {modernPieces.map((piece, idx) => (
                  <PieceCard key={piece.id} piece={piece} index={idx} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
};

export default Piano;
