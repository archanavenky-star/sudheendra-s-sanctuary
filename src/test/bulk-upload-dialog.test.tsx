import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import JSZip from "jszip";
import BulkUploadDialog from "@/components/BulkUploadDialog";
import { parseTxtToBlogInputs } from "@/lib/bulk-upload";

const createDropEvent = (type: string, files: File[]) => {
  const event = new Event(type, { bubbles: true, cancelable: true }) as Event & {
    dataTransfer: { types: string[]; files: File[]; dropEffect: string };
  };
  event.dataTransfer = {
    types: ["Files"],
    files,
    dropEffect: "none",
  };
  return event;
};

describe("BulkUploadDialog full-page drop zone", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows full-page drop overlay and queues .txt files dropped anywhere when open", async () => {
    const file = new File(["# Quiet Mind\n\nStillness is here."], "quiet-mind.txt", {
      type: "text/plain",
    });
    Object.defineProperty(file, "text", {
      value: async () => "# Quiet Mind\n\nStillness is here.",
    });

    render(
      <MemoryRouter>
        <BulkUploadDialog
          open
          onOpenChange={vi.fn()}
          existingSlugs={[]}
          onUploaded={vi.fn()}
        />
      </MemoryRouter>,
    );

    fireEvent(window, createDropEvent("dragenter", []));
    expect(screen.getByText(/Drop/i, { selector: "p.font-heading" })).toBeInTheDocument();

    fireEvent(window, createDropEvent("drop", [file]));

    await waitFor(() => {
      expect(screen.getByDisplayValue("quiet mind")).toBeInTheDocument();
    });
  });

  it("does not accept page-level drops when the dialog is closed", () => {
    const file = new File(["Hidden content"], "hidden.txt", {
      type: "text/plain",
    });

    render(
      <MemoryRouter>
        <BulkUploadDialog
          open={false}
          onOpenChange={vi.fn()}
          existingSlugs={[]}
          onUploaded={vi.fn()}
        />
      </MemoryRouter>,
    );

    const dropEvent = createDropEvent("drop", [file]);
    fireEvent(window, dropEvent);
    expect(dropEvent.defaultPrevented).toBe(false);
  });

  it("renders downloadable sample .txt links for article, insight, and series that parse cleanly", () => {
    render(
      <MemoryRouter>
        <BulkUploadDialog
          open
          onOpenChange={vi.fn()}
          existingSlugs={[]}
          onUploaded={vi.fn()}
        />
      </MemoryRouter>,
    );

    const expected = [
      { label: "Article sample", file: "sample-article.txt", type: "article" as const, count: 1 },
      { label: "Insight sample", file: "sample-insights.txt", type: "note" as const, count: 1 },
      { label: "Series sample", file: "sample-series.txt", type: "series" as const, count: 1 },
    ];

    for (const item of expected) {
      const link = screen.getByRole("link", { name: item.label });
      expect(link).toHaveAttribute("href", `/samples/${item.file}`);
      expect(link).toHaveAttribute("download", item.file);

      const content = fs.readFileSync(
        path.resolve(process.cwd(), "public", "samples", item.file),
        "utf8",
      );
      const parsed = parseTxtToBlogInputs(item.file, content, {
        type: item.type,
        seriesTitle: item.type === "series" ? "The Nature of Awareness" : undefined,
        usedSlugs: new Set(),
      });
      expect(parsed).toHaveLength(item.count);
      if (item.type === "article" || item.type === "note") {
        expect(parsed[0].excerpt).not.toBe("");
        expect(parsed[0].body).not.toContain("Excerpt:");
      } else {
        expect(parsed.every((entry) => entry.excerpt === "")).toBe(true);
      }
    }
  });

  it("queues and sanitizes dropped .docx files alongside .txt files", async () => {
    const zip = new JSZip();
    zip.file(
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
    );
    zip.file(
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
    );
    zip.file(
      "word/document.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t># Morning Stillness</w:t></w:r></w:p>
    <w:p><w:r><w:t>Awareness rests easily.</w:t></w:r></w:p>
  </w:body>
</w:document>`,
    );

    const buffer = await zip.generateAsync({ type: "arraybuffer" });
    const docxFile = new File([buffer], "morning-stillness.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    Object.defineProperty(docxFile, "arrayBuffer", {
      value: async () => buffer,
    });

    render(
      <MemoryRouter>
        <BulkUploadDialog
          open
          onOpenChange={vi.fn()}
          existingSlugs={[]}
          onUploaded={vi.fn()}
        />
      </MemoryRouter>,
    );

    fireEvent(window, createDropEvent("drop", [docxFile]));

    await waitFor(() => {
      expect(screen.getByDisplayValue("morning stillness")).toBeInTheDocument();
      expect(screen.getByDisplayValue("morning-stillness")).toBeInTheDocument();
    });
  });
});
