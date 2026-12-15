import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";

const BackToTop = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 520);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  const scrollTop = () => {
    const behavior: ScrollBehavior = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
      ? "auto"
      : "smooth";
    window.scrollTo({ top: 0, left: 0, behavior });
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={scrollTop}
      aria-label="Back to top"
      title="Back to top"
      className="fixed bottom-5 left-5 z-40 h-11 w-11 rounded-full border-primary/25 bg-background/95 text-primary shadow-md backdrop-blur-sm transition-opacity hover:border-primary/50 hover:bg-primary/5 print:hidden"
    >
      <ArrowUp className="h-4 w-4" strokeWidth={1.7} />
    </Button>
  );
};

export default BackToTop;
