"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Reveal } from "@/components/ui/motion-reveal";
import {
  resolveBackendMediaUrl,
  type PortfolioProjectDto,
} from "@/lib/api";

type CategoryFilter =
  | "All Projects"
  | "Outdoor Media"
  | "Indoor Media"
  | "Conventional Media"
  | "LED Rental";

const CATEGORIES: CategoryFilter[] = [
  "All Projects",
  "Outdoor Media",
  "Indoor Media",
  "Conventional Media",
  "LED Rental",
];

export interface ShowcaseProjectItem {
  id: string;
  sectorLabel: string;
  title: string;
  specBadge: string;
  category: Exclude<CategoryFilter, "All Projects">;
  imageUrl: string;
}

const CURATED_FIGMA_PROJECTS: ShowcaseProjectItem[] = [
  {
    id: "edge-bali-outdoor",
    sectorLabel: "HOSPITALITY & RESORT",
    title: "The Edge Bali – LED Lighting Indoor & Outdoor",
    specBadge: "LED P3.9 / Ambient IP65",
    category: "Outdoor Media",
    imageUrl: "/figma/hero-slide-1.png",
  },
  {
    id: "edge-bali-ballroom",
    sectorLabel: "BALLROOM & ACOUSTIC",
    title: "The Edge Bali – LED Lighting Indoor & Outdoor (Lounge & Ballroom)",
    specBadge: "Fine Pitch & DMX System",
    category: "Indoor Media",
    imageUrl: "/figma/about-photo-2.png",
  },
  {
    id: "bsj-auditorium",
    sectorLabel: "EDUCATION & SPORTS ARENA",
    title: "British School Jakarta – Field & Auditorium LED Lighting",
    specBadge: "High Mast LED & Screen",
    category: "Outdoor Media",
    imageUrl: "/figma/hero-slide-3.png",
  },
  {
    id: "sudirman-lightbox",
    sectorLabel: "COMMERCIAL CORRIDOR",
    title: "Sudirman Architectural Lightbox & Display Corridor",
    specBadge: "Backlit Static Lightbox",
    category: "Conventional Media",
    imageUrl: "/figma/about-photo-1.png",
  },
  {
    id: "paskal-stage",
    sectorLabel: "EXHIBITION & ATRIUM",
    title: "Paskal 23 Bandung – Atrium Stage Multimedia LED",
    specBadge: "Modular Stage Cabinet",
    category: "LED Rental",
    imageUrl: "/figma/about-photo-3.png",
  },
];

function mapPortfolioToShowcase(
  portfolios: PortfolioProjectDto[],
): ShowcaseProjectItem[] {
  return portfolios.map((p, idx) => {
    const resolved = resolveBackendMediaUrl(p.imageUrl);
    const fallbackImages = [
      "/figma/hero-slide-2.png",
      "/figma/about-photo-2.png",
      "/figma/hero-slide-4.png",
    ];
    const lowerTitle = p.title.toLowerCase();
    const inferredCategory: Exclude<CategoryFilter, "All Projects"> =
      lowerTitle.includes("indoor")
        ? "Indoor Media"
        : lowerTitle.includes("lightbox")
          ? "Conventional Media"
          : "Outdoor Media";

    return {
      id: p.id,
      sectorLabel: (
        p.clientName ||
        p.location ||
        "ENTERPRISE DEPLOYMENT"
      ).toUpperCase(),
      title: p.title,
      specBadge: p.location
        ? `${p.location} · Verified SLA`
        : "LED Display System",
      category: inferredCategory,
      imageUrl:
        resolved &&
        !resolved.endsWith("/portfolio-jakarta.jpg") &&
        !resolved.endsWith("/portfolio-bandung.jpg")
          ? resolved
          : fallbackImages[idx % fallbackImages.length],
    };
  });
}

