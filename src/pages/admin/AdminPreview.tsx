import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import PageMeta from "@/components/PageMeta";
import { useWritings } from "@/hooks/use-writings";
import { getAdminBlog, type Blog } from "@/lib/blog";
import {
  blogInputToPreviewArticle,
  loadBlogPreviewDraft,
} from "@/lib/blog-preview";
import { ReadingArticleView } from "@/pages/ReadingPage";

const AdminPreview = () => {
  const { id } = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams();
  const previewKey = searchParams.get("key") ?? "";

  const draftRecord = previewKey ? loadBlogPreviewDraft(previewKey) : null;
  const draftArticle = draftRecord
    ? blogInputToPreviewArticle(draftRecord.form, id ?? draftRecord.id)
    : null;

  const { data: writings = [] } = useWritings();
  const [savedBlog, setSavedBlog] = useState<Blog | null>(null);
  const [loading, setLoading] = useState(!draftArticle && Boolean(id));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (draftArticle || !id) {
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    void getAdminBlog(id)
      .then((blog) => {
        if (!active) return;
        setSavedBlog(blog ?? null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Could not load this preview.",
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [draftArticle, id]);

  const article = draftArticle ?? savedBlog;

  if (loading) {
    return (
      <>
        <PageMeta title="Opening preview" />
        <div className="py-24 text-center">
          <p className="font-heading text-2xl italic text-muted-foreground">
            Opening the preview…
          </p>
        </div>
      </>
    );
  }

  if (error) {
    return (
      <>
        <PageMeta title="Unable to load preview" />
        <div className="py-24 text-center">
          <p className="font-heading text-2xl italic text-muted-foreground">
            {error}
          </p>
          <Link
            to={id ? `/admin/blogs/${id}/edit` : "/admin/blogs/new"}
            className="mt-6 inline-block min-h-11 py-3 text-sm text-primary"
          >
            Return to editor →
          </Link>
        </div>
      </>
    );
  }

  if (!article) {
    return (
      <>
        <PageMeta title="Preview not found" />
        <div className="py-20 text-center">
          <p className="font-heading text-2xl text-muted-foreground">
            This preview could not be loaded. Open it again from the editor.
          </p>
          <Link
            to={id ? `/admin/blogs/${id}/edit` : "/admin/blogs"}
            className="mt-6 inline-block min-h-11 py-3 text-sm text-primary"
          >
            Return to editor →
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="border-b border-primary/20 bg-primary/[0.04] px-6 py-2.5 text-center text-xs uppercase tracking-[0.16em] text-primary">
        Preview mode · Matches published reading page
      </div>
      <ReadingArticleView article={article} writings={writings} isPreview />
    </>
  );
};

export default AdminPreview;
