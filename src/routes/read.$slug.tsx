import { data, Link, useLoaderData } from "react-router";
import type { LoaderFunctionArgs, MetaFunction } from "react-router";
import { ReadingArticleView } from "@/pages/ReadingPage";
import {
  buildWritingMetaTags,
  fetchWritingForSsr,
  SSR_CDN_CACHE_HEADERS,
  type RuntimeEnv,
  type SsrWritingPayload,
} from "@/lib/server-blog";

export function headers() {
  return SSR_CDN_CACHE_HEADERS;
}

export async function loader({ params, request, context }: LoaderFunctionArgs) {
  const slug = params.slug ?? "";
  const cfEnv = (
    context as { cloudflare?: { env?: RuntimeEnv } } | undefined
  )?.cloudflare?.env;
  const payload = await fetchWritingForSsr(slug, cfEnv);

  if (!payload) {
    return data(
      { payload: null as SsrWritingPayload | null, requestUrl: request.url },
      {
        status: 404,
        headers: {
          "Cache-Control": "public, max-age=30, s-maxage=60",
        },
      },
    );
  }

  return data(
    { payload, requestUrl: request.url },
    { headers: SSR_CDN_CACHE_HEADERS },
  );
}

export const meta: MetaFunction<typeof loader> = ({ data: loaderData }) =>
  buildWritingMetaTags(
    loaderData?.payload?.article ?? null,
    loaderData?.requestUrl,
  );

export default function DynamicWritingRoute() {
  const { payload } = useLoaderData<typeof loader>();

  if (!payload) {
    return (
      <div className="py-20 text-center">
        <p className="font-heading text-2xl text-muted-foreground">
          This writing could not be found.
        </p>
        <Link
          to="/"
          className="mt-6 inline-block min-h-11 py-3 text-sm text-primary"
        >
          Return home →
        </Link>
      </div>
    );
  }

  return (
    <ReadingArticleView
      article={payload.article}
      writings={payload.siblings}
    />
  );
}
