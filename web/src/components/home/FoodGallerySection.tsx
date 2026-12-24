import React from "react";
import { Camera } from "lucide-react";

const GALLERY_ITEMS = [
  {
    src: "/images/hero-spread.webp",
    alt: "MFC restaurant table spread with biryani, butter chicken, tandoori kababs, burger, and mint-lime drink",
    span: "md:col-span-2 md:row-span-2",
  },
  {
    src: "/images/categories/biryani.webp",
    alt: "Aromatic Hyderabadi chicken dum biryani",
    span: "",
  },
  {
    src: "/images/categories/kababs.webp",
    alt: "Charcoal-grilled tandoori chicken kababs",
    span: "",
  },
  {
    src: "/images/experience-dining.webp",
    alt: "Warm family dining interior at Manikanta Food Court",
    span: "md:col-span-2",
  },
  {
    src: "/images/categories/curries.webp",
    alt: "Rich Indian masala curry served warm",
    span: "",
  },
  {
    src: "/images/categories/noodles.webp",
    alt: "Wok-tossed Indo-Chinese noodles",
    span: "",
  },
];

export function FoodGallerySection() {
  return (
    <section
      id="gallery"
      aria-label="Food Gallery and Restaurant Atmosphere"
      className="bg-[#FFFDF9] py-14 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#D95B16]" aria-hidden="true" />
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#D95B16] sm:text-xs">
              From Our Kitchen
            </span>
          </div>
          <h2 className="mt-2 font-serif text-3xl font-bold tracking-tight text-[#2A1810] sm:text-4xl">
            Food Gallery
          </h2>
          <p className="mt-2 text-sm text-[#4B3A32] sm:text-[15px]">
            A glimpse at our freshly prepared dishes and welcoming dining space.
          </p>
        </div>

        <div className="mt-8 grid auto-rows-[200px] grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 md:auto-rows-[190px]">
          {GALLERY_ITEMS.map((item) => (
            <figure
              key={item.src}
              className={`group relative overflow-hidden rounded-2xl border border-[#EFE3D7] bg-[#F6ECE2] ${item.span}`}
            >
              <img
                src={item.src}
                alt={item.alt}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
