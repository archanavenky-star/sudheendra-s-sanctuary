import { useState } from "react";
import logo from "@/assets/iatw-logo.svg";
import dawn from "@/assets/alternative-home-banner.jpg";

type SplashPageProps = {
  onEnter: () => void;
};

const SplashPage = ({ onEnter }: SplashPageProps) => {
  const [isExiting, setIsExiting] = useState(false);

  const handleEnter = () => {
    if (isExiting) return;
    setIsExiting(true);
    onEnter();
  };

  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center overflow-hidden bg-background px-6 py-12">
      <img
        src={dawn}
        alt="Himalayan peaks emerging in the light of dawn"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-background/20 via-background/45 to-background/95" />

      <div className="flex min-h-[calc(100dvh-6rem)] w-full max-w-[1440px] flex-col items-center justify-between text-center">
        <span aria-hidden="true" className="h-12" />

        <img
          src={logo}
          alt="I Am The World — What runs the world runs the me"
          className="h-auto w-[min(78vw,430px)] drop-shadow-sm"
        />

        <button
          type="button"
          onClick={handleEnter}
          disabled={isExiting}
          className="group inline-flex min-h-11 items-center gap-3 border-b-2 border-primary/80 px-2 pb-1.5 pt-2 font-body text-sm font-semibold uppercase tracking-[0.28em] text-primary drop-shadow-[0_1px_10px_hsl(var(--background)/0.95)] transition-all duration-300 hover:border-primary hover:text-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-4 focus-visible:ring-offset-background disabled:opacity-60 md:text-base"
        >
          Enter
          <span
            aria-hidden="true"
            className="text-lg leading-none transition-transform duration-500 group-hover:translate-x-1.5"
          >
            →
          </span>
        </button>
      </div>
    </main>
  );
};

export default SplashPage;