import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

type DownloadArticleProps = {
  title: string;
  className?: string;
};

const DownloadArticle = ({ title, className }: DownloadArticleProps) => {
  const handleDownloadPdf = () => {
    if (typeof window === "undefined" || typeof window.print !== "function") {
      toast({
        title: "Download unavailable",
        description: "PDF export is not supported in this browser.",
      });
      return;
    }

    window.print();
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleDownloadPdf}
      className={`h-11 w-11 rounded-full text-primary hover:bg-primary/10 hover:text-primary print:hidden ${className ?? ""}`}
      aria-label={`Download ${title} as PDF`}
      title="Download as PDF"
    >
      <Download className="h-[18px] w-[18px]" strokeWidth={1.6} />
    </Button>
  );
};

export default DownloadArticle;
