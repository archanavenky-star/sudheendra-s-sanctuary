import { Button } from "@/components/ui/button";

interface PagePaginationProps {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  className?: string;
}

const PagePagination = ({
  page,
  pageCount,
  onPageChange,
  className = "py-10",
}: PagePaginationProps) => {
  if (pageCount <= 1) return null;

  return (
    <nav
      aria-label="Pagination"
      className={`flex items-center justify-center gap-5 ${className}`}
    >
      <Button
        type="button"
        variant="ghost"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className="min-h-11 rounded-none px-2 text-xs uppercase tracking-[0.14em] text-primary"
      >
        Previous
      </Button>
      <span aria-live="polite" className="text-xs text-muted-foreground">
        Page {page} of {pageCount}
      </span>
      <Button
        type="button"
        variant="ghost"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
        className="min-h-11 rounded-none px-2 text-xs uppercase tracking-[0.14em] text-primary"
      >
        Next
      </Button>
    </nav>
  );
};

export default PagePagination;
