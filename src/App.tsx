import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import SplashPage from "@/components/SplashPage";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Articles from "./pages/Articles";
import Notes from "./pages/Notes";
import Series from "./pages/Series";
import ReadingPage from "./pages/ReadingPage";
import NotFound from "./pages/NotFound";
import Home from "./pages/Home";
import ScrollReveal from "@/components/ScrollReveal";
import SiteLayout from "./components/SiteLayout";
import { fetchPublishedArticles } from "@/data/content";
import { WRITINGS_QUERY_KEY, WRITINGS_STALE_TIME } from "@/hooks/use-writings";

const queryClient = new QueryClient();

const SPLASH_SESSION_KEY = "iatw-splash-seen";

const scrollToTop = () => {
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
};

const ScrollToTop = () => {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    scrollToTop();
  }, [pathname]);

  return null;
};

const AppRoutes = () => {
  const location = useLocation();
  const client = useQueryClient();
  const shouldReduceMotion = useReducedMotion();
  const [hasEntered, setHasEntered] = useState(() => {
    try {
      return window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [isExiting, setIsExiting] = useState(false);
  const exitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    void client.prefetchQuery({
      queryKey: WRITINGS_QUERY_KEY,
      queryFn: fetchPublishedArticles,
      staleTime: WRITINGS_STALE_TIME,
    });
  }, [client]);

  useEffect(
    () => () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    },
    [],
  );

  const enterSite = () => {
    if (isExiting) return;

    try {
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, "true");
    } catch {
      // The splash can still be dismissed when session storage is unavailable.
    }
    setIsExiting(true);
    const exitDuration = window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches
      ? 0
      : 600;
    exitTimerRef.current = window.setTimeout(() => {
      setHasEntered(true);
    }, exitDuration);
  };

  if (location.pathname === "/" && !hasEntered) {
    return <SplashPage onEnter={enterSite} isExiting={isExiting} />;
  }

  return (
    <SiteLayout wide>
      <AnimatePresence mode="wait" initial={false} onExitComplete={scrollToTop}>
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
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/articles" element={<Articles />} />
            <Route path="/notes" element={<Notes />} />
            <Route path="/series" element={<Series />} />
            <Route path="/read/:slug" element={<ReadingPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </motion.div>
      </AnimatePresence>
    </SiteLayout>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
