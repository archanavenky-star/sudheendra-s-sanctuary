import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import * as writingsHook from "@/hooks/use-writings";
import ReadingPage from "@/pages/ReadingPage";
import { buildPdfFilename, generateArticlePdfBlob } from "@/lib/pdf";
import type { Article } from "@/data/content";

const sampleArticle: Article = {
  id: "art-1",
  slug: "stillness-in-motion",
  title: "stillness in motion",
  excerpt: "Quiet inquiry.",
  date: "13 December 2026",
  published_at: "2026-12-13T00:00:00Z",
  authorName: "Sudheendra Chaitanya",
  type: "article",
  body: [
    "## Opening Note",
    "",
    "Observe with **quiet** *patience*, ++clarity++, and ~~noise~~.",
    "",
    "> Silence listens before words.",
    "",
    "- First point",
    "- Second point",
  ].join("\n"),
};

describe("ReadingPage PDF download", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.scrollTo = vi.fn();
  });

  it("generates a valid PDF blob containing the formatted article text", async () => {
    const blob = await generateArticlePdfBlob(sampleArticle);
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(100);

    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("0.984 0.965 0.918 rg 0 0 595.28 841.89 re f");
    expect(text).toContain("0.180 0.153 0.141 rg");
    expect(text).toContain("Stillness in Motion");
    expect(text).toContain("Opening Note");
    expect(text).toContain("Observe with quiet patience, clarity, and noise.");
    expect(text.trim().endsWith("%%EOF")).toBe(true);
  });

  it("handles coverImageUrl gracefully and produces a valid cream-themed PDF blob", async () => {
    const blob = await generateArticlePdfBlob({
      ...sampleArticle,
      coverImageUrl: "https://example.com/cover.jpg",
    });
    expect(blob.type).toBe("application/pdf");

    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("0.984 0.965 0.918 rg 0 0 595.28 841.89 re f");
    expect(text.trim().endsWith("%%EOF")).toBe(true);
  });

  it("includes the series name and part details in the generated PDF for series writings", async () => {
    const blob = await generateArticlePdfBlob({
      ...sampleArticle,
      type: "series",
      seriesTitle: "the nature of awareness",
      seriesPart: 2,
      seriesTotalParts: 5,
    });
    expect(blob.type).toBe("application/pdf");

    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(text).toContain("Series - The Nature of Awareness - Part 2 of 5");
    expect(text).toContain("Stillness in Motion");
    expect(
      buildPdfFilename({
        ...sampleArticle,
        type: "series",
        seriesTitle: "The Nature of Awareness",
      }),
    ).toBe("the-nature-of-awareness-stillness-in-motion.pdf");
    expect(
      buildPdfFilename({
        ...sampleArticle,
        type: "series",
        slug: "the-nature-of-awareness-part-2",
        seriesTitle: "The Nature of Awareness",
      }),
    ).toBe("the-nature-of-awareness-part-2.pdf");
  });

  it("renders a PDF download button on ReadingPage and downloads <slug>.pdf on click", async () => {
    vi.spyOn(writingsHook, "useWritings").mockReturnValue({
      data: [sampleArticle],
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof writingsHook.useWritings>);

    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    const createObjectUrlSpy = vi.fn().mockReturnValue("blob:http://localhost/article-pdf");
    const revokeObjectUrlSpy = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      writable: true,
      value: createObjectUrlSpy,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      writable: true,
      value: revokeObjectUrlSpy,
    });
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    let capturedDownloadAttr = "";
    const originalCreateElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation(((
      tagName: string,
      options?: ElementCreationOptions,
    ) => {
      const el = originalCreateElement(tagName, options);
      if (tagName.toLowerCase() === "a") {
        Object.defineProperty(el, "download", {
          configurable: true,
          get: () => capturedDownloadAttr,
          set: (val: string) => {
            capturedDownloadAttr = val;
          },
        });
      }
      return el;
    }) as typeof document.createElement);

    try {
      const queryClient = new QueryClient();
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={["/read/stillness-in-motion"]}>
            <Routes>
              <Route path="/read/:slug" element={<ReadingPage />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>,
      );

      const downloadButton = screen.getByRole("button", {
        name: /Download Stillness in Motion as PDF/i,
      });
      fireEvent.click(downloadButton);

      await waitFor(() => {
        expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
        expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      });
      expect(capturedDownloadAttr).toBe("stillness-in-motion.pdf");
      expect(createObjectUrlSpy.mock.calls[0][0]).toBeInstanceOf(Blob);
      expect((createObjectUrlSpy.mock.calls[0][0] as Blob).type).toBe(
        "application/pdf",
      );
      expect(revokeObjectUrlSpy).not.toThrow();
    } finally {
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        writable: true,
        value: originalCreateObjectUrl,
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        writable: true,
        value: originalRevokeObjectUrl,
      });
    }
  });
});
