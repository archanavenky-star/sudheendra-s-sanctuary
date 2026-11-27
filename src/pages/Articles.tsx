import { getArticlesByType } from "@/data/content";
import { useWritings } from "@/hooks/use-writings";
import { newestFirst } from "@/lib/reading";
import CollectionPage from "@/components/CollectionPage";
import bodhi from "@/assets/bodhi-leaf.png";

const Articles = () => {
  const { data: writings = [], isLoading, isError, refetch } = useWritings();
  const items = newestFirst(getArticlesByType(writings, "article"));

  return (
    <CollectionPage
      title="Articles"
      description="Standalone enquiries into life, awareness, and the ground beneath experience."
      items={items}
      emblem={<img src={bodhi} alt="" className="h-20 w-auto opacity-80" />}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => void refetch()}
    />
  );
};

export default Articles;
