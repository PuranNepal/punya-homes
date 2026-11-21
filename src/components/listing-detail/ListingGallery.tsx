"use client";

import { useEffect, useRef, useState } from "react";
import { ListingImage } from "@/components/listings/ListingImage";
import type { ListingMedia } from "@/domain/listing";

const FOCUSABLE = "button, a[href]";

/** Photo gallery: main image plus thumbnails on md+, a scroll-snap strip on mobile, and a full-screen viewer. */
export function ListingGallery({ media, title }: { media: ListingMedia[]; title: string }) {
  const [openAt, setOpenAt] = useState<number | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const n = media.length;
  const open = openAt !== null;

  function openViewer(index: number, opener: HTMLElement) {
    openerRef.current = opener;
    setOpenAt(index);
  }

  function close() {
    setOpenAt(null);
    openerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>("button")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenAt(null);
        openerRef.current?.focus();
      } else if (e.key === "ArrowRight") {
        setOpenAt((i) => (i === null ? i : (i + 1) % n));
      } else if (e.key === "ArrowLeft") {
        setOpenAt((i) => (i === null ? i : (i - 1 + n) % n));
      } else if (e.key === "Tab" && dialog) {
        const focusable = dialog.querySelectorAll<HTMLElement>(FOCUSABLE);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, n]);

  if (n === 0) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-surface-muted text-sm text-charcoal/70">
        No photos available
      </div>
    );
  }

  const thumbs = media.slice(1, 5);

  return (
    <div>
      {/* Mobile: horizontal scroll-snap strip of every photo. */}
      <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto md:hidden">
        {media.map((m, i) => (
          <button
            key={m.url}
            type="button"
            aria-label={`Open photo ${i + 1} of ${n}`}
            onClick={(e) => openViewer(i, e.currentTarget)}
            className="w-[85%] shrink-0 snap-center overflow-hidden rounded-2xl"
          >
            <ListingImage media={m} priority={i === 0} />
          </button>
        ))}
      </div>

      {/* md+: main image with up to four thumbnails. */}
      <div className="hidden gap-2 md:grid md:grid-cols-4 md:grid-rows-2">
        <button
          type="button"
          aria-label={`Open photo 1 of ${n}`}
          onClick={(e) => openViewer(0, e.currentTarget)}
          className={`overflow-hidden rounded-2xl ${thumbs.length > 0 ? "col-span-2 row-span-2" : "col-span-4 row-span-2"}`}
        >
          <ListingImage media={media[0]} priority />
        </button>
        {thumbs.map((m, i) => (
          <button
            key={m.url}
            type="button"
            aria-label={`Open photo ${i + 2} of ${n}`}
            onClick={(e) => openViewer(i + 1, e.currentTarget)}
            className="overflow-hidden rounded-xl"
          >
            <ListingImage media={m} />
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={(e) => openViewer(0, e.currentTarget)}
        className="mt-3 inline-flex min-h-11 items-center rounded-full border border-navy-900 px-5 text-sm font-semibold text-navy-900"
      >
        {`View all ${n} photos`}
      </button>

      {open && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`${title} photos`}
          className="fixed inset-0 z-50 flex flex-col bg-black text-white"
        >
          <div className="flex items-center justify-between px-4 py-3">
            <p aria-live="polite" className="text-sm font-semibold">{`${openAt + 1} / ${n}`}</p>
            <button type="button" onClick={close} className="min-h-11 min-w-11 px-3 text-sm font-semibold">
              Close
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
            <div className="w-full max-w-4xl overflow-hidden rounded-xl">
              <ListingImage media={media[openAt]} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-4">
            <button
              type="button"
              onClick={() => setOpenAt((openAt - 1 + n) % n)}
              className="min-h-11 rounded-full border border-white px-5 text-sm font-semibold"
            >
              Previous photo
            </button>
            <button
              type="button"
              onClick={() => setOpenAt((openAt + 1) % n)}
              className="min-h-11 rounded-full border border-white px-5 text-sm font-semibold"
            >
              Next photo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
