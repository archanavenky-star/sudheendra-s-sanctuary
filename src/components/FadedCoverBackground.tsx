import type { Article } from "@/data/content";

function getCoverImageUrl(article: Article): string | undefined {
  if (article.coverImageUrl) return article.coverImageUrl;
  if ("cover_image_url" in article) {
    return (
      (article as Article & { cover_image_url?: string | null })
        .cover_image_url ?? undefined
    );
  }
  return undefined;
}

const FADE_MASK_STYLE = {
  maskImage:
    "linear-gradient(to right, transparent 0%, black 20%, black 80%, transparent 100%)",
  WebkitMaskImage:
    "linear-gradient(to right, transparent 0%, black 20%, black 80%, transparent 100%)",
} as const;

export default function FadedCoverBackground({ article }: { article: Article }) {
  const src = getCoverImageUrl(article);
  if (!src) return null;

  return (
    <>
      <img
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        style={FADE_MASK_STYLE}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-[0.4] transition-all duration-700 group-hover:scale-[1.02]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-background via-background/70 to-background"
      />
    </>
  );
}
