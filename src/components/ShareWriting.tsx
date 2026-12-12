import { Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

type ShareWritingProps = {
  title: string;
  url?: string;
  className?: string;
};

export function buildShareUrl(
  url?: string,
  currentHref: string = typeof window !== "undefined"
    ? window.location.href
    : import.meta.env.VITE_DOMAIN_URL,
): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : import.meta.env.VITE_DOMAIN_URL;
  const current = new URL(currentHref, origin);
  const target = url ? new URL(url, origin) : new URL(current.toString());

  const samePath = target.pathname === current.pathname;
  const rawPage =
    target.searchParams.get("page") ??
    (samePath ? current.searchParams.get("page") : null);
  const parsedPage = rawPage ? Number(rawPage) : NaN;
  const hasPagedParam = Number.isInteger(parsedPage) && parsedPage > 1;

  const restEntries = Array.from(target.searchParams.entries()).filter(
    ([key]) => key !== "page",
  );

  target.search = "";
  if (hasPagedParam) {
    target.searchParams.set("page", String(parsedPage));
  }
  for (const [key, value] of restEntries) {
    target.searchParams.set(key, value);
  }

  return target.toString();
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand when Clipboard API is blocked or unfocused.
    }
  }

  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

const ShareWriting = ({ title, url, className }: ShareWritingProps) => {
  const share = async () => {
    const shareUrl = buildShareUrl(url);
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title, url: shareUrl });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        // Fall through to clipboard copy if Web Share is unavailable or rejected.
      }
    }

    const copied = await copyTextToClipboard(shareUrl);
    if (copied) {
      toast({
        title: "Link copied",
        description: "The writing’s link is ready to share.",
      });
      return;
    }

    toast({
      title: "Could not share",
      description: "Please copy the address from your browser.",
    });
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={share}
      className={`h-11 w-11 rounded-full text-primary hover:bg-primary/10 hover:text-primary ${className ?? ""}`}
      aria-label={`Share ${title}`}
      title="Share this writing"
    >
      <Share2 className="h-[18px] w-[18px]" strokeWidth={1.6} />
    </Button>
  );
};

export default ShareWriting;