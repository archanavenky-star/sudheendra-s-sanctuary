import { useEffect } from "react";

const SITE_NAME = "I Am The World";
const DEFAULT_TITLE = "I Am The World — Sudheendra Chaitanya";
const DEFAULT_DESCRIPTION =
  "A quiet space for spiritual reflection. Writings by Sudheendra Chaitanya.";
const DEFAULT_AUTHOR = "Sudheendra Chaitanya";
const DEFAULT_IMAGE_PATH = "/og-image.jpg";
const JSON_LD_ID = "iatw-structured-data";

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface PageMetaProps {
  title?: string;
  description?: string;
  canonicalPath?: string;
  type?: "website" | "article";
  image?: string;
  publishedTime?: string;
  author?: string;
  noIndex?: boolean;
  breadcrumbs?: BreadcrumbItem[];
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>> | null;
}

const getBaseOrigin = (): string => {
  const configured = import.meta.env.VITE_DOMAIN_URL as string | undefined;
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location.origin) {
    return window.location.origin;
  }
  return "";
};

const toAbsoluteUrl = (pathOrUrl: string): string => {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const origin = getBaseOrigin();
  const normalized = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return origin ? `${origin}${normalized}` : normalized;
};

const upsertMeta = (
  attrName: "name" | "property",
  attrValue: string,
  content: string,
) => {
  let element = document.head.querySelector<HTMLMetaElement>(
    `meta[${attrName}="${attrValue}"]`,
  );
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attrName, attrValue);
    document.head.appendChild(element);
  }
  element.setAttribute("content", content);
};

const removeMeta = (attrName: "name" | "property", attrValue: string) => {
  document.head
    .querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`)
    ?.remove();
};

const upsertCanonical = (href: string | null) => {
  const existing = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]',
  );
  if (!href) {
    existing?.remove();
    return;
  }
  const link = existing ?? document.createElement("link");
  link.setAttribute("rel", "canonical");
  link.setAttribute("href", href);
  if (!existing) {
    document.head.appendChild(link);
  }
};

const PageMeta = ({
  title,
  description = DEFAULT_DESCRIPTION,
  canonicalPath,
  type = "website",
  image,
  publishedTime,
  author = DEFAULT_AUTHOR,
  noIndex = false,
  breadcrumbs,
  jsonLd,
}: PageMetaProps) => {
  const serializedBreadcrumbs = breadcrumbs
    ? JSON.stringify(breadcrumbs)
    : null;
  const serializedJsonLd = jsonLd ? JSON.stringify(jsonLd) : null;

  useEffect(() => {
    const cleanDescription = description.trim() || DEFAULT_DESCRIPTION;
    const fullTitle = title ? `${title} — ${SITE_NAME}` : DEFAULT_TITLE;
    const resolvedPath =
      canonicalPath ??
      (typeof window !== "undefined" ? window.location.pathname : "/");
    const canonicalUrl = noIndex ? null : toAbsoluteUrl(resolvedPath);
    const resolvedImage = toAbsoluteUrl(image || DEFAULT_IMAGE_PATH);

    document.title = fullTitle;
    upsertMeta("name", "description", cleanDescription);
    upsertMeta("name", "author", author);
    upsertMeta(
      "name",
      "robots",
      noIndex ? "noindex, nofollow" : "index, follow",
    );

    upsertMeta("property", "og:site_name", SITE_NAME);
    upsertMeta("property", "og:title", fullTitle);
    upsertMeta("property", "og:description", cleanDescription);
    upsertMeta("property", "og:type", type);
    upsertMeta("property", "og:image", resolvedImage);
    if (canonicalUrl) {
      upsertMeta("property", "og:url", canonicalUrl);
    } else {
      removeMeta("property", "og:url");
    }

    if (type === "article" && publishedTime) {
      upsertMeta("property", "article:published_time", publishedTime);
      upsertMeta("property", "article:author", author);
    } else {
      removeMeta("property", "article:published_time");
      removeMeta("property", "article:author");
    }

    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", fullTitle);
    upsertMeta("name", "twitter:description", cleanDescription);
    upsertMeta("name", "twitter:image", resolvedImage);

    upsertCanonical(canonicalUrl);

    const parsedBreadcrumbs: BreadcrumbItem[] = serializedBreadcrumbs
      ? (JSON.parse(serializedBreadcrumbs) as BreadcrumbItem[])
      : [];
    const breadcrumbLd =
      parsedBreadcrumbs.length > 0
        ? {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: parsedBreadcrumbs.map((crumb, index) => ({
              "@type": "ListItem",
              position: index + 1,
              name: crumb.name,
              item: toAbsoluteUrl(crumb.path),
            })),
          }
        : null;

    const customLd = serializedJsonLd ? JSON.parse(serializedJsonLd) : null;
    const ldBlocks = [
      ...(Array.isArray(customLd) ? customLd : customLd ? [customLd] : []),
      ...(breadcrumbLd ? [breadcrumbLd] : []),
    ];

    const existingScript = document.getElementById(JSON_LD_ID);
    if (ldBlocks.length > 0 && !noIndex) {
      const script = existingScript ?? document.createElement("script");
      script.id = JSON_LD_ID;
      script.setAttribute("type", "application/ld+json");
      script.textContent = JSON.stringify(
        ldBlocks.length === 1 ? ldBlocks[0] : ldBlocks,
      );
      if (!existingScript) {
        document.head.appendChild(script);
      }
    } else {
      existingScript?.remove();
    }

    return () => {
      document.title = DEFAULT_TITLE;
      upsertMeta("name", "description", DEFAULT_DESCRIPTION);
      upsertMeta("name", "author", DEFAULT_AUTHOR);
      upsertMeta("name", "robots", "index, follow");
      upsertMeta("property", "og:title", DEFAULT_TITLE);
      upsertMeta("property", "og:description", DEFAULT_DESCRIPTION);
      upsertMeta("property", "og:type", "website");
      upsertMeta("property", "og:image", toAbsoluteUrl(DEFAULT_IMAGE_PATH));
      upsertMeta("name", "twitter:title", DEFAULT_TITLE);
      upsertMeta("name", "twitter:description", DEFAULT_DESCRIPTION);
      upsertMeta("name", "twitter:image", toAbsoluteUrl(DEFAULT_IMAGE_PATH));
      removeMeta("property", "og:url");
      removeMeta("property", "article:published_time");
      removeMeta("property", "article:author");
      upsertCanonical(null);
      document.getElementById(JSON_LD_ID)?.remove();
    };
  }, [
    author,
    canonicalPath,
    description,
    image,
    noIndex,
    publishedTime,
    serializedBreadcrumbs,
    serializedJsonLd,
    title,
    type,
  ]);

  return null;
};

export default PageMeta;
