import Image from "next/image";
import type { ListingMedia } from "@/domain/listing";

export function ListingImage({ media, priority }: { media: ListingMedia | undefined; priority?: boolean }) {
  if (!media) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center bg-surface-muted text-sm text-charcoal/70">
        No image available
      </div>
    );
  }
  return (
    <div className="relative aspect-[4/3] bg-surface-muted">
      <Image
        src={media.url}
        alt={media.alt}
        fill
        priority={priority}
        sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
        unoptimized={media.url.endsWith(".svg")}
        className="object-cover"
      />
    </div>
  );
}
