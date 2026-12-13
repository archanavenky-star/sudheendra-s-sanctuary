import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import logo from "@/assets/iatw-logo.svg";
import authorPhoto from "@/assets/author-bio.jpg";
import HimalayanFooter from "@/components/HimalayanFooter";
import MusicPlayer from "@/components/MusicPlayer";
import { Button } from "@/components/ui/button";
import { usePublishedBlog } from "@/hooks/use-blogs";
import ShareWriting from "@/components/ShareWriting";
import WritingSearch from "@/components/WritingSearch";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

const navItems = [
  { path: "/", label: "Home" },
  { path: "/articles", label: "Articles" },
  { path: "/notes", label: "Insights" },
  { path: "/series", label: "Series" },
  { path: "/archive", label: "Archive" },
];

const SiteLayout = ({
  children,
  wide = false,
  onOpenSplash,
}: {
  children: React.ReactNode;
  wide?: boolean;
  onOpenSplash?: () => void;
}) => {
  const location = useLocation();
  const isReadingPage =
    location.pathname.startsWith("/read/") ||
    location.pathname.startsWith("/notes") ||
    /^\/admin\/blogs(?:\/[^/]+)?\/preview\/?$/.test(location.pathname);
  const isHomePage = location.pathname === "/";
  const readingSlug = location.pathname.startsWith("/read/")
    ? location.pathname.replace("/read/", "")
    : undefined;
  const { blog: readingArticle } = usePublishedBlog(readingSlug);
  const readingType = readingArticle?.type;
  const readingStatus = readingArticle?.status;
  const [headerVisible, setHeaderVisible] = useState(true);
  const previousScroll = useRef(0);
  const footerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setHeaderVisible(true);
    previousScroll.current = 0;

    if (!isReadingPage) {
      return;
    }

    const isFooterThirtyPercentVisible = () => {
      const footer = footerRef.current;
      if (!footer) return false;
      const rect = footer.getBoundingClientRect();
      if (rect.height <= 0) return false;
      const visibleHeight = Math.max(
        0,
        Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0),
      );
      return visibleHeight / rect.height >= 0.3;
    };

    const handleScroll = () => {
      const current = window.scrollY;
      setHeaderVisible(
        current < 80 ||
          current < previousScroll.current ||
          isFooterThirtyPercentVisible(),
      );
      previousScroll.current = current;
    };

    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined" && footerRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.intersectionRatio >= 0.3)) {
            setHeaderVisible(true);
          }
        },
        { threshold: [0, 0.3] },
      );
      observer.observe(footerRef.current);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      observer?.disconnect();
    };
  }, [isReadingPage, location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className={`sticky top-0 z-50 border-b border-border/80 bg-background/[0.97] backdrop-blur-sm transition-transform duration-300 ${headerVisible ? "translate-y-0" : "-translate-y-full"}`}
      >
        <div
          className={`mx-auto grid max-w-[1440px] grid-cols-[1fr_auto] items-center px-6 sm:grid-cols-[150px_1fr_220px] md:px-12 lg:grid-cols-[180px_1fr_280px] xl:px-20 py-5 md:py-7`}
        >
          <Link
            to="/"
            className="justify-self-start"
            aria-label={
              isHomePage
                ? "Open the I Am The World welcome page"
                : "I Am The World home"
            }
            onClick={(event) => {
              if (!isHomePage) return;
              event.preventDefault();
              if (onOpenSplash) {
                onOpenSplash();
                return;
              }
              try {
                window.sessionStorage.removeItem("iatw-splash-seen");
              } catch {
                // Reloading still allows the splash to open when storage is unavailable.
              }
              window.location.reload();
            }}
          >
            <img
              src={logo}
              alt="I Am The World — What runs the world runs the me"
              className={`w-auto h-[76px] md:h-[88px]`}
            />
          </Link>
          <nav
            className="col-span-2 mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 sm:col-span-1 sm:mt-0 md:gap-x-6 lg:gap-x-8"
            aria-label="Main navigation"
          >
            {navItems.map((item) => {
              const isArchivedReading = readingStatus === "archived";
              const isActive =
                location.pathname === item.path ||
                (isArchivedReading && item.path === "/archive") ||
                (!isArchivedReading &&
                  ((readingType === "article" && item.path === "/articles") ||
                    (readingType === "note" && item.path === "/notes") ||
                    (readingType === "series" && item.path === "/series")));

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative min-h-11 py-3 font-body text-[13px] uppercase tracking-[0.14em] transition-colors duration-300 md:text-sm ${
                    isActive
                      ? "font-semibold text-primary after:absolute after:inset-x-0 after:bottom-1.5 after:h-[1.5px] after:bg-primary"
                      : "font-medium text-foreground/85 hover:text-primary"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center justify-self-end gap-1 sm:gap-2">
            {/* <WritingSearch /> */}
            <ShareWriting
              title={readingArticle?.title ?? "I Am The World"}
              url={`${location.pathname}${location.search}`}
              className="shrink-0"
            />
            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  className="min-h-11 justify-self-end whitespace-nowrap rounded-none border-b border-primary/65 px-0 py-2 font-body text-[13px] font-medium uppercase tracking-[0.14em] text-primary hover:border-primary hover:bg-transparent hover:text-foreground sm:text-right md:text-sm"
                >
                  Meet the Author
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="w-full overflow-y-auto border-primary/20 bg-background px-8 pb-12 pt-20 shadow-2xl sm:max-w-[520px] md:px-14 md:pt-24 [&>button]:right-5 [&>button]:top-5 [&>button]:flex [&>button]:h-8 [&>button]:w-8 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:border-0 [&>button]:text-primary/50 [&>button]:opacity-70 [&>button]:transition-colors [&>button]:hover:bg-muted [&>button]:hover:text-primary [&>button>svg]:h-3.5 [&>button>svg]:w-3.5"
              >
                <SheetHeader className="space-y-0 text-left">
                  <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground mb-7">
                    The writer
                  </p>
                  <div className="overflow-hidden border border-border">
                    <img
                      src={authorPhoto}
                      alt="Sudheendra Chaitanya"
                      width={900}
                      height={1100}
                      className="aspect-[5/4] w-full object-cover object-center"
                    />
                  </div>
                  <SheetTitle className="mt-7 font-heading text-5xl font-normal leading-tight text-primary md:text-6xl">
                    Sudheendra Chaitanya
                  </SheetTitle>
                  <SheetDescription asChild>
                    <div className="pt-9">
                      <div className="mb-9 h-px w-20 bg-primary/45" />
                      <p className="font-heading text-2xl italic leading-relaxed text-foreground">
                        A teacher of Advaita Vedanta.
                      </p>
                      <p className="mt-7 text-base leading-8 text-muted-foreground">
                        These writings are offered as an invitation to
                        enquire—quietly, patiently, and for oneself.
                      </p>
                    </div>
                  </SheetDescription>
                </SheetHeader>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {wide ? (
          children
        ) : (
          <div className="max-w-[640px] mx-auto px-6">{children}</div>
        )}
      </main>

      <HimalayanFooter ref={footerRef} />
      <MusicPlayer />
    </div>
  );
};

export default SiteLayout;
