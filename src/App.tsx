import { useLayoutEffect, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import SplashPage from "@/components/SplashPage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import Articles from "./pages/Articles";
import Notes from "./pages/Notes";
import Series from "./pages/Series";
import Archive from "./pages/Archive";
import ReadingPage from "./pages/ReadingPage";
import NotFound from "./pages/NotFound";
import Home from "./pages/Home";
import AdminLogin from "./pages/admin/AdminLogin";
import AdminBlogs from "./pages/admin/AdminBlogs";
import AdminSongs from "./pages/admin/AdminSongs";
import AdminEditor from "./pages/admin/AdminEditor";
import AdminPreview from "./pages/admin/AdminPreview";
import AdminGuard from "./components/AdminGuard";
import { AdminAuthProvider } from "./hooks/use-admin-auth";
import ScrollReveal from "@/components/ScrollReveal";
import SiteLayout from "./components/SiteLayout";
import MusicPlayer from "./components/MusicPlayer";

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
  const shouldReduceMotion = useReducedMotion();
  const [hasEntered, setHasEntered] = useState(() => {
    try {
      return window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "true";
    } catch {
      return false;
    }
  });
  const isAdminPreviewRoute = /^\/admin\/blogs(?:\/[^/]+)?\/preview\/?$/.test(
    location.pathname,
  );
  const isAdminRoute =
    location.pathname.startsWith("/admin") && !isAdminPreviewRoute;
  useLayoutEffect(() => {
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
      // The splash can still be dismissed when session storage is unavailable.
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

  const showSplash = location.pathname === "/" && !hasEntered;
  const splashTransition = {
    duration: shouldReduceMotion ? 0 : 0.6,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  // Admin pages: no public SiteLayout, header or footer
  if (isAdminRoute) {
    return (
      <AnimatePresence mode="wait" onExitComplete={scrollToTop}>
        <motion.div
          key="site"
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
              initial={{
                opacity: 0,
                y: shouldReduceMotion ? 0 : 8,
              }}
              animate={{ opacity: 1, y: 0 }}
              exit={{
                opacity: 0,
                y: shouldReduceMotion ? 0 : -8,
              }}
              transition={{
                duration: shouldReduceMotion ? 0 : 0.2,
                ease: "easeOut",
              }}
            >
              <Routes>
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route
                  path="/admin"
                  element={
                    <AdminGuard>
                      <AdminBlogs />
                    </AdminGuard>
                  }
                />
                <Route
                  path="/admin/blogs"
                  element={
                    <AdminGuard>
                      <AdminBlogs />
                    </AdminGuard>
                  }
                />
                <Route
                  path="/admin/songs"
                  element={
                    <AdminGuard>
                      <AdminSongs />
                    </AdminGuard>
                  }
                />
                <Route
                  path="/admin/blogs/new"
                  element={
                    <AdminGuard>
                      <AdminEditor />
                    </AdminGuard>
                  }
                />
                <Route
                  path="/admin/blogs/:id/edit"
                  element={
                    <AdminGuard>
                      <AdminEditor />
                    </AdminGuard>
                  }
                />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </AnimatePresence>
    );
  }

  // Public website
  return (
    <>
      <AnimatePresence mode="wait" onExitComplete={scrollToTop}>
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
                  initial={{
                    opacity: 0,
                    y: shouldReduceMotion ? 0 : 8,
                  }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{
                    opacity: 0,
                    y: shouldReduceMotion ? 0 : -8,
                  }}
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
                    <Route path="/archive" element={<Archive />} />
                    <Route path="/read/:slug" element={<ReadingPage />} />
                    <Route
                      path="/admin/blogs/preview"
                      element={
                        <AdminGuard>
                          <AdminPreview />
                        </AdminGuard>
                      }
                    />
                    <Route
                      path="/admin/blogs/:id/preview"
                      element={
                        <AdminGuard>
                          <AdminPreview />
                        </AdminGuard>
                      }
                    />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </motion.div>
              </AnimatePresence>
            </SiteLayout>
          </motion.div>
        )}
      </AnimatePresence>
      <MusicPlayer />
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AdminAuthProvider>
          <AppRoutes />
        </AdminAuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
