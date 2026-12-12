import {
  createBlog,
  slugify,
  type Blog,
  type BlogInput,
  type BlogType,
} from "@/lib/blog";
import { extractDocxText, isDocxFile } from "@/lib/docx";
import { generateRandomNatureCoverImageUrl } from "@/lib/nature-images";
import { autoFormat } from "@/lib/text-formatter";

export { isDocxFile };

export interface ParseTxtOptions {
  type: BlogType;
  authorName?: string;
  seriesTitle?: string;
  seriesPart?: number;
  seriesTotalParts?: number;
  usedSlugs: Set<string>;
  usedCoverImages?: Set<string>;
}

export interface BulkUploadItem {
  id: string;
  filename: string;
  input: BlogInput;
  autoFormat?: boolean;
}

export interface BulkUploadProgressCallbacks {
  onItemStart?: (id: string) => void;
  onItemSuccess?: (id: string, blog: Blog) => void;
  onItemError?: (id: string, message: string) => void;
}

export function isTxtFile(file: Pick<File, "name" | "type">): boolean {
  return file.name.toLowerCase().endsWith(".txt") || file.type === "text/plain";
}

export function isSupportedBulkFile(
  file: Pick<File, "name" | "type">,
): boolean {
  return isTxtFile(file) || isDocxFile(file);
}

export function titleFromFilename(filename: string): string {
  const withoutExt = filename.replace(/\.(?:txt|docx)$/i, "");
  const cleaned = withoutExt.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  return cleaned || "Untitled draft";
}

export function deriveExcerpt(body: string, maxLength = 180): string {
  const blocks = body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  const candidate =
    blocks.find(
      (block) => !/^#{1,6}\s/.test(block) && !/^!\[[^\]]*\]\(/.test(block),
    ) ??
    blocks[0] ??
    "";

  const plain = candidate
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\+\+([^+]+)\+\+/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (plain.length <= maxLength) return plain;

  const sliced = plain.slice(0, maxLength);
  const lastSpace = sliced.lastIndexOf(" ");
  const boundary =
    lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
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

export async function parseTxtToBlogInputs(
  filename: string,
  rawText: string,
  options: ParseTxtOptions,
): Promise<BlogInput[]> {
  return [await parseTxtToBlogInput(filename, rawText, options)];
}

function extractLeadingExcerpt(text: string): {
  excerpt?: string;
  remaining: string;
} {
  const blocks = text.split(/\n\s*\n/);
  const firstBlock = blocks[0]?.trim() ?? "";

  const firstBlockMatch = firstBlock.match(
    /^(?:\*{1,2}|__|\+\+|~~)?excerpt:(?:\*{1,2}|__|\+\+|~~)?\s*([\s\S]*)$/i,
  );
  if (firstBlockMatch) {
    const remaining = blocks.slice(1).join("\n\n").trim();
    const extracted = firstBlockMatch[1]
      .replace(/\+\+([^+]+)\+\+/g, "$1")
      .replace(/[*_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (remaining && extracted) {
      return { excerpt: extracted, remaining };
    }
  }

  return { remaining: text };
}

export async function parseTxtToBlogInput(
  filename: string,
  rawText: string,
  options: ParseTxtOptions,
): Promise<BlogInput> {
  const normalized = rawText
    .replace(/^\uFEFF/, "")
    .replace(/\u00A0/g, " ")
    .replace(/\u200B/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  if (!normalized) {
    throw new Error("File is empty.");
  }

  const title = titleFromFilename(filename);
  const supportsExcerpt = options.type === "article" || options.type === "note";
  const { excerpt: explicitExcerpt, remaining: body } = supportsExcerpt
    ? extractLeadingExcerpt(normalized)
    : { remaining: normalized };
  const slug = makeUniqueSlug(title, options.usedSlugs);
  const excerpt = supportsExcerpt ? explicitExcerpt || deriveExcerpt(body) : "";

  return {
    slug,
    title,
    excerpt,
    body,
    type: options.type,
    seriesTitle:
      options.type === "series"
        ? options.seriesTitle?.trim() || undefined
        : undefined,
    seriesPart: options.type === "series" ? options.seriesPart : undefined,
    seriesTotalParts:
      options.type === "series" ? options.seriesTotalParts : undefined,
    coverImageUrl: await generateRandomNatureCoverImageUrl(
      options.usedCoverImages,
    ),
    authorName: options.authorName?.trim() || "Sudheendra Chaitanya",
    status: "draft",
    published_at: null,
  };
}

function sanitizeParsedDocxInput(input: BlogInput): BlogInput {
  const trimmedBody = input.body.trim();
  return {
    ...input,
    title: input.title.replace(/\s+/g, " ").trim() || "Untitled draft",
    excerpt:
      input.type === "article" || input.type === "note"
        ? input.excerpt.replace(/\s+/g, " ").trim()
        : "",
    body: trimmedBody ? autoFormat(trimmedBody) : "",
  };
}

export async function parseDocxToBlogInputs(
  filename: string,
  arrayBuffer: ArrayBuffer,
  options: ParseTxtOptions,
): Promise<{ inputs: BlogInput[]; rawText: string }> {
  const rawText = await extractDocxText(arrayBuffer, options.type);
  if (!rawText.trim()) {
    throw new Error("File is empty.");
  }

  const parsedList = await parseTxtToBlogInputs(filename, rawText, options);
  return {
    rawText,
    inputs: parsedList.map(sanitizeParsedDocxInput),
  };
}

export async function bulkCreateDrafts(
  items: BulkUploadItem[],
  callbacks: BulkUploadProgressCallbacks = {},
): Promise<{ created: Blog[]; failed: { id: string; error: string }[] }> {
  const created: Blog[] = [];
  const failed: { id: string; error: string }[] = [];
  const usedCoverImages = new Set(
    items.map((item) => item.input.coverImageUrl).filter(Boolean) as string[],
  );

  for (const item of items) {
    callbacks.onItemStart?.(item.id);
    try {
      const shouldAutoFormat = item.autoFormat ?? true;
      const coverImageUrl =
        item.input.coverImageUrl ||
        (await generateRandomNatureCoverImageUrl(usedCoverImages));
      const blog = await createBlog(
        {
          ...item.input,
          coverImageUrl,
          status: "draft",
          published_at: null,
        },
        { autoFormat: shouldAutoFormat },
      );
      created.push(blog);
      callbacks.onItemSuccess?.(item.id, blog);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Could not save draft.";
      failed.push({ id: item.id, error: message });
      callbacks.onItemError?.(item.id, message);
    }
  }

  return { created, failed };
}
