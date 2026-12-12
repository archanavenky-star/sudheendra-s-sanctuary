import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, Download, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { slugify, type Blog, type BlogInput, type BlogType } from "@/lib/blog";
import {
  bulkCreateDrafts,
  isDocxFile,
  isSupportedBulkFile,
  makeUniqueSlug,
  parseDocxToBlogInputs,
  parseTxtToBlogInputs,
} from "@/lib/bulk-upload";

const SAMPLE_FILES: Array<{ type: BlogType; label: string; filename: string; href: string }> = [
  { type: "article", label: "Article sample", filename: "sample-article.txt", href: "/samples/sample-article.txt" },
  { type: "note", label: "Insight sample", filename: "sample-insights.txt", href: "/samples/sample-insights.txt" },
  { type: "series", label: "Series sample", filename: "sample-series.txt", href: "/samples/sample-series.txt" },
];

type QueueStatus = "ready" | "processing" | "saved" | "error";

interface QueueItem {
  id: string;
  filename: string;
  sourceFilename?: string;
  rawText?: string;
  input: BlogInput;
  slugEdited: boolean;
  autoFormat: boolean;
  status: QueueStatus;
  error?: string;
  createdBlog?: Blog;
}

interface BulkUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingSlugs: string[];
  onUploaded: (created: Blog[]) => void;
}

