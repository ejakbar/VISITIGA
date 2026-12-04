"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Clock, MapPin, Menu, Phone, X } from "lucide-react";
import {
  HeroCarousel,
  type HeroCarouselConfig,
  type HeroSlide,
} from "@/components/public/hero-carousel";
import { cn } from "@/lib/utils";

const PUBLIC_NAV_ITEMS = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Our Solution", href: "/our-solution" },
  { label: "Our Services", href: "/our-services" },
  { label: "Product", href: "/product" },
  { label: "Contact", href: "/contact" },
] as const;

export function PublicTopEditorialBar({
  onDarkHero = false,
  hiddenOnScroll = false,
}: {
  onDarkHero?: boolean;
  hiddenOnScroll?: boolean;
}) {
  return (
    <div
      className={cn(
        "w-full bg-transparent text-[11px] transition-all duration-300",
        hiddenOnScroll
          ? "pointer-events-none max-h-0 overflow-hidden border-transparent opacity-0"
          : "max-h-16 opacity-100",
        onDarkHero
          ? "border-b border-white/15 text-white/85"
          : "border-b border-slate-900/[0.07] text-[#1e2430]/85",
      )}
    >
      <div className="mx-auto flex max-w-[1140px] flex-wrap items-center justify-between gap-x-5 gap-y-1 px-5 py-1.5 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3 w-3 shrink-0 opacity-80" />
            <span>Monday - Friday: 8AM - 5PM</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3 w-3 shrink-0 opacity-80" />
            <span>Jl. Setra Dago Barat No.9 Antapani, Bandung</span>
          </span>
        </div>
        <a
          href="tel:082258788780"
          className={cn(
            "inline-flex items-center gap-1.5 font-semibold transition-colors",
            onDarkHero
              ? "text-white hover:text-[#ff8b5e]"
              : "text-[#101520] hover:text-[#c8430c]",
          )}
        >
          <Phone className="h-3 w-3 shrink-0" />
          <span>0822-5878-8780</span>
        </a>
      </div>
    </div>
  );
}

