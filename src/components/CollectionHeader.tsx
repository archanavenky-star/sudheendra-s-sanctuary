import type { ReactNode } from "react";
import { formatTitleCase } from "@/lib/text-formatter";

interface CollectionHeaderProps {
  title: string;
  description?: string;
  emblem: ReactNode;
}

const CollectionHeader = ({
  title,
  description,
  emblem,
}: CollectionHeaderProps) => (
  <header className="grid border-b border-border pb-12 md:gap-4 md:min-h-[212px] md:grid-cols-12 md:items-center md:pb-16">
    <div className="flex items-center justify-start text-primary/75 md:col-span-2 md:justify-center">
      <div className="flex h-28 w-28 items-center justify-center md:h-36 md:w-36">
        {emblem}
      </div>
    </div>
    <div className="mt-7 md:col-span-8 md:col-start-3 md:mt-0">
      <h1 className="font-heading text-4xl leading-none text-primary sm:text-5xl md:text-7xl">
        {formatTitleCase(title)}
      </h1>
      {description && (
        <p className="mt-6 max-w-xl font-heading text-xl italic leading-relaxed text-foreground/70 md:text-2xl">
          {description}
        </p>
      )}
    </div>
  </header>
);

export default CollectionHeader;
