import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Music, Search, X } from "lucide-react";
import { useWritings } from "@/hooks/use-writings";
import { PIANO_PIECES } from "@/data/piano-playlists";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatTitleCase } from "@/lib/text-formatter";
import { searchPianoPieces, searchPublishedWritings } from "@/lib/search";

const WritingSearch = () => {
  const { data: articles = [], isLoading, isError } = useWritings();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const normalized = query.trim();
  const writingResults = useMemo(
    () => searchPublishedWritings(articles, normalized),
    [articles, normalized],
  );
  const pianoResults = useMemo(
    () => searchPianoPieces(PIANO_PIECES, normalized),
    [normalized],
  );
  const hasResults = writingResults.length > 0 || pianoResults.length > 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-10 w-10 rounded-full border-primary/25 bg-transparent px-0 font-body font-normal text-primary shadow-none hover:border-primary/45 hover:bg-primary/5 xl:w-32 xl:justify-start xl:px-3.5"
          aria-label="Search writings"
          title="Search writings"
        >
          <Search className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
          <span className="hidden text-xs text-muted-foreground xl:inline">
            Search
          </span>
        </Button>
      </DialogTrigger>
      <DialogContent className="top-[10%] w-[min(92vw,540px)] translate-y-0 gap-0 rounded-none border-primary/20 bg-background p-0 shadow-2xl sm:top-[14%]">
        <DialogHeader className="sr-only">
          <DialogTitle>Search I Am The World</DialogTitle>
          <DialogDescription>
            Search published articles, insights, series, and curated piano pieces.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center border-b border-border px-4 pr-12">
          <Search
            className="h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search articles, insights, series, or piano…"
            aria-label="Search query"
            className="h-13 border-0 bg-transparent text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0 rounded-full"
              onClick={() => setQuery("")}
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!normalized ? (
            <p className="px-4 py-8 text-center font-heading text-sm italic text-muted-foreground">
              Enter a word or phrase to search published writings and piano selections.
            </p>
          ) : isLoading ? (
            <p className="px-4 py-8 text-center font-heading text-sm italic text-muted-foreground">
              Searching writings…
            </p>
          ) : isError ? (
            <p className="px-4 py-8 text-center font-heading text-sm italic text-muted-foreground">
              Unable to load writings for search right now.
            </p>
          ) : !hasResults ? (
            <p className="px-4 py-8 text-center font-heading text-sm italic text-muted-foreground">
              No matching writing or music found.
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {writingResults.map(({ article, href, label, snippet }) => (
                <Link
                  key={article.slug}
                  to={href}
                  onClick={() => setOpen(false)}
                  className="block px-3 py-3.5 transition-colors hover:bg-muted/60"
                >
                  <span className="block font-heading text-lg leading-snug text-primary">
                    {formatTitleCase(article.title)}
                  </span>
                  <span className="mt-1 block text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                    {label}
                  </span>
                  {snippet && (
                    <span className="mt-1.5 block text-xs leading-relaxed text-foreground/75">
                      {snippet}
                    </span>
                  )}
                </Link>
              ))}

              {pianoResults.map((piece) => (
                <Link
                  key={piece.id}
                  to="/piano"
                  onClick={() => setOpen(false)}
                  className="block px-3 py-3.5 transition-colors hover:bg-muted/60"
                >
                  <span className="flex items-center gap-2 font-heading text-lg leading-snug text-primary">
                    <Music className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{piece.title}</span>
                  </span>
                  <span className="mt-1 block text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                    {piece.category === "classical"
                      ? "Classical Piano"
                      : "Modern Piano"}{" "}
                    · {piece.composer}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default WritingSearch;
