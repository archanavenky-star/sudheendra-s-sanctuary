import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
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
  const navigate = useNavigate();
  const { data: articles = [], isLoading, isError } = useWritings();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const normalized = query.trim();
  const results = useMemo(() => {
    if (!normalized) return [];
    return [
      ...searchPublishedWritings(articles, normalized),
      ...searchPianoPieces(PIANO_PIECES, normalized),
    ];
  }, [articles, normalized]);

  useEffect(() => {
    setActiveIndex(results.length > 0 ? 0 : -1);
  }, [results.length, normalized]);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
    } else if (event.key === "Enter") {
      const target = results[activeIndex >= 0 ? activeIndex : 0];
      if (!target) return;
      event.preventDefault();
      setOpen(false);
      navigate(target.href);
    }
  };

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
            onKeyDown={handleKeyDown}
            placeholder="Search articles, insights, series, or piano…"
            aria-label="Search query"
            aria-activedescendant={
              activeIndex >= 0 && results[activeIndex]
                ? `search-result-${results[activeIndex].id}`
                : undefined
            }
            className="h-12 border-0 bg-transparent text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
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

        <div
          role="listbox"
          aria-label="Search results"
          className="max-h-[60vh] overflow-y-auto p-2"
        >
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
          ) : results.length === 0 ? (
            <p className="px-4 py-8 text-center font-heading text-sm italic text-muted-foreground">
              No matching writing or piano selection found.
            </p>
          ) : (
            <div className="divide-y divide-border/70">
              {results.map((item, idx) => {
                const isSelected = idx === activeIndex;
                return (
                  <Link
                    key={item.id}
                    id={`search-result-${item.id}`}
                    role="option"
                    aria-selected={isSelected}
                    to={item.href}
                    onClick={() => setOpen(false)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`block px-3 py-3.5 transition-colors ${
                      isSelected ? "bg-muted/80" : "hover:bg-muted/60"
                    }`}
                  >
                    <span className="flex items-center gap-2 font-heading text-lg leading-snug text-primary">
                      {item.kind === "piano" && (
                        <Music className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {item.kind === "writing"
                          ? formatTitleCase(item.title)
                          : item.title}
                      </span>
                    </span>
                    <span className="mt-1 block text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                      {item.categoryLabel}
                    </span>
                    {item.snippet && (
                      <span className="mt-1.5 block text-xs leading-relaxed text-foreground/75">
                        {item.snippet}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default WritingSearch;