export function ProjectShowcase({
  cmsPortfolios = [],
}: {
  cmsPortfolios?: PortfolioProjectDto[];
}) {
  const [selectedCategory, setSelectedCategory] =
    useState<CategoryFilter>("All Projects");
  const [pageIndex, setPageIndex] = useState(0);

  const allProjects = useMemo(() => {
    const fromCms = mapPortfolioToShowcase(cmsPortfolios);
    return [...CURATED_FIGMA_PROJECTS, ...fromCms];
  }, [cmsPortfolios]);

  const filtered = useMemo(() => {
    if (selectedCategory === "All Projects") return allProjects;
    return allProjects.filter((item) => item.category === selectedCategory);
  }, [allProjects, selectedCategory]);

  const pageSize = 3;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(pageIndex, totalPages - 1);
  const visibleItems = filtered.slice(
    safePage * pageSize,
    safePage * pageSize + pageSize,
  );

  const handleCategoryChange = (cat: CategoryFilter) => {
    setSelectedCategory(cat);
    setPageIndex(0);
  };

  return (
    <section
      id="projects"
      className="w-full overflow-hidden bg-[#eff4ff] py-14 lg:py-16"
    >
      <div className="mx-auto flex max-w-[1140px] flex-col items-center gap-7 px-5 sm:px-8">
        <Reveal className="flex max-w-2xl flex-col items-center gap-1.5 text-center">
          <div className="relative h-9 w-10">
            <img
              src="/figma/project-badge-icon.svg"
              alt=""
              className="h-full w-full object-contain"
            />
          </div>
          <h2 className="text-2xl font-extrabold tracking-[-0.8px] text-[#141c27] sm:text-3xl">
            Our Project
          </h2>
          <div className="h-1 w-12 rounded-full bg-[#f25f22]" />
          <p className="pt-1 text-sm leading-relaxed text-[#555d68] sm:text-[15px]">
            Implementasi teknologi display dan audio visual di berbagai landmark
            prestisius, pusat perbelanjaan, gedung korporat, dan sarana edukasi
            nasional.
          </p>
        </Reveal>

        <Reveal
          delayMs={80}
          className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl bg-[#e1e8f7] p-1"
        >
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryChange(cat)}
                className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-bold tracking-[0.1px] transition-all duration-300 ${
                  active
                    ? "bg-[#f25f22] text-white shadow-xs"
                    : "text-[#141c27] hover:bg-white/60"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </Reveal>

        <div
          key={`${selectedCategory}-${safePage}`}
          className="animate-hero-text grid w-full grid-cols-1 gap-5 md:grid-cols-3"
        >
          {visibleItems.map((proj) => (
            <article
              key={proj.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-[#e4e7ec]/70 bg-white shadow-2xs transition-all duration-300 hover:-translate-y-1 hover:shadow-md"
            >
              <div className="relative h-[180px] w-full overflow-hidden bg-[#e6eefd]">
                <img
                  src={proj.imageUrl}
                  alt={proj.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#141c27]/40 via-transparent to-transparent" />
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div className="space-y-1">
                  <p className="text-[10.5px] font-bold tracking-[1.1px] uppercase text-[#f25f22]">
                    {proj.sectorLabel}
                  </p>
                  <h3 className="text-[15px] font-bold leading-snug tracking-[-0.15px] text-[#141c27]">
                    {proj.title}
                  </h3>
                </div>

                <div className="flex items-center justify-between pt-4">
                  <span className="font-mono text-[11px] font-medium text-[#555d68]">
                    {proj.specBadge}
                  </span>
                  <Link
                    href="/contact"
                    aria-label={`Konsultasi proyek ${proj.title}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full transition-transform duration-300 group-hover:translate-x-0.5 hover:bg-[#eff4ff]"
                  >
                    <img
                      src="/figma/project-card-arrow.svg"
                      alt=""
                      className="h-3 w-3"
                    />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="flex flex-col items-center gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Previous projects"
              onClick={() =>
                setPageIndex((p) => (p - 1 + totalPages) % totalPages)
              }
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white shadow-2xs transition-transform hover:-translate-x-0.5 hover:bg-gray-50"
            >
              <img src="/figma/carousel-prev.svg" alt="" className="h-2.5 w-1.5" />
            </button>

            <div className="flex items-center gap-1.5">
              {Array.from({ length: totalPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Halaman proyek ${idx + 1}`}
                  onClick={() => setPageIndex(idx)}
                  className={`cursor-pointer rounded-full transition-all ${
                    idx === safePage
                      ? "h-2.5 w-5 bg-[#f25f22]"
                      : "h-2 w-2 bg-[#dbe3f2]"
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              aria-label="Next projects"
              onClick={() => setPageIndex((p) => (p + 1) % totalPages)}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-white shadow-2xs transition-transform hover:translate-x-0.5 hover:bg-gray-50"
            >
              <img src="/figma/carousel-next.svg" alt="" className="h-2.5 w-1.5" />
            </button>
          </div>

          <Link
            href="/contact"
            className="group inline-flex items-center gap-1.5 rounded-lg bg-white px-6 py-2 text-xs font-bold tracking-[0.14px] text-[#f25f22] shadow-2xs transition-all hover:-translate-y-0.5 hover:shadow-sm"
          >
            <span>Others Project</span>
            <img
              src="/figma/icon-external.svg"
              alt=""
              className="h-3 w-3 transition-transform duration-300 group-hover:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </section>
  );
}
