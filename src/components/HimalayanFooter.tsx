import { forwardRef } from "react";
import mountainSketch from "@/assets/mount-kailash-sketch.jpg";

const HimalayanFooter = forwardRef<HTMLElement>((_, ref) => (
  <footer
    ref={ref}
    className="relative mt-16 min-h-[360px] overflow-hidden md:mt-28 md:min-h-[560px]"
  >
    <img
      src={mountainSketch}
      alt="A hand-drawn panorama of Mount Kailash and the surrounding Himalayan range"
      loading="lazy"
      width={1920}
      height={768}
      className="absolute inset-x-0 bottom-0 h-full w-full object-cover object-bottom opacity-85 mix-blend-multiply"
    />
    <div className="pointer-events-none absolute inset-x-0 top-0 h-52 bg-gradient-to-b from-background via-background/85 to-transparent md:h-72" />
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{
        background:
          "radial-gradient(ellipse 75% 65% at 10% 86%, hsl(var(--background) / 0.94) 0%, hsl(var(--background) / 0.72) 45%, transparent 78%)",
      }}
    />
    <div className="relative z-10 mx-auto flex min-h-[360px] max-w-[1440px] items-end justify-between px-6 pt-12 md:min-h-[560px] md:px-12 md:pt-20 xl:px-20">
      <div className="border-l-2 border-primary px-5 py-3.5 mb-[10vh]">
        <p className="font-heading text-2xl font-semibold tracking-wide text-primary drop-shadow-[0_1px_10px_hsl(var(--background))] md:text-3xl">
          I Am The World
        </p>
        <p className="mt-2 font-body text-xs font-semibold uppercase tracking-[0.22em] text-foreground drop-shadow-[0_1px_8px_hsl(var(--background))] md:text-sm">
          What runs the world runs the me
        </p>
      </div>
    </div>
  </footer>
));

HimalayanFooter.displayName = "HimalayanFooter";

export default HimalayanFooter;
