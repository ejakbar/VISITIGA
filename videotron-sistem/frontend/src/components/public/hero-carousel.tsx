"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { SmartFillImage } from "@/components/public/optimized-media";

export interface HeroSlide {
  image: string;
  badge?: string;
  headlineTop: string;
  headlineBottom: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  active?: boolean;
}

export interface HeroCarouselConfig {
  autoplay?: boolean;
  intervalSeconds?: number;
  showIndicators?: boolean;
  showArrows?: boolean;
  transitionStyle?: "kenburns" | "fade";
}

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    image: "/figma/hero-slide-1.png",
    headlineTop: "JASA SERVIS VIDEOTRON",
    headlineBottom: "VIDEOWALL & PROJECTOR",
    ctaLabel: "DISCOVER OUR SERVICES",
    ctaHref: "/our-services",
  },
  {
    image: "/figma/hero-slide-2.png",
    headlineTop: "PEMELIHARAAN BERKALA",
    headlineBottom: "& KALIBRASI MODUL LED",
    ctaLabel: "DISCOVER OUR SERVICES",
    ctaHref: "/our-services",
  },
  {
    image: "/figma/hero-slide-3.png",
    headlineTop: "INTEGRASI COMMAND ROOM",
    headlineBottom: "& DISPLAY KORPORASI",
    ctaLabel: "DISCOVER OUR SERVICES",
    ctaHref: "/our-services",
  },
  {
    image: "/figma/hero-slide-4.png",
    headlineTop: "DUKUNGAN TEKNISI RESMI",
    headlineBottom: "SELURUH INDONESIA",
    ctaLabel: "DISCOVER OUR SERVICES",
    ctaHref: "/our-services",
  },
];

