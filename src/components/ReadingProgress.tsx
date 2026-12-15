import { useEffect, useState, type RefObject } from "react";

interface ReadingProgressProps {
  targetRef?: RefObject<HTMLElement | null>;
}

const ReadingProgress = ({ targetRef }: ReadingProgressProps) => {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const update = () => {
      const target = targetRef?.current;
      if (target) {
        const rect = target.getBoundingClientRect();
        const bodyBottom = rect.bottom + 75 + window.scrollY;
        const max = bodyBottom - window.innerHeight;
        if (max <= 0) {
          setProgress(
            rect.height > 0 && rect.bottom <= window.innerHeight ? 100 : 0,
          );
          return;
        }
        setProgress(Math.min(100, Math.max(0, (window.scrollY / max) * 100)));
        return;
      }

      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(
        max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0,
      );
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);

    const target = targetRef?.current;
    const resizeObserver =
      target && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(update)
        : null;
    if (resizeObserver && target) {
      resizeObserver.observe(target);
    }

    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      resizeObserver?.disconnect();
    };
  }, [targetRef]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-[70] h-0.5 bg-border/40 print:hidden"
    >
      <div
        className="h-full bg-primary transition-[width] duration-150 motion-reduce:transition-none"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
};

export default ReadingProgress;
