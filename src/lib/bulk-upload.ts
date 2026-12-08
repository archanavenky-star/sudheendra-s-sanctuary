import { createBlog, slugify, type Blog, type BlogInput, type BlogType } from "@/lib/blog";

export interface ParseTxtOptions {
  type: BlogType;
  authorName?: string;
  seriesTitle?: string;
  seriesPart?: number;
  seriesTotalParts?: number;
  usedSlugs: Set<string>;
}

export interface BulkUploadItem {
  id: string;
  filename: string;
  input: BlogInput;
}

export interface BulkUploadProgressCallbacks {
  onItemStart?: (id: string) => void;
  onItemSuccess?: (id: string, blog: Blog) => void;
  onItemError?: (id: string, message: string) => void;
}

export function isTxtFile(file: Pick<File, "name" | "type">): boolean {
  return file.name.toLowerCase().endsWith(".txt") || file.type === "text/plain";
}

export function titleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.txt$/i, "");
  const cleaned = withoutExt.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Untitled draft";
}

export function deriveExcerpt(body: string, maxLength = 180): string {
  const blocks = body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  const candidate = blocks.find((block) => !/^#{1,6}\s/.test(block) && !/^!\[[^\]]*\]\(/.test(block)) ?? blocks[0] ?? "";

  const plain = candidate
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= maxLength) return plain;

  const sliced = plain.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(" ");
  const boundary = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${boundary.trimEnd()}…`;
}

export function makeUniqueSlug(base: string, usedSlugs: Set<string>): string {
  const normalized = slugify(base) || "draft";
  if (!usedSlugs.has(normalized)) {
    usedSlugs.add(normalized);
    return normalized;
  }

  let suffix = 2;
  while (true) {
    const suffixText = `-${suffix}`;
    const candidate = `${normalized.slice(0, 100 - suffixText.length)}${suffixText}`;
    if (!usedSlugs.has(candidate)) {
      usedSlugs.add(candidate);
      return candidate;
    }
    suffix += 1;
  }
}

function deriveInsightTitle(body: string, fallback: string): string {
  const plain = deriveExcerpt(body, 64);
  return plain || fallback;
}

function splitInsightSections(normalized: string): Array<{ title?: string; body: string }> {
  const hasHorizontalRule = /^\s*(?:---|\*\*\*|___)\s*$/m.test(normalized);
  if (hasHorizontalRule) {
    return normalized
      .split(/^\s*(?:---|\*\*\*|___)\s*$/m)
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .map((chunk) => {
        const lines = chunk.split("\n");
        const h1 = lines[0].trim().match(/^#\s+(.+)$/);
        const rest = lines.slice(1).join("\n").trim();
        if (h1 && rest) {
          return { title: h1[1].trim(), body: rest };
        }
        return { body: chunk };
      });
  }

  const h1Count = (normalized.match(/^#\s+.+$/gm) ?? []).length;
  if (h1Count > 1) {
    return normalized
      .split(/(?=^#\s+.+$)/m)
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .map((chunk) => {
        const lines = chunk.split("\n");
        const h1 = lines[0].trim().match(/^#\s+(.+)$/);
        const rest = lines.slice(1).join("\n").trim();
        if (h1 && rest) {
          return { title: h1[1].trim(), body: rest };
        }
        return { body: chunk };
      });
  }

  const lines = normalized.split("\n");
  const firstLine = lines[0].trim();
  const h1Match = firstLine.match(/^#\s+(.+)$/);
  const remainder = lines.slice(1).join("\n").trim();
  const content = h1Match && remainder ? remainder : normalized;
  const paragraphs = content
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  if (paragraphs.length <= 1 && h1Match && remainder) {
    return [{ title: h1Match[1].trim(), body: content }];
  }

  return paragraphs.map((paragraph) => ({ body: paragraph }));
}

export function parseTxtToBlogInputs(
  filename: string,
  rawText: string,
  options: ParseTxtOptions,
): BlogInput[] {
  if (options.type !== "note") {
    return [parseTxtToBlogInput(filename, rawText, options)];
  }

  const normalized = rawText.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    throw new Error("File is empty.");
  }

  const sections = splitInsightSections(normalized);
  if (sections.length <= 1) {
    return [parseTxtToBlogInput(filename, rawText, options)];
  }

  const baseTitle = titleFromFilename(filename);
  const baseSlug = slugify(baseTitle) || "insight";
  const authorName = options.authorName?.trim() || "Sudheendra Chaitanya";

  return sections.map((section, index) => {
    const title = section.title || deriveInsightTitle(section.body, `${baseTitle} ${index + 1}`);
    const slugSeed = slugify(title) ? title : `${baseSlug}-${index + 1}`;
    const slug = makeUniqueSlug(slugSeed, options.usedSlugs);

    return {
      slug,
      title,
      excerpt: "",
      body: section.body,
      type: "note",
      authorName,
      status: "draft",
      published_at: null,
    };
  });
}

function extractLeadingExcerpt(text: string): {
  excerpt?: string;
  remaining: string;
} {
  const blocks = text.split(/\n\s*\n/);
  const firstBlock = blocks[0]?.trim() ?? "";

  const firstBlockMatch = firstBlock.match(/^excerpt:\s*([\s\S]*)$/i);
  if (firstBlockMatch) {
    const remaining = blocks.slice(1).join("\n\n").trim();
    const extracted = firstBlockMatch[1].replace(/\s+/g, " ").trim();
    if (remaining && extracted) {
      return { excerpt: extracted, remaining };
    }
  }

  return { remaining: text };
}

export function parseTxtToBlogInput(
  filename: string,
  rawText: string,
  options: ParseTxtOptions,
): BlogInput {
  const normalized = rawText.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    throw new Error("File is empty.");
  }

  const lines = normalized.split("\n");
  const firstLine = lines[0].trim();
  const h1Match = firstLine.match(/^#\s+(.+)$/);
  const remainder = lines.slice(1).join("\n").trim();

  const title = h1Match && remainder ? h1Match[1].trim() : titleFromFilename(filename);
  const contentAfterTitle = h1Match && remainder ? remainder : normalized;

  const isArticle = options.type === "article";
  const { excerpt: explicitExcerpt, remaining: body } = isArticle
    ? extractLeadingExcerpt(contentAfterTitle)
    : { remaining: contentAfterTitle };
  const slug = makeUniqueSlug(title, options.usedSlugs);
  const excerpt = isArticle ? explicitExcerpt || deriveExcerpt(body) : "";

  return {
    slug,
    title,
    excerpt,
    body,
    type: options.type,
    seriesTitle: options.type === "series" ? options.seriesTitle?.trim() || undefined : undefined,
    seriesPart: options.type === "series" ? options.seriesPart : undefined,
    seriesTotalParts: options.type === "series" ? options.seriesTotalParts : undefined,
    authorName: options.authorName?.trim() || "Sudheendra Chaitanya",
    status: "draft",
    published_at: null,
  };
}

export async function bulkCreateDrafts(
  items: BulkUploadItem[],
  callbacks: BulkUploadProgressCallbacks = {},
): Promise<{ created: Blog[]; failed: { id: string; error: string }[] }> {
  const created: Blog[] = [];
  const failed: { id: string; error: string }[] = [];

  for (const item of items) {
    callbacks.onItemStart?.(item.id);
    try {
      const blog = await createBlog(
        {
          ...item.input,
          status: "draft",
          published_at: null,
        },
        { autoFormat: true },
      );
      created.push(blog);
      callbacks.onItemSuccess?.(item.id, blog);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save draft.";
      failed.push({ id: item.id, error: message });
      callbacks.onItemError?.(item.id, message);
    }
  }

  return { created, failed };
}