export function HeroCarousel({
  cmsTitle,
  cmsSubtitle,
  cmsSlides,
  carouselConfig,
}: {
  cmsTitle?: string | null;
  cmsSubtitle?: string | null;
  cmsSlides?: HeroSlide[] | null;
  carouselConfig?: HeroCarouselConfig | null;
}) {
  const activeCmsSlides = cmsSlides?.filter((s) => s.active !== false);
  const slides =
    activeCmsSlides && activeCmsSlides.length > 0
      ? activeCmsSlides
      : DEFAULT_HERO_SLIDES;
  const [activeIndex, setActiveIndex] = useState(0);
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  const autoplay = carouselConfig?.autoplay !== false;
  const intervalMs = Math.max(
    3000,
    Math.min(15000, (carouselConfig?.intervalSeconds ?? 6) * 1000),
  );
  const showIndicators = carouselConfig?.showIndicators !== false;
  const showArrows = carouselConfig?.showArrows !== false;
  const useKenBurns = carouselConfig?.transitionStyle !== "fade";

  useEffect(() => {
    if (!autoplay || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [autoplay, intervalMs, slides.length]);

  const current = slides[activeIndex % slides.length] ?? slides[0];
  const slideSubtitle =
    current.subtitle?.trim() ||
    (activeIndex === 0 ? (cmsSubtitle ?? cmsTitle) : undefined);
  const primaryLabel = current.ctaLabel?.trim() || "DISCOVER OUR SERVICES";
  const primaryHref = current.ctaHref?.trim() || "/our-services";
  const secondaryLabel = current.secondaryCtaLabel?.trim();
  const secondaryHref = current.secondaryCtaHref?.trim() || "/contact";

  return (
    <section className="group/hero relative h-[510px] w-full overflow-hidden bg-[#0f172a] sm:h-[555px] lg:h-[600px]">
      {slides.map((slide, idx) => {
        const currentIdx = activeIndex % slides.length;
        const isActive = idx === currentIdx;
        const nextIdx = (currentIdx + 1) % slides.length;
        // Tunda render slide selain slide utama hingga setelah hidrasi agar tidak membebani LCP
        if (!hasHydrated && !isActive) return null;
        const shouldEagerPrewarm = isActive || (hasHydrated && idx === nextIdx);
        return (
          <div
            key={`${slide.image}-${idx}`}
            className={`absolute inset-0 transition-opacity duration-1000 ${
              isActive ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
          >
            {(shouldEagerPrewarm || isActive) && (
              <SmartFillImage
                src={slide.image}
                alt={`${slide.headlineTop} ${slide.headlineBottom}`}
                sizes="100vw"
                priority={idx === 0}
                quality={80}
                className={`object-cover ${
                  isActive && useKenBurns ? "animate-ken-burns" : ""
                }`}
              />
            )}
            {/* Soft top, left, and bottom directional vignettes for transparent topbar & hero legibility */}
            <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#080d18]/65 via-[#080d18]/25 to-transparent" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(12,19,34,0.55)_0%,rgba(12,19,34,0.35)_55%,rgba(12,19,34,0.2)_100%)]" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0c1322]/60 via-transparent to-transparent" />
          </div>
        );
      })}

      {showArrows && slides.length > 1 && (
        <>
          <button
            type="button"
            aria-label="Slide sebelumnya"
            onClick={() =>
              setActiveIndex(
                (prev) => (prev - 1 + slides.length) % slides.length,
              )
            }
            className="absolute top-1/2 left-4 z-20 hidden -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/30 p-2.5 text-white/85 backdrop-blur-md transition-all hover:bg-[#f25f22] hover:text-white sm:flex sm:opacity-0 sm:group-hover/hero:opacity-100"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Slide berikutnya"
            onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
            className="absolute top-1/2 right-4 z-20 hidden -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/30 p-2.5 text-white/85 backdrop-blur-md transition-all hover:bg-[#f25f22] hover:text-white sm:flex sm:opacity-0 sm:group-hover/hero:opacity-100"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      <div className="relative z-10 mx-auto flex h-full max-w-[1140px] flex-col items-center justify-center px-5 pt-28 pb-20 text-center sm:px-8">
        <div
          key={activeIndex}
          className="animate-hero-text flex max-w-3xl flex-col items-center space-y-3.5"
        >
          <h1 className="text-2xl font-extrabold leading-[1.12] tracking-[-0.9px] uppercase text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.28)] sm:text-4xl lg:text-[44px]">
            {current.headlineTop}
            <br />
            {current.headlineBottom}
          </h1>

          {slideSubtitle && (
            <p className="max-w-xl text-xs leading-relaxed text-white/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.25)] sm:text-[14px]">
              {slideSubtitle}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1.5">
            <VisitigaButton
              asChild
              tone="brand"
              size="md"
              className="group rounded-full px-5.5 hover:-translate-y-0.5"
            >
              <Link href={primaryHref}>
                <span className="tracking-[0.3px] uppercase">
                  {primaryLabel}
                </span>
                <img
                  src="/figma/icon-hero-arrow.svg"
                  alt=""
                  className="h-2.5 w-2.5 transition-transform duration-300 group-hover:translate-x-1"
                />
              </Link>
            </VisitigaButton>

            {secondaryLabel && (
              <VisitigaButton
                asChild
                tone="glass"
                size="md"
                className="rounded-full border-white/30 bg-white/14 px-5.5 hover:-translate-y-0.5 hover:bg-white/24"
              >
                <Link href={secondaryHref}>
                  <span className="tracking-[0.3px] uppercase">
                    {secondaryLabel}
                  </span>
                </Link>
              </VisitigaButton>
            )}
          </div>
        </div>
      </div>

      {/* Clean Slide Indicators — Centered */}
      {showIndicators && (
        <div className="pointer-events-none absolute inset-x-0 bottom-6 z-20 bg-transparent px-5 sm:px-8">
          <div className="mx-auto flex max-w-[1140px] flex-col items-center gap-2">
            <div className="pointer-events-auto flex items-center justify-center gap-2.5">
              {slides.map((slide, idx) => {
                const active = idx === activeIndex % slides.length;
                return (
                  <button
                    key={`${slide.headlineTop}-${idx}`}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`h-1.5 cursor-pointer rounded-full transition-all duration-300 ${
                      active
                        ? "w-12 bg-[#f25f22] sm:w-14"
                        : "w-6 bg-white/40 hover:bg-white/65 sm:w-8"
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
