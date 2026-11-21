import { getEnv } from "@/server/config/env";
import { getDemoListings } from "@/server/listings/mock/demo-data";
import { renderDemoIllustration } from "@/server/listings/mock/illustration";

const FILE_PATTERN = /^(demo-\d{4})-([1-9]\d*)\.svg$/;

function notFound() {
  return new Response("Not found", { status: 404 });
}

/** Illustrations for fictional demo listings. Never served in production. */
export async function GET(_request: Request, ctx: { params: Promise<{ file: string }> }) {
  if (getEnv().APP_MODE === "production") return notFound();
  const match = FILE_PATTERN.exec((await ctx.params).file);
  if (!match) return notFound();
  const [, listingId, n] = match;
  const index = getDemoListings().findIndex((l) => l.ref.listingId === listingId);
  if (index === -1) return notFound();
  const listing = getDemoListings()[index]!;
  if (Number(n) > listing.media.length) return notFound();

  const svg = renderDemoIllustration({
    seed: (index + 1) * 31 + Number(n),
    propertyType: listing.propertyType,
    label: listing.mlsId ?? listingId!,
  });
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, max-age=86400" },
  });
}
