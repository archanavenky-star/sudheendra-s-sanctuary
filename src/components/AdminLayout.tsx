import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { LogOut, Plus, BookOpen, Music } from "lucide-react";
import PageMeta from "@/components/PageMeta";
import { Button } from "@/components/ui/button";
import { useAdminAuth } from "@/hooks/use-admin-auth";

const AdminLayout = ({ children }: { children: ReactNode }) => {
  const location = useLocation();
  const { session, logout } = useAdminAuth();
  const isBlogs = location.pathname === "/admin/blogs" || location.pathname === "/admin";
  const isSongs = location.pathname === "/admin/songs";
  const headerRef = useRef<HTMLElement>(null);
  const [headerHeight, setHeaderHeight] = useState<number | null>(null);

  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;

    const updateHeight = () => {
      const next = Math.round(el.getBoundingClientRect().height);
      if (next > 0) setHeaderHeight(next);
    };

    updateHeight();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", updateHeight);
    return () => window.removeEventListener("resize", updateHeight);
  }, []);

  return (
    <div
      className="min-h-screen bg-background"
      style={
        headerHeight !== null
          ? ({ "--admin-header-height": `${headerHeight}px` } as CSSProperties)
          : undefined
      }
    >
      <PageMeta title="Blog Administration" noIndex />
      <header
        ref={headerRef}
        className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur-sm"
      >
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-4 md:px-10">
          <div>
            <Link to="/" className="font-heading text-2xl text-primary">I Am The World</Link>
            <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Blog administration</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={isBlogs ? "secondary" : "ghost"}
              size="sm"
              asChild
            >
              <Link to="/admin/blogs">Writings</Link>
            </Button>
            <Button
              variant={isSongs ? "secondary" : "ghost"}
              size="sm"
              asChild
            >
              <Link to="/admin/songs">
                <Music className="mr-1.5 h-4 w-4" />
                Music
              </Link>
            </Button>
            {isBlogs && <Button asChild size="sm"><Link to="/admin/blogs/new"><Plus className="mr-2 h-4 w-4" />New writing</Link></Button>}
            <Button variant="ghost" size="sm" asChild><Link to="/" target="_blank"><BookOpen className="mr-2 h-4 w-4" />View site</Link></Button>
            <Button variant="ghost" size="sm" onClick={() => void logout()}><LogOut className="mr-2 h-4 w-4" />Sign out</Button>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1440px] px-5 py-8 md:px-10">
        <p className="mb-8 text-xs text-muted-foreground">Signed in as {session?.user.email}</p>
        {children}
      </div>
    </div>
  );
};

export default AdminLayout;