export function PublicHeader({
  isScrolled = false,
  onDarkHero = false,
}: {
  isScrolled?: boolean;
  onDarkHero?: boolean;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const useLightText = onDarkHero && !isScrolled;

  return (
    <header
      className={cn(
        "w-full transition-all duration-300",
        isScrolled
          ? "border-b border-slate-900/[0.06] bg-white/90 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.10)] backdrop-blur-xl"
          : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1140px] items-center justify-between px-5 sm:px-8">
        <Link href="/" className="group flex items-center gap-3">
          <img
            src="/figma/visitiga-logo.png"
            alt="PT Visi Tiga Media"
            className={cn(
              "h-7 w-auto bg-transparent object-contain transition-all duration-300 group-hover:scale-105 sm:h-8",
              useLightText &&
                "drop-shadow-[0_0_1px_rgba(255,255,255,0.9)] drop-shadow-[0_0_10px_rgba(255,255,255,0.35)]",
            )}
          />
          <div
            className={cn(
              "hidden border-l pl-3 sm:flex sm:flex-col",
              useLightText ? "border-white/25" : "border-slate-900/15",
            )}
          >
            <span
              className={cn(
                "text-[10.5px] font-bold tracking-tight transition-colors",
                useLightText ? "text-white" : "text-[#141c27]",
              )}
            >
              PT VISI TIGA MEDIA
            </span>
            <span
              className={cn(
                "text-[9.5px] leading-3 transition-colors",
                useLightText ? "text-white/75" : "text-[#475569]",
              )}
            >
              Reliable Digital Solution Advertising Company
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary Navigation"
          className="hidden items-center gap-6 md:flex"
        >
          {PUBLIC_NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative py-1.5 text-[13px] font-semibold transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:origin-left after:rounded-full after:transition-transform after:duration-300",
                  useLightText
                    ? isActive
                      ? "text-white after:scale-x-100 after:bg-[#f25f22]"
                      : "text-white/85 after:scale-x-0 after:bg-white hover:text-white hover:after:scale-x-100"
                    : isScrolled
                      ? isActive
                        ? "text-[#f25f22] after:scale-x-100 after:bg-[#f25f22]"
                        : "text-[#334155] after:scale-x-0 after:bg-[#f25f22] hover:text-[#f25f22] hover:after:scale-x-100"
                      : isActive
                        ? "font-bold text-[#101520] after:scale-x-100 after:bg-[#101520]"
                        : "text-[#1e293b]/85 after:scale-x-0 after:bg-[#101520] hover:text-[#101520] hover:after:scale-x-100",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle Menu"
          className={cn(
            "inline-flex items-center justify-center rounded-md border p-1.5 transition-colors md:hidden",
            useLightText
              ? "border-white/30 bg-white/10 text-white backdrop-blur-md"
              : "border-slate-900/15 bg-white/60 text-[#141c27] backdrop-blur-md",
          )}
        >
          {mobileOpen ? (
            <X className="h-4 w-4" />
          ) : (
            <Menu className="h-4 w-4" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div className="animate-hero-text border-t border-slate-900/[0.06] bg-white/95 px-5 py-3 shadow-lg backdrop-blur-xl md:hidden">
          <nav className="flex flex-col gap-2">
            {PUBLIC_NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "py-1 text-[13px] font-semibold",
                    isActive ? "text-[#f25f22]" : "text-[#334155]",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}

export function PublicFooter({
  showWhatsappFloat = true,
}: {
  showWhatsappFloat?: boolean;
}) {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="relative w-full border-t border-[#262a34] bg-black py-11 text-white">
      <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
        <div className="grid grid-cols-1 gap-8 border-b border-[#262a34] pb-9 lg:grid-cols-12">
          <div className="flex flex-col gap-3 lg:col-span-5">
            <div className="flex items-center gap-2.5">
              <img
                src="/figma/visitiga-logo.png"
                alt="Visitiga Media"
                className="h-8 w-auto object-contain"
              />
              <div>
                <p className="text-xs font-bold uppercase text-white">
                  VISITIGA MEDIA
                </p>
                <p className="text-[11px] text-[#a3a3a3]">
                  Reliable Digital Solution Advertising Company
                </p>
              </div>
            </div>
            <p className="max-w-sm pt-1 text-[13px] leading-relaxed text-[#a3a3a3]">
              Mitra integrasi layar LED videotron, sistem audio-visual ruang
              kendali, serta layanan perawatan berkala terstandarisasi untuk
              visibilitas bisnis terbaik di lokasi strategis.
            </p>
          </div>

          <div className="flex flex-col gap-3 lg:col-span-4">
            <div className="border-l-2 border-[#f25f22] pl-2.5">
              <p className="text-[11px] font-bold tracking-[0.6px] uppercase text-white">
                NAVIGATION
              </p>
            </div>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] font-medium text-[#a3a3a3] sm:grid-cols-1">
              <li>
                <Link
                  href="/"
                  className="inline-block hover:translate-x-1 hover:text-white transition-all"
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  href="/about"
                  className="inline-block hover:translate-x-1 hover:text-white transition-all"
                >
                  About Us
                </Link>
              </li>
              <li>
                <Link
                  href="/product#projects"
                  className="inline-block hover:translate-x-1 hover:text-white transition-all"
                >
                  Projects
                </Link>
              </li>
              <li>
                <Link
                  href="/our-services"
                  className="inline-block hover:translate-x-1 hover:text-white transition-all"
                >
                  Our Services
                </Link>
              </li>
              <li>
                <Link
                  href="/our-solution"
                  className="inline-block hover:translate-x-1 hover:text-white transition-all"
                >
                  Our Solution
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="inline-block hover:translate-x-1 hover:text-white transition-all"
                >
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          <div className="flex flex-col gap-2.5 lg:col-span-3">
            <div className="border-l-2 border-[#f25f22] pl-2.5">
              <p className="text-[11px] font-bold tracking-[0.6px] uppercase text-white">
                CONTACT INFO
              </p>
            </div>
            <p className="text-[13px] leading-relaxed text-[#d4d4d4]">
              Jl. Setra Dago Barat No.9 Antapani,
              <br />
              Bandung, Jawa Barat 40291
            </p>
            <p className="text-xs text-[#a3a3a3]">Mon - Fri: 8AM - 5PM</p>
            <a
              href="tel:082258788780"
              className="text-sm font-bold text-[#f25f22] hover:underline"
            >
              0822-5878-8780
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-6 text-[11.5px] text-[#a3a3a3]">
          <p>© Visitiga Media - 2026. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link href="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <Link
              href="/product#projects"
              className="hover:text-white transition-colors"
            >
              Projects
            </Link>
            <Link
              href="/contact"
              className="hover:text-white transition-colors"
            >
              Contact
            </Link>
            <button
              type="button"
              onClick={scrollToTop}
              className="group inline-flex cursor-pointer items-center gap-1 font-bold text-white hover:text-[#f25f22] transition-colors"
            >
              <span>Go to Top</span>
              <img
                src="/figma/icon-go-top.svg"
                alt=""
                className="h-2.5 w-2.5 transition-transform duration-300 group-hover:-translate-y-0.5"
              />
            </button>
          </div>
        </div>
      </div>

      {/* Minimalist Floating WhatsApp Icon Button */}
      {showWhatsappFloat && (
        <a
          href="https://wa.me/6282258788780"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat WhatsApp PT Visi Tiga Media"
          className="group fixed right-5 bottom-5 z-50 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-all duration-300 hover:-translate-y-1 hover:scale-105 hover:bg-[#1ebe5d] hover:shadow-xl"
        >
          <span
            aria-hidden="true"
            className="animate-wa-ring pointer-events-none absolute inset-0 rounded-full bg-[#25D366]"
          />
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className="relative z-10 h-6 w-6"
          >
            <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.01c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.37-.14-.19-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.26-.29.58-.36.77-.36.19 0 .39.01.55.01.18.01.42-.07.65.5.24.58.82 2 .89 2.14.07.15.12.31.02.5-.09.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.13.58.17.29.75 1.24 1.61 2.01 1.11.99 2.04 1.29 2.33 1.44.29.14.46.12.63-.07.17-.19.72-.84.91-1.13.19-.29.39-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.7-.16 1.37z" />
          </svg>
        </a>
      )}
    </footer>
  );
}

const SUBPAGE_HEADER_META: Record<
  string,
  { breadcrumb: string; eyebrow: string; title: string; subtitle: string }
> = {
  "/about": {
    breadcrumb: "About Us",
    eyebrow: "COMPANY PROFILE · SINCE 2014",
    title: "Your Reliable Media Partner",
    subtitle:
      "Mitra solusi terintegrasi perencanaan struktur, pengadaan display LED videotron, ruang kendali, hingga pemeliharaan NOC berkala.",
  },
  "/our-solution": {
    breadcrumb: "Our Solution",
    eyebrow: "TECHNICAL LIFECYCLE PARTNER",
    title: "Our Service Solution",
    subtitle:
      "Pendampingan siklus teknis menyeluruh untuk menjaga keandalan layar LED videotron, audio-visual komersial, dan sistem ruang kendali di seluruh Indonesia.",
  },
  "/our-services": {
    breadcrumb: "Our Services",
    eyebrow: "SOLUTIONS & EXPERTISE",
    title: "Our Flagship Services",
    subtitle:
      "Infrastruktur media digital luar ruang, integrasi audio-visual arsitektural, serta layanan teknis berstandar keselamatan industri.",
  },
  "/product": {
    breadcrumb: "Product",
    eyebrow: "HARDWARE & DISPLAY ARCHITECTURE",
    title: "Our Product & Core Systems",
    subtitle:
      "Ekosistem perangkat keras display LED videotron mutakhir, sistem kendali pintar, dan rekayasa instalasi komersial bergaransi resmi.",
  },
  "/contact": {
    breadcrumb: "Contact",
    eyebrow: "CLIENT SERVICE & NOC DESK",
    title: "Contact & Service Portal",
    subtitle:
      "Ajukan perbaikan videotron, jadwalkan survei lokasi, atau pantau progres tiket servis Anda secara transparan.",
  },
};

export function PublicSubpageHeader({
  pathname,
  customTitle,
  customSubtitle,
}: {
  pathname: string;
  customTitle?: string | null;
  customSubtitle?: string | null;
}) {
  const matchedKey =
    Object.keys(SUBPAGE_HEADER_META).find((k) => pathname.startsWith(k)) ??
    "/about";
  const meta = SUBPAGE_HEADER_META[matchedKey];

  return (
    <section
      className="relative w-full overflow-hidden pt-28 pb-12 sm:pt-32 sm:pb-14"
      style={{
        background:
          "linear-gradient(180deg, #f6824f 0%, #fbc0a4 30%, #fde9de 64%, #fff8f4 86%, #ffffff 100%)",
      }}
    >
      {/* Subtle luminous highlight for silky architectural depth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 82% 18%, rgba(255,255,255,0.38) 0%, transparent 54%)",
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1140px] px-5 sm:px-8">
        <div className="animate-hero-text max-w-2xl space-y-3">
          <h1 className="text-3xl font-extrabold leading-[1.14] tracking-[-0.9px] text-[#101520] sm:text-4xl lg:text-[42px]">
            {customTitle ?? meta.title}
          </h1>

          <p className="max-w-xl text-sm leading-relaxed text-[#475569] sm:text-[15px]">
            {customSubtitle ?? meta.subtitle}
          </p>
        </div>
      </div>
    </section>
  );
}

export function PublicShell({
  children,
  showWhatsappFloat = true,
  showHeroSlider = true,
  cmsHeroTitle,
  cmsHeroSubtitle,
  cmsHeroSlides,
  cmsCarouselConfig,
  subpageTitle,
  subpageSubtitle,
}: {
  children: React.ReactNode;
  showWhatsappFloat?: boolean;
  showHeroSlider?: boolean;
  cmsHeroTitle?: string | null;
  cmsHeroSubtitle?: string | null;
  cmsHeroSlides?: HeroSlide[] | null;
  cmsCarouselConfig?: HeroCarouselConfig | null;
  subpageTitle?: string | null;
  subpageSubtitle?: string | null;
}) {
  const pathname = usePathname();
  const isHomePage = pathname === "/";
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {/* Fixed Transparent Topbar + Navbar Overlay (Transitions to Frosted Glass on Scroll) */}
      <div className="fixed inset-x-0 top-0 z-40">
        <PublicTopEditorialBar
          onDarkHero={isHomePage}
          hiddenOnScroll={isScrolled}
        />
        <PublicHeader isScrolled={isScrolled} onDarkHero={isHomePage} />
      </div>

      {isHomePage ? (
        showHeroSlider ? (
          <HeroCarousel
            cmsTitle={cmsHeroTitle}
            cmsSubtitle={cmsHeroSubtitle}
            cmsSlides={cmsHeroSlides}
            carouselConfig={cmsCarouselConfig}
          />
        ) : (
          <div className="h-24" />
        )
      ) : (
        <PublicSubpageHeader
          pathname={pathname}
          customTitle={subpageTitle}
          customSubtitle={subpageSubtitle}
        />
      )}
      <main className="flex-1">{children}</main>
      <PublicFooter showWhatsappFloat={showWhatsappFloat} />
    </div>
  );
}
