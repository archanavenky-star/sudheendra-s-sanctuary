import { useEffect, useLayoutEffect, useState } from "react";
import {
  isRouteErrorResponse,
  Link,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useRouteError,
} from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import SplashPage from "@/components/SplashPage";
import ScrollReveal from "@/components/ScrollReveal";
import SiteLayout from "@/components/SiteLayout";
import MusicPlayer from "@/components/MusicPlayer";
import { AdminAuthProvider } from "@/hooks/use-admin-auth";
import appStylesHref from "./index.css?url";

const SPLASH_SESSION_KEY = "iatw-splash-seen";

export const links = () => [
  { rel: "icon", href: "/favicon.ico", sizes: "any" },
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "icon", href: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
  { rel: "icon", href: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
  { rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180" },
  { rel: "manifest", href: "/site.webmanifest" },
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous" as const,
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400&family=Lora:ital,wght@0,400;0,500;0,600;1,400&display=swap",
  },
  { rel: "stylesheet", href: appStylesHref },
];

export const meta = ({ location }: { location?: { pathname?: string } }) => {
  const isAdmin = location?.pathname?.startsWith("/admin") ?? false;
  return [
    { title: "I Am The World — Sudheendra Chaitanya" },
    {
      name: "description",
      content:
        "A quiet space for spiritual reflection. Writings by Sudheendra Chaitanya.",
    },
    { name: "author", content: "Sudheendra Chaitanya" },
    {
      name: "robots",
      content: isAdmin ? "noindex, nofollow" : "index, follow",
    },
    { name: "theme-color", content: "#5b1f29" },
  { property: "og:site_name", content: "I Am The World" },
  { property: "og:title", content: "I Am The World — Sudheendra Chaitanya" },
  {
    property: "og:description",
    content:
      "A quiet space for spiritual reflection. Writings by Sudheendra Chaitanya.",
  },
  { property: "og:type", content: "website" },
  { property: "og:image", content: "/og-image.jpg" },
  {
    property: "og:image:alt",
    content: "Dawn opening across a Himalayan valley — I Am The World",
  },
  { name: "twitter:card", content: "summary_large_image" },
  { name: "twitter:title", content: "I Am The World — Sudheendra Chaitanya" },
  {
    name: "twitter:description",
    content:
      "A quiet space for spiritual reflection. Writings by Sudheendra Chaitanya.",
  },
  { name: "twitter:image", content: "/og-image.jpg" },
  ];
};

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

const useIsoLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const scrollToTop = () => {
  if (typeof window !== "undefined") {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }
};

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useIsoLayoutEffect(() => {
    scrollToTop();
  }, [pathname]);
  return null;
};

function AppShell() {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  // Start with hasEntered=true during SSR so server HTML delivers real indexable content;
  // check sessionStorage after hydration on the client when visiting "/" directly.
  const [hasEntered, setHasEntered] = useState(true);
  const [checkedSplash, setCheckedSplash] = useState(false);

  useEffect(() => {
    setCheckedSplash(true);
    try {
      const seen = window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "true";
      if (!seen && location.pathname === "/") {
        setHasEntered(false);
      }
    } catch {
      // Leave entered state intact when sessionStorage is unavailable.
    }
    // Only evaluate splash visibility on initial mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAdminPreviewRoute = /^\/admin\/blogs(?:\/[^/]+)?\/preview\/?$/.test(
    location.pathname,
  );
  const isAdminRoute =
    location.pathname.startsWith("/admin") && !isAdminPreviewRoute;

  useIsoLayoutEffect(() => {
    const root = document.documentElement;
    if (isAdminRoute) {
      root.classList.add("admin-route");
    } else {
      root.classList.remove("admin-route");
    }
    return () => {
      root.classList.remove("admin-route");
    };
  }, [isAdminRoute]);

  const enterSite = () => {
    if (hasEntered) return;
    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, "true");
    } catch {
      // Splash can still be dismissed when sessionStorage is unavailable.
    }
    setHasEntered(true);
  };

  const openSplash = () => {
    try {
      window.sessionStorage.removeItem(SPLASH_SESSION_KEY);
    } catch {
      // Updating state still re-opens the splash when storage is unavailable.
    }
    setHasEntered(false);
  };

  const showSplash = checkedSplash && location.pathname === "/" && !hasEntered;
  const splashTransition = {
    duration: shouldReduceMotion ? 0 : 0.6,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  if (isAdminRoute) {
    return (
      <AnimatePresence mode="wait" initial={false} onExitComplete={scrollToTop}>
        <motion.div
          key="admin"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={splashTransition}
        >
          <AnimatePresence
            mode="wait"
            initial={false}
            onExitComplete={scrollToTop}
          >
            <motion.div
              key={location.pathname}
              className="route-transition"
              initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -8 }}
              transition={{
                duration: shouldReduceMotion ? 0 : 0.2,
                ease: "easeOut",
              }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </AnimatePresence>
    );
  }

  return (
    <>
      <AnimatePresence mode="wait" initial={false} onExitComplete={scrollToTop}>
        {showSplash ? (
          <motion.div
            key="splash"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={splashTransition}
          >
            <SplashPage onEnter={enterSite} />
          </motion.div>
        ) : (
          <motion.div
            key="site"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={splashTransition}
          >
            <SiteLayout wide onOpenSplash={openSplash}>
              <AnimatePresence
                mode="wait"
                initial={false}
                onExitComplete={scrollToTop}
              >
                <motion.div
                  key={location.pathname}
                  className="route-transition"
                  initial={{ opacity: 0, y: shouldReduceMotion ? 0 : 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: shouldReduceMotion ? 0 : -8 }}
                  transition={{
                    duration: shouldReduceMotion ? 0 : 0.2,
                    ease: "easeOut",
                  }}
                >
                  <ScrollToTop />
                  <ScrollReveal />
                  <Outlet />
                </motion.div>
              </AnimatePresence>
            </SiteLayout>
          </motion.div>
        )}
      </AnimatePresence>
      <MusicPlayer />
    </>
  );
}

export default function App() {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <AdminAuthProvider>
          <AppShell />
        </AdminAuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export function ErrorBoundary() {
  const error = useRouteError();
  let title = "Something went wrong";
  let description = "Please try returning home.";

  if (isRouteErrorResponse(error)) {
    title = error.status === 404 ? "Page not found" : `Error ${error.status}`;
    description = error.statusText || description;
  } else if (error instanceof Error) {
    description = error.message;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center text-foreground">
      <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">
        I Am The World
      </p>
      <h1 className="mt-4 font-heading text-4xl text-primary md:text-5xl">
        {title}
      </h1>
      <p className="mt-4 max-w-md text-sm text-muted-foreground">
        {description}
      </p>
      <Link
        to="/"
        className="mt-8 border-b border-primary/60 pb-1 text-xs uppercase tracking-[0.18em] text-primary"
      >
        Return home
      </Link>
    </main>
  );
}
