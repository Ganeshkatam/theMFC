import React from "react";
import type { Metadata } from "next";
import { readGallerySafe } from "@/lib/store";
import { GalleryPageClient } from "@/components/gallery/GalleryPageClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Food Gallery — Inside MFC",
  description:
    "Real food. Real place. Verified photographs from Manikanta Food Court.",
};

export default async function GalleryPage() {
  const result = await readGallerySafe(60);
  return (
    <GalleryPageClient
      images={result.images}
      error={result.ok ? null : result.error}
    />
  );
}