const BulkUploadDialog = ({
  open,
  onOpenChange,
  existingSlugs,
  onUploaded,
}: BulkUploadDialogProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [defaultType, setDefaultType] = useState<BlogType>("article");
  const [authorName, setAuthorName] = useState("Sudheendra Chaitanya");
  const [seriesTitle, setSeriesTitle] = useState("");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const dragDepthRef = useRef(0);
  const addFilesRef = useRef<(fileList: FileList | File[]) => Promise<void>>(async () => {});

  const buildUsedSlugs = (extraItems: QueueItem[] = items) =>
    new Set([
      ...existingSlugs,
      ...extraItems.map((item) => item.input.slug).filter(Boolean),
    ]);

  const readFileArrayBuffer = async (file: File): Promise<ArrayBuffer> => {
    if (typeof file.arrayBuffer === "function") {
      return file.arrayBuffer();
    }
    return new Response(file).arrayBuffer();
  };

  const addFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const skippedUnsupported: string[] = [];
    const skippedEmpty: string[] = [];
    const usedSlugs = buildUsedSlugs();
    const usedCoverImages = new Set(
      items.map((item) => item.input.coverImageUrl).filter(Boolean) as string[],
    );
    const added: QueueItem[] = [];

    for (const file of incoming) {
      if (!isSupportedBulkFile(file)) {
        skippedUnsupported.push(file.name);
        continue;
      }

      try {
        let rawText: string;
        let parsedList: BlogInput[];

        if (isDocxFile(file)) {
          const buffer = await readFileArrayBuffer(file);
          const parsedDocx = await parseDocxToBlogInputs(file.name, buffer, {
            type: defaultType,
            authorName,
            seriesTitle,
            usedSlugs,
            usedCoverImages,
          });
          rawText = parsedDocx.rawText;
          parsedList = parsedDocx.inputs;
        } else {
          rawText = await file.text();
          parsedList = parseTxtToBlogInputs(file.name, rawText, {
            type: defaultType,
            authorName,
            seriesTitle,
            usedSlugs,
            usedCoverImages,
          });
        }

        parsedList.forEach((parsed, index) => {
          added.push({
            id: crypto.randomUUID(),
            filename:
              parsedList.length > 1
                ? `${file.name} · Insight ${index + 1} of ${parsedList.length}`
                : file.name,
            sourceFilename: file.name,
            rawText: parsedList.length === 1 ? rawText : undefined,
            input: parsed,
            slugEdited: false,
            autoFormat: true,
            status: "ready",
          });
        });
      } catch {
        skippedEmpty.push(file.name);
      }
    }

    if (added.length > 0) {
      setItems((prev) => applySeriesOrdering([...prev, ...added], defaultType, seriesTitle));
    }

    const messages: string[] = [];
    if (skippedUnsupported.length > 0) {
      messages.push(`Skipped unsupported files (use .txt or .docx): ${skippedUnsupported.join(", ")}`);
    }
    if (skippedEmpty.length > 0) {
      messages.push(`Skipped empty or unreadable files: ${skippedEmpty.join(", ")}`);
    }
    setNotice(messages.length > 0 ? messages.join(" · ") : null);
  };

  addFilesRef.current = addFiles;

  useEffect(() => {
    if (!open) {
      dragDepthRef.current = 0;
      setIsDragging(false);
      return;
    }

    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current += 1;
      if (!uploading) setIsDragging(true);
    };

    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = uploading ? "none" : "copy";
      }
      if (!uploading) setIsDragging(true);
    };

    const onDragLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDragging(false);
      }
    };

    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
      if (!uploading && event.dataTransfer?.files?.length) {
        void addFilesRef.current(event.dataTransfer.files);
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);

    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [open, uploading]);

  const applySeriesOrdering = (
    list: QueueItem[],
    nextType: BlogType,
    nextSeriesTitle: string,
  ): QueueItem[] => {
    const seriesItems = list.filter(
      (item) => item.status !== "saved" && item.input.type === "series",
    );
    const total = seriesItems.length;
    let part = 0;

    return list.map((item) => {
      if (item.status === "saved" || item.input.type !== "series") {
        return item;
      }
      part += 1;
      return {
        ...item,
        input: {
          ...item.input,
          seriesTitle: nextSeriesTitle.trim() || item.input.seriesTitle || undefined,
          seriesPart: part,
          seriesTotalParts: nextType === "series" || total > 0 ? total : item.input.seriesTotalParts,
        },
      };
    });
  };

  const expandItemToType = (
    item: QueueItem,
    nextType: BlogType,
    usedSlugs: Set<string>,
  ): QueueItem[] => {
    if (item.status === "saved") return [item];

    if (item.rawText && item.sourceFilename) {
      const parsedList = parseTxtToBlogInputs(item.sourceFilename, item.rawText, {
        type: nextType,
        authorName: item.input.authorName || authorName,
        seriesTitle,
        usedSlugs,
      });
      if (parsedList.length > 1) {
        return parsedList.map((parsed, index) => ({
          id: index === 0 ? item.id : crypto.randomUUID(),
          filename: `${item.sourceFilename} · Insight ${index + 1} of ${parsedList.length}`,
          sourceFilename: item.sourceFilename,
          input: parsed,
          slugEdited: false,
          autoFormat: item.autoFormat,
          status: "ready",
        }));
      }
      if (parsedList.length === 1) {
        return [
          {
            ...item,
            slugEdited: false,
            input: {
              ...parsedList[0],
              coverImageUrl:
                item.input.coverImageUrl || parsedList[0].coverImageUrl,
            },
          },
        ];
      }
    }

    return [
      {
        ...item,
        input: {
          ...item.input,
          type: nextType,
          excerpt:
            nextType === "article" || nextType === "note"
              ? item.input.excerpt
              : "",
          seriesTitle: nextType === "series" ? seriesTitle.trim() || undefined : undefined,
          seriesPart: nextType === "series" ? item.input.seriesPart : undefined,
          seriesTotalParts: nextType === "series" ? item.input.seriesTotalParts : undefined,
        },
      },
    ];
  };

  const handleDefaultTypeChange = (value: BlogType) => {
    setDefaultType(value);
    setItems((prev) => {
      const usedSlugs = new Set([
        ...existingSlugs,
        ...prev.filter((item) => item.status === "saved").map((item) => item.input.slug),
      ]);
      const expanded = prev.flatMap((item) => expandItemToType(item, value, usedSlugs));
      return applySeriesOrdering(expanded, value, seriesTitle);
    });
  };

  const handleAuthorChange = (value: string) => {
    setAuthorName(value);
    setItems((prev) =>
      prev.map((item) =>
        item.status === "saved"
          ? item
          : { ...item, input: { ...item.input, authorName: value.trim() || "Sudheendra Chaitanya" } },
      ),
    );
  };

  const handleSeriesTitleChange = (value: string) => {
    setSeriesTitle(value);
    setItems((prev) =>
      prev.map((item) =>
        item.status === "saved" || item.input.type !== "series"
          ? item
          : { ...item, input: { ...item.input, seriesTitle: value.trim() || undefined } },
      ),
    );
  };

  const updateItem = (id: string, patch: Partial<BlogInput>, slugEdited?: boolean) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          slugEdited: slugEdited ?? item.slugEdited,
          status: item.status === "error" ? "ready" : item.status,
          error: undefined,
          input: { ...item.input, ...patch },
        };
      }),
    );
  };

  const changeItemType = (id: string, value: BlogType) => {
    setItems((prev) => {
      const usedSlugs = buildUsedSlugs(prev.filter((item) => item.id !== id));
      const next = prev.flatMap((item) =>
        item.id === id ? expandItemToType(item, value, usedSlugs) : [item],
      );
      return applySeriesOrdering(next, defaultType, seriesTitle);
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => applySeriesOrdering(prev.filter((item) => item.id !== id), defaultType, seriesTitle));
  };

  const pendingItems = items.filter((item) => item.status === "ready" || item.status === "error");
  const savedCount = items.filter((item) => item.status === "saved").length;
  const failedCount = items.filter((item) => item.status === "error").length;
  const completedCount = items.filter((item) => item.status === "saved" || item.status === "error").length;
  const progressValue = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  const startUpload = async () => {
    if (uploading || pendingItems.length === 0) return;

    const usedSlugs = new Set([
      ...existingSlugs,
      ...items.filter((item) => item.status === "saved").map((item) => item.input.slug),
    ]);

    const prepared = pendingItems.map((item) => {
      const uniqueSlug = makeUniqueSlug(item.input.slug || item.input.title, usedSlugs);
      return {
        id: item.id,
        filename: item.filename,
        autoFormat: item.autoFormat,
        input: { ...item.input, slug: uniqueSlug, status: "draft" as const, published_at: null },
      };
    });

    setItems((prev) =>
      prev.map((item) => {
        const match = prepared.find((entry) => entry.id === item.id);
        return match ? { ...item, input: match.input, error: undefined } : item;
      }),
    );

    setUploading(true);
    setNotice(null);

    const { created } = await bulkCreateDrafts(prepared, {
      onItemStart: (id) => {
        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status: "processing", error: undefined } : item)),
        );
      },
      onItemSuccess: (id, blog) => {
        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status: "saved", createdBlog: blog } : item)),
        );
      },
      onItemError: (id, message) => {
        setItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status: "error", error: message } : item)),
        );
      },
    });

    setUploading(false);
    if (created.length > 0) {
      onUploaded(created);
    }
  };

  const resetAll = () => {
    if (uploading) return;
    setItems([]);
    setNotice(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (uploading) return;
    onOpenChange(nextOpen);
  };

  return (
    <>
      {open &&
        isDragging &&
        !uploading &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-background/70 p-6 backdrop-blur-[2px]"
          >
            <div className="flex h-full w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-primary bg-primary/5 text-center shadow-2xl">
              <Upload className="h-10 w-10 text-primary" />
              <p className="mt-4 font-heading text-3xl text-primary">
                Drop <code>.txt</code> or <code>.docx</code> files anywhere
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Release to queue your files as drafts
              </p>
            </div>
          </div>,
          document.body,
        )}
      <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-3xl flex-col gap-5 overflow-hidden p-6">
        <DialogHeader>
          <DialogTitle className="font-heading text-3xl text-primary">Bulk upload drafts</DialogTitle>
          <DialogDescription>
            Select multiple <code>.txt</code> or <code>.docx</code> files. Each file is parsed cleanly, auto-formatted, and saved to Supabase as a draft.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Default type</Label>
            <Select value={defaultType} onValueChange={(value) => handleDefaultTypeChange(value as BlogType)} disabled={uploading}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="article">Article</SelectItem>
                <SelectItem value="note">Insight</SelectItem>
                <SelectItem value="series">Series</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-author">Author</Label>
            <Input
              id="bulk-author"
              value={authorName}
              onChange={(e) => handleAuthorChange(e.target.value)}
              disabled={uploading}
            />
          </div>
          {defaultType === "series" && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bulk-series-title">Series title</Label>
              <Input
                id="bulk-series-title"
                placeholder="e.g. Tat Tvam Asi"
                value={seriesTitle}
                onChange={(e) => handleSeriesTitleChange(e.target.value)}
                disabled={uploading}
              />
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.docx,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => !uploading && fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !uploading) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-6 py-7 text-center transition-colors ${
            isDragging ? "border-primary bg-primary/5" : "border-border bg-muted/20 hover:border-primary/50"
          } ${uploading ? "pointer-events-none opacity-60" : ""}`}
        >
          <Upload className="h-6 w-6 text-primary/70" />
          <p className="mt-2 text-sm font-medium text-foreground">
            Drop <code>.txt</code> or <code>.docx</code> files anywhere on the page, or click here to browse
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Titles are taken from each file’s name (with optional leading <code>Excerpt:</code> for articles and insights). All items are saved as drafts.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Download a sample <code>.txt</code> template:</span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_FILES.map((sample) => (
              <Button key={sample.type} type="button" variant="outline" size="sm" className="h-7 px-2.5 text-xs" asChild>
                <a href={sample.href} download={sample.filename}>
                  <Download className="mr-1.5 h-3 w-3" />
                  {sample.label}
                </a>
              </Button>
            ))}
          </div>
        </div>

        {notice && (
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {notice}
          </div>
        )}

        {items.length > 0 && (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {items.length} {items.length === 1 ? "file" : "files"} queued · {savedCount} saved
                {failedCount > 0 ? ` · ${failedCount} failed` : ""}
              </span>
              {!uploading && (
                <button
                  type="button"
                  onClick={resetAll}
                  className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  Clear list
                </button>
              )}
            </div>

            {uploading && <Progress value={progressValue} className="h-2" />}

            <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {items.map((item) => {
                const locked = uploading || item.status === "saved";
                return (
                  <div key={item.id} className="rounded-md border border-border bg-card/30 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-primary/60" />
                        <span className="truncate">{item.filename}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {item.status === "ready" && <Badge variant="secondary">Ready</Badge>}
                        {item.status === "processing" && (
                          <Badge variant="outline" className="gap-1">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Processing…
                          </Badge>
                        )}
                        {item.status === "saved" && (
                          <>
                            <Badge className="gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              Draft saved
                            </Badge>
                            {item.createdBlog && (
                              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                                <Link to={`/admin/blogs/${item.createdBlog.id}/edit`}>Edit</Link>
                              </Button>
                            )}
                          </>
                        )}
                        {item.status === "error" && (
                          <Badge variant="destructive" className="gap-1">
                            <AlertCircle className="h-3 w-3" />
                            Failed
                          </Badge>
                        )}
                        {!locked && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            title="Remove"
                            onClick={() => removeItem(item.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                          </Button>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid gap-2.5 sm:grid-cols-[1fr_180px_120px]">
                      <Input
                        value={item.input.title}
                        disabled={locked}
                        aria-label={`Title for ${item.filename}`}
                        onChange={(e) => {
                          const nextTitle = e.target.value;
                          updateItem(item.id, {
                            title: nextTitle,
                            slug: item.slugEdited ? item.input.slug : slugify(nextTitle) || item.input.slug,
                          });
                        }}
                      />
                      <Input
                        value={item.input.slug}
                        disabled={locked}
                        aria-label={`Slug for ${item.filename}`}
                        onChange={(e) => updateItem(item.id, { slug: slugify(e.target.value) }, true)}
                      />
                      <Select
                        value={item.input.type}
                        disabled={locked}
                        onValueChange={(value) => changeItemType(item.id, value as BlogType)}
                      >
                        <SelectTrigger aria-label={`Type for ${item.filename}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="article">Article</SelectItem>
                          <SelectItem value="note">Insight</SelectItem>
                          <SelectItem value="series">Series</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {item.error && (
                      <p className="mt-2 text-xs text-destructive">{item.error}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)} disabled={uploading}>
            {savedCount > 0 && pendingItems.length === 0 ? "Done" : "Close"}
          </Button>
          <Button
            type="button"
            disabled={uploading || pendingItems.length === 0}
            onClick={() => void startUpload()}
          >
            {uploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing {completedCount + 1} of {items.length}…
              </>
            ) : failedCount > 0 && savedCount > 0 ? (
              `Retry ${pendingItems.length} ${pendingItems.length === 1 ? "draft" : "drafts"}`
            ) : (
              `Process & save ${pendingItems.length || ""} ${pendingItems.length === 1 ? "draft" : "drafts"}`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
      </Dialog>
    </>
  );
};

export default BulkUploadDialog;
