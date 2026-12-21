import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu } from "lucide-react";
import logo from "@/assets/iatw-logo.svg";
import authorPhoto from "@/assets/author-bio.jpg";
import HimalayanFooter from "@/components/HimalayanFooter";
import BackToTop from "@/components/BackToTop";
import { Button } from "@/components/ui/button";
import { usePublishedBlog } from "@/hooks/use-blogs";
import { useArchivedCounts } from "@/hooks/use-writings";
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
  const { data: archivedCounts } = useArchivedCounts();
  const readingType = readingArticle?.type;
  const readingStatus = readingArticle?.status;
  const hasArchivedPosts =
    (archivedCounts?.article ?? 0) +
      (archivedCounts?.note ?? 0) +
      (archivedCounts?.series ?? 0) >
    0;
  const visibleNavItems = navItems.filter(
    (item) =>
      item.path !== "/archive" ||
      hasArchivedPosts ||
      location.pathname === "/archive" ||
      readingStatus === "archived",
  );
  const [headerVisible, setHeaderVisible] = useState(true);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [authorOpen, setAuthorOpen] = useState(false);
  const previousScroll = useRef(0);
  const headerRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;

    const updateHeaderHeight = () => {
      const next = Math.round(header.getBoundingClientRect().height);
      if (next > 0) setHeaderHeight(next);
    };

    updateHeaderHeight();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateHeaderHeight);
      observer.observe(header);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateHeaderHeight);
    return () => window.removeEventListener("resize", updateHeaderHeight);
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname, location.search]);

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

  const isNavItemActive = (path: string) => {
    const isArchivedReading = readingStatus === "archived";
    return (
      location.pathname === path ||
      (isArchivedReading && path === "/archive") ||
      (!isArchivedReading &&
        ((readingType === "article" && path === "/articles") ||
          (readingType === "note" && path === "/notes") ||
          (readingType === "series" && path === "/series")))
    );
  };

  return (
    <div
      className="flex min-h-screen flex-col"
      style={
        {
          "--site-header-height": `${headerHeight}px`,
          "--site-header-offset": headerVisible ? `${headerHeight}px` : "0px",
        } as CSSProperties
      }
    >
      <header
        ref={headerRef}
        className={`sticky top-0 z-50 border-b border-border/80 bg-background/[0.97] backdrop-blur-sm transition-transform duration-300 print:hidden ${headerVisible ? "translate-y-0" : "-translate-y-full"}`}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3.5 sm:px-8 md:px-12 lg:grid lg:grid-cols-[160px_1fr_auto] lg:gap-6 lg:py-6 xl:grid-cols-[180px_1fr_auto] xl:px-20">
          <Link
            to="/"
            className="shrink-0 justify-self-start"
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
              className="h-[58px] w-auto sm:h-[68px] lg:h-[82px]"
            />
          </Link>

          <nav
            className="hidden flex-wrap justify-center gap-x-5 gap-y-1 lg:flex xl:gap-x-7"
            aria-label="Main navigation"
          >
            {visibleNavItems.map((item) => {
              const isActive = isNavItemActive(item.path);

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`relative min-h-11 py-3 font-body text-[13px] uppercase tracking-[0.14em] transition-colors duration-300 xl:text-sm ${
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

          <div className="flex items-center justify-self-end gap-1.5 sm:gap-2">
            <WritingSearch />
            <ShareWriting
              title={readingArticle?.title ?? "I Am The World"}
              url={`${location.pathname}${location.search}`}
              className="shrink-0"
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() => setAuthorOpen(true)}
              className="hidden min-h-11 justify-self-end whitespace-nowrap rounded-none border-b border-primary/65 px-0 py-2 font-body text-[13px] font-medium uppercase tracking-[0.14em] text-primary hover:border-primary hover:bg-transparent hover:text-foreground lg:inline-flex xl:text-sm"
            >
              Meet the Author
            </Button>

            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 rounded-full text-primary hover:bg-primary/10 lg:hidden"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" strokeWidth={1.7} />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="w-[min(86vw,360px)] border-primary/20 bg-background px-7 pb-10 pt-16 shadow-2xl"
              >
                <SheetHeader className="text-left">
                  <SheetTitle className="font-heading text-2xl font-normal text-primary">
                    I Am The World
                  </SheetTitle>
                  <SheetDescription className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    What runs the world runs the me
                  </SheetDescription>
                </SheetHeader>
                <nav
                  aria-label="Mobile navigation"
                  className="mt-8 flex flex-col divide-y divide-border/70 border-y border-border/70"
                >
                  {visibleNavItems.map((item) => {
                    const isActive = isNavItemActive(item.path);
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        onClick={() => setMobileNavOpen(false)}
                        className={`flex min-h-12 items-center justify-between py-3 font-body text-sm uppercase tracking-[0.16em] ${
                          isActive
                            ? "font-semibold text-primary"
                            : "text-foreground/85 hover:text-primary"
                        }`}
                      >
                        <span>{item.label}</span>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-primary"
                          />
                        )}
                      </Link>
                    );
                  })}
                </nav>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setAuthorOpen(true);
                  }}
                  className="mt-8 min-h-11 w-full justify-start rounded-none border-b border-primary/50 px-0 py-2 font-body text-sm font-medium uppercase tracking-[0.16em] text-primary hover:bg-transparent"
                >
                  Meet the Author →
                </Button>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>

      <Sheet open={authorOpen} onOpenChange={setAuthorOpen}>
        <SheetContent
          side="right"
          className="w-full overflow-y-auto border-primary/20 bg-background px-7 pb-12 pt-16 shadow-2xl sm:max-w-[520px] sm:px-10 md:px-14 md:pt-24 [&>button]:right-5 [&>button]:top-5 [&>button]:flex [&>button]:h-8 [&>button]:w-8 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:border-0 [&>button]:text-primary/50 [&>button]:opacity-70 [&>button]:transition-colors [&>button]:hover:bg-muted [&>button]:hover:text-primary [&>button>svg]:h-3.5 [&>button>svg]:w-3.5"
        >
          <SheetHeader className="space-y-0 text-left">
            <p className="mb-7 text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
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
            <SheetTitle className="mt-7 font-heading text-4xl font-normal leading-tight text-primary sm:text-5xl md:text-6xl">
              Sudheendra Chaitanya
            </SheetTitle>
            <SheetDescription asChild>
              <div className="pt-8">
                <div className="mb-8 h-px w-20 bg-primary/45" />
                <p className="font-heading text-xl italic leading-relaxed text-foreground sm:text-2xl">
                  A teacher of Advaita Vedanta.
                </p>
                <p className="mt-6 text-base leading-8 text-muted-foreground">
                  These writings are offered as an invitation to
                  enquire—quietly, patiently, and for oneself.
                </p>
              </div>
            </SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>

      <main className="flex-1">
        {wide ? (
          children
        ) : (
          <div className="mx-auto max-w-[640px] px-6">{children}</div>
        )}
      </main>

      <HimalayanFooter ref={footerRef} />
      <BackToTop />
    </div>
  );
};

export default SiteLayout;
