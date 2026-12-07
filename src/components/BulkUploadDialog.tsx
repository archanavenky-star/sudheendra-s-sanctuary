import { useRef, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, CheckCircle2, FileText, Loader2, Trash2, Upload } from "lucide-react";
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
  isTxtFile,
  makeUniqueSlug,
  parseTxtToBlogInput,
} from "@/lib/bulk-upload";

type QueueStatus = "ready" | "processing" | "saved" | "error";

interface QueueItem {
  id: string;
  filename: string;
  input: BlogInput;
  slugEdited: boolean;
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

  const buildUsedSlugs = (extraItems: QueueItem[] = items) =>
    new Set([
      ...existingSlugs,
      ...extraItems.map((item) => item.input.slug).filter(Boolean),
    ]);

  const addFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const skippedNonTxt: string[] = [];
    const skippedEmpty: string[] = [];
    const usedSlugs = buildUsedSlugs();
    const added: QueueItem[] = [];

    for (const file of incoming) {
      if (!isTxtFile(file)) {
        skippedNonTxt.push(file.name);
        continue;
      }

      try {
        const text = await file.text();
        const parsed = parseTxtToBlogInput(file.name, text, {
          type: defaultType,
          authorName,
          seriesTitle,
          usedSlugs,
        });
        added.push({
          id: crypto.randomUUID(),
          filename: file.name,
          input: parsed,
          slugEdited: false,
          status: "ready",
        });
      } catch {
        skippedEmpty.push(file.name);
      }
    }

    if (added.length > 0) {
      setItems((prev) => applySeriesOrdering([...prev, ...added], defaultType, seriesTitle));
    }

    const messages: string[] = [];
    if (skippedNonTxt.length > 0) {
      messages.push(`Skipped non-.txt files: ${skippedNonTxt.join(", ")}`);
    }
    if (skippedEmpty.length > 0) {
      messages.push(`Skipped empty files: ${skippedEmpty.join(", ")}`);
    }
    setNotice(messages.length > 0 ? messages.join(" · ") : null);
  };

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

  const handleDefaultTypeChange = (value: BlogType) => {
    setDefaultType(value);
    setItems((prev) =>
      applySeriesOrdering(
        prev.map((item) =>
          item.status === "saved"
            ? item
            : {
                ...item,
                input: {
                  ...item.input,
                  type: value,
                  seriesTitle: value === "series" ? seriesTitle.trim() || undefined : undefined,
                  seriesPart: value === "series" ? item.input.seriesPart : undefined,
                  seriesTotalParts: value === "series" ? item.input.seriesTotalParts : undefined,
                },
              },
        ),
        value,
        seriesTitle,
      ),
    );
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

  const removeItem = (id: string) => {
    setItems((prev) => applySeriesOrdering(prev.filter((item) => item.id !== id), defaultType, seriesTitle));
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (uploading) return;
    void addFiles(event.dataTransfer.files);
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
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-3xl flex-col gap-5 overflow-hidden p-6">
        <DialogHeader>
          <DialogTitle className="font-heading text-3xl text-primary">Bulk upload drafts</DialogTitle>
          <DialogDescription>
            Select multiple <code>.txt</code> files. Each file is formatted and saved to Supabase as a draft.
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
          accept=".txt,text/plain"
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
          onDragOver={(e) => {
            e.preventDefault();
            if (!uploading) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-6 py-7 text-center transition-colors ${
            isDragging ? "border-primary bg-primary/5" : "border-border bg-muted/20 hover:border-primary/50"
          } ${uploading ? "pointer-events-none opacity-60" : ""}`}
        >
          <Upload className="h-6 w-6 text-primary/70" />
          <p className="mt-2 text-sm font-medium text-foreground">
            Drop <code>.txt</code> files here, or click to browse
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Titles are read from a leading <code># Heading</code> or the filename. All items are saved as drafts.
          </p>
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
                        onValueChange={(value) => updateItem(item.id, { type: value as BlogType })}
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
  );
};

export default BulkUploadDialog;
