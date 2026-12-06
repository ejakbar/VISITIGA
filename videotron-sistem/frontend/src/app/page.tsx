import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { PublicShell } from "@/components/public/public-shell";
import { SmartFillImage } from "@/components/public/optimized-media";
import { Reveal } from "@/components/ui/motion-reveal";
import { fetchPublicLandingBundle, resolveBackendMediaUrl } from "@/lib/api";
import type {
  HeroCarouselConfig,
  HeroSlide,
} from "@/components/public/hero-carousel";

const BRAND_ETHOS_CARDS = [
  {
    icon: "/figma/ethos-1.svg",
    iconClass: "h-4 w-3.5",
    label: "Spesialis Bersertifikat",
    desc: "Ditangani langsung oleh teknisi display & AV berpengalaman.",
  },
  {
    icon: "/figma/ethos-2.svg",
    iconClass: "h-4 w-4",
    label: "Kemitraan Jangka Panjang",
    desc: "Pendampingan terukur mulai perencanaan hingga operasional.",
  },
  {
    icon: "/figma/ethos-3.svg",
    iconClass: "h-3.5 w-4",
    label: "Ekosistem Media Terpadu",
    desc: "Solusi satu pintu videotron, video wall, dan sistem kontrol.",
  },
  {
    icon: "/figma/ethos-4.svg",
    iconClass: "h-4 w-4",
    label: "Konsultasi Teknis Gratis",
    desc: "Diskusi kebutuhan spesifikasi dan audit awal tanpa biaya.",
  },
] as const;

const CORE_SOLUTIONS = [
  {
    num: "01",
    icon: "/figma/sol-after-sales.svg",
    title: "After Sales",
    accent: "Service",
    summary:
      "Penanganan cepat gangguan lapangan oleh teknisi resmi dengan dukungan instrumen kalibrasi presisi.",
    colSpan: "lg:col-span-2",
  },
  {
    num: "02",
    icon: "/figma/sol-managed-service.svg",
    title: "Managed",
    accent: "Service",
    summary:
      "Inspeksi preventif berkala, audit suhu panel daya, dan pemeliharaan performa kecerahan layar.",
    colSpan: "lg:col-span-2",
  },
  {
    num: "03",
    icon: "/figma/sol-extended-warranty.svg",
    title: "Extended",
    accent: "Warranty",
    summary:
      "Perlindungan perpanjangan masa garansi perangkat keras dan jasa servis tanpa risiko biaya tak terduga.",
    colSpan: "lg:col-span-2",
  },
  {
    num: "04",
    icon: "/figma/sol-multimedia-sparepart.svg",
    title: "Multimedia",
    accent: "Sparepart",
    summary:
      "Ketersediaan buffer stok modul LED, power supply, dan kartu kontrol OEM terkalibrasi di hub Bandung.",
    colSpan: "lg:col-span-3",
  },
  {
    num: "05",
    icon: "/figma/sol-installation.svg",
    title: "Multimedia Installation",
    accent: "& Construction",
    summary:
      "Rekayasa struktur rangka baja, fabrikasi kabinet arsitektural, dan instalasi kelistrikan berstandar keselamatan industri.",
    colSpan: "lg:col-span-3",
  },
] as const;

const TRACK_METRICS = [
  { value: "2014", label: "Berdiri di Bandung", sub: "Rekam jejak lebih dari 1 dekade" },
  { value: "24/7", label: "Pemantauan NOC", sub: "Verifikasi visual layar aktif" },
  { value: "< 2 Jam", label: "Respon Eskalasi", sub: "Penanganan terukur berbasis SLA" },
  { value: "100%", label: "Komponen Orisinal", sub: "Suku cadang resmi terkalibrasi" },
] as const;

const CLIENT_PARTNERS = [
  { name: "THE EDGE BALI", sector: "Hospitality & Luxury Resort" },
  { name: "BRITISH SCHOOL JAKARTA", sector: "International Education" },
  { name: "BANK BPD DIY", sector: "Banking & Financial Hub" },
  { name: "PASKAL 23 BANDUNG", sector: "Commercial Mall & Atrium" },
  { name: "MENARA T TOWER", sector: "Corporate Landmark Jakarta" },
  { name: "DINAS KOMINFO", sector: "Public Information Network" },
  { name: "GRAND CONVENTION HALL", sector: "Auditorium & Ballroom AV" },
  { name: "SUDIRMAN CORRIDOR", sector: "Urban DOOH Network" },
] as const;

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const revalidate = 20;

export default async function LandingServicePage() {
  const bundle = await fetchPublicLandingBundle();
  const heroSection = bundle?.sections.find((s) => s.sectionKey === "HERO");
  const servicesSection = bundle?.sections.find(
    (s) => s.sectionKey === "SERVICES",
  );
  const slidesSection = bundle?.sections.find(
    (s) => s.sectionKey === "HERO_SLIDES",
  );
  const carouselConfigSection = bundle?.sections.find(
    (s) => s.sectionKey === "HERO_CAROUSEL_CONFIG",
  );
  const visibilitySection = bundle?.sections.find(
    (s) => s.sectionKey === "PAGE_VISIBILITY",
  );

  const rawSlides = safeJsonParse<
    Array<{
      badge?: string;
      headlineTop: string;
      headlineBottom: string;
      subtitle?: string;
      ctaLabel?: string;
      ctaHref?: string;
      secondaryCtaLabel?: string;
      secondaryCtaHref?: string;
      imageUrl: string;
      active?: boolean;
    }>
  >(slidesSection?.body, []);

  const cmsHeroSlides: HeroSlide[] = rawSlides
    .filter((s) => s.active !== false)
    .map((s) => ({
      image: resolveBackendMediaUrl(s.imageUrl) ?? s.imageUrl,
      badge: s.badge,
      headlineTop: s.headlineTop,
      headlineBottom: s.headlineBottom,
      subtitle: s.subtitle,
      ctaLabel: s.ctaLabel,
      ctaHref: s.ctaHref,
      secondaryCtaLabel: s.secondaryCtaLabel,
      secondaryCtaHref: s.secondaryCtaHref,
      active: s.active,
    }));

  const cmsCarouselConfig = safeJsonParse<HeroCarouselConfig | null>(
    carouselConfigSection?.body,
    null,
  );

  const visibility = safeJsonParse<Record<string, boolean>>(
    visibilitySection?.body,
    {},
  );

  const allPortfolios = bundle?.portfolios ?? [];
  const featuredPortfolios = (
    allPortfolios.some((p) => p.isFeatured)
      ? allPortfolios.filter((p) => p.isFeatured)
      : allPortfolios
  ).slice(0, 3);

  return (
    <PublicShell
      showWhatsappFloat
      showHeroSlider={visibility.heroSlider !== false}
      cmsHeroTitle={heroSection?.title}
      cmsHeroSubtitle={heroSection?.subtitle}
      cmsHeroSlides={cmsHeroSlides}
      cmsCarouselConfig={cmsCarouselConfig}
    >
      {/* Section 2: Unified Architectural Brand Ethos Ribbon (Soft Elevation, Zero Stiff Boxes) */}
      {visibility.brandEthos !== false && (
      <section className="relative z-20 mx-auto max-w-[1140px] px-5 pt-8 pb-4 sm:px-8">
        <Reveal>
          <div className="grid grid-cols-1 divide-y divide-slate-900/[0.06] rounded-2xl bg-white p-2 shadow-[0_16px_44px_-18px_rgba(15,23,42,0.10)] ring-1 ring-slate-900/[0.05] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            {BRAND_ETHOS_CARDS.map((card) => (
              <div
                key={card.label}
                className="group flex items-start gap-3.5 rounded-xl p-4 transition-colors duration-300 hover:bg-[#fafbff]"
              >
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff3ed] transition-transform duration-300 group-hover:scale-105">
                  <img
                    src={card.icon}
                    alt=""
                    className={`${card.iconClass} shrink-0`}
                  />
                </div>
                <div className="space-y-0.5">
                  <p className="text-[13px] font-bold text-[#141c27]">
                    {card.label}
                  </p>
                  <p className="text-[12px] leading-relaxed text-[#64748b]">
                    {card.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
      </section>
      )}

      {/* Section 3: Solusi Layanan Kami — Refined Bento Layout with Soft Ambient Depth */}
      <section className="relative w-full overflow-hidden py-16 lg:py-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-full bg-gradient-to-b from-white via-[#f7f9fe] to-white"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-24 left-1/2 -z-10 h-72 w-[680px] -translate-x-1/2 rounded-full bg-[#f25f22]/[0.04] blur-3xl"
        />

        <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
          <Reveal className="mx-auto flex max-w-2xl flex-col items-center text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff3ed] px-3 py-1 text-[10.5px] font-bold tracking-[1.1px] uppercase text-[#f25f22]">
              <Sparkles className="h-3 w-3" />
              <span>Core Specialization</span>
            </span>

            <h2 className="mt-3 text-2xl font-extrabold tracking-[-0.8px] text-[#101520] sm:text-[34px] sm:leading-tight">
              Solusi Layanan <span className="text-[#f25f22]">Terpadu</span>
            </h2>

            <p className="mt-3 text-sm leading-relaxed text-[#555d68] sm:text-[15px]">
              {servicesSection?.body ??
                "Visitiga Media menghadirkan layanan perbaikan, pemeliharaan terjadwal, dan proteksi garansi menyeluruh untuk Videotron, Video Wall, Proyektor, serta sistem audio-visual komersial di berbagai kota Indonesia."}
            </p>
          </Reveal>

          <div className="mt-11 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-6">
            {CORE_SOLUTIONS.map((item, idx) => (
              <Reveal
                key={item.num}
                delayMs={idx * 75}
                className={item.colSpan}
              >
                <Link
                  href="/our-solution"
                  className="group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-white p-6 shadow-[0_10px_32px_-14px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_45px_-16px_rgba(242,95,34,0.16)] hover:ring-[#f25f22]/25 sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#fff4ee] to-[#ffe7db] transition-transform duration-300 group-hover:scale-105">
                        <img
                          src={item.icon}
                          alt=""
                          className="h-6 w-6 object-contain"
                        />
                      </div>
                      <span className="font-mono text-xs font-semibold text-slate-300 transition-colors group-hover:text-[#f25f22]/70">
                        {item.num}
                      </span>
                    </div>

                    <h3 className="mt-5 text-[17px] font-bold leading-snug tracking-[-0.3px] text-[#141c27] sm:text-lg">
                      {item.title}{" "}
                      <span className="text-[#f25f22]">{item.accent}</span>
                    </h3>

                    <p className="mt-2 text-[13.5px] leading-relaxed text-[#5c6470]">
                      {item.summary}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center gap-1.5 text-xs font-bold text-[#141c27] transition-colors group-hover:text-[#f25f22]">
                    <span>Pelajari Solusi</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: Engineering Credibility & Curated Installation Highlights */}
      <section className="w-full py-14 lg:py-16">
        <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
          {/* Minimalist Metrics Strip */}
          <Reveal>
            <div className="grid grid-cols-2 gap-6 rounded-2xl bg-[#111622] px-6 py-7 text-white shadow-[0_20px_50px_-22px_rgba(15,23,42,0.35)] sm:px-10 lg:grid-cols-4">
              {TRACK_METRICS.map((m) => (
                <div key={m.label} className="space-y-1">
                  <p className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                    {m.value}
                  </p>
                  <p className="text-xs font-semibold text-[#f25f22]">
                    {m.label}
                  </p>
                  <p className="text-[11.5px] leading-snug text-slate-400">
                    {m.sub}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>

          {/* Featured Installations Preview (Dynamic from CMS Portfolio) */}
          {visibility.portfolioShowcase !== false && featuredPortfolios.length > 0 && (
          <div className="mt-16">
            <Reveal className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <span className="text-[11px] font-bold tracking-[1.2px] uppercase text-[#f25f22]">
                  SELECTED INSTALLATIONS
                </span>
                <h2 className="mt-1 text-2xl font-extrabold tracking-[-0.7px] text-[#101520] sm:text-3xl">
                  Implementasi di Berbagai Sektor
                </h2>
              </div>

              <Link
                href="/product#projects"
                className="group inline-flex items-center gap-1.5 text-xs font-bold text-[#141c27] transition-colors hover:text-[#f25f22]"
              >
                <span>Lihat Seluruh Portofolio</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
            </Reveal>

            <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-3">
              {featuredPortfolios.map((work, idx) => (
                <Reveal key={work.id} delayMs={idx * 85}>
                  <Link
                    href="/product#projects"
                    className="group block overflow-hidden rounded-2xl bg-white shadow-[0_10px_30px_-15px_rgba(15,23,42,0.10)] ring-1 ring-slate-900/[0.05] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_44px_-18px_rgba(15,23,42,0.16)]"
                  >
                    <div className="relative h-[196px] w-full overflow-hidden bg-slate-100">
                      <SmartFillImage
                        src={resolveBackendMediaUrl(work.imageUrl) ?? work.imageUrl}
                        alt={work.title}
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0f172a]/55 via-transparent to-transparent" />
                      <span className="absolute bottom-3 left-3.5 rounded-full bg-white/90 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#141c27] backdrop-blur-xs">
                        {(work.sectorLabel || work.category || "PORTFOLIO").toUpperCase()}
                      </span>
                    </div>

                    <div className="p-5">
                      <h3 className="text-[15px] font-bold leading-snug text-[#141c27] transition-colors group-hover:text-[#f25f22]">
                        {work.title}
                      </h3>
                      <p className="mt-1 text-xs text-[#64748b]">
                        {work.location || work.specBadge || work.clientName || "Indonesia"}
                      </p>
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
          )}
        </div>
      </section>

      {/* Section 5: Our Client Partner Showcase & Executive Consultation Banner */}
      <section className="w-full bg-gradient-to-b from-white to-[#f6f8fd] pt-8 pb-18">
        <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
          <div className="rounded-3xl bg-[#f8faff] p-6 ring-1 ring-slate-900/[0.04] sm:p-10">
            <Reveal className="mx-auto flex max-w-xl flex-col items-center text-center">
              <span className="text-[11px] font-bold tracking-[1.2px] uppercase text-[#f25f22]">
                TRUSTED ENTERPRISE NETWORK
              </span>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-[-0.7px] text-[#101520] sm:text-[28px]">
                Dipercaya Berbagai Institusi Terkemuka
              </h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-[#5c6470]">
                Bermitra bersama perbankan daerah, resor bintang lima, institusi
                pendidikan internasional, serta pengelola kawasan komersial.
              </p>
            </Reveal>

            <div className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {CLIENT_PARTNERS.map((partner, idx) => (
                <Reveal key={partner.name} delayMs={idx * 45}>
                  <div className="group flex h-full flex-col justify-center rounded-xl bg-white px-4 py-4 shadow-[0_4px_18px_-8px_rgba(15,23,42,0.06)] ring-1 ring-slate-900/[0.04] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(242,95,34,0.14)] hover:ring-[#f25f22]/20">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#f25f22]/80" />
                      <span className="text-xs font-bold tracking-[0.3px] text-[#141c27]">
                        {partner.name}
                      </span>
                    </div>
                    <span className="mt-1 pl-5.5 text-[11.5px] text-[#64748b]">
                      {partner.sector}
                    </span>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>

          {/* Restrained Architectural CTA Card */}
          <Reveal direction="scale" className="mt-12">
            <div className="relative overflow-hidden rounded-3xl bg-[#101520] px-7 py-9 text-white shadow-[0_24px_56px_-24px_rgba(15,23,42,0.45)] sm:px-11 sm:py-10">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full bg-[#f25f22]/18 blur-3xl"
              />
              <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
                <div className="max-w-xl space-y-2">
                  <p className="text-[11px] font-bold tracking-[1.2px] uppercase text-[#f25f22]">
                    TECHNICAL CONSULTATION &amp; SLA SUPPORT
                  </p>
                  <h3 className="text-xl font-bold leading-snug tracking-tight text-white sm:text-2xl">
                    Butuh inspeksi layar videotron atau perencanaan sistem
                    display baru?
                  </h3>
                  <p className="text-[13.5px] leading-relaxed text-slate-300">
                    Tim teknis dan NOC Visitiga Media siap membantu audit
                    kebutuhan perangkat, estimasi pemeliharaan, hingga pengajuan
                    servis terjadwal.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/contact"
                    className="group inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#f25f22] px-6 text-xs font-bold tracking-wider uppercase text-white shadow-[0_8px_20px_-6px_rgba(242,95,34,0.5)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#dc4f14]"
                  >
                    <span>Ajukan Servis / Konsultasi</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" />
                  </Link>
                  <Link
                    href="/about"
                    className="inline-flex h-10 items-center justify-center rounded-full border border-white/20 bg-white/8 px-5 text-xs font-semibold text-white transition-colors hover:bg-white/15"
                  >
                    Profil Perusahaan
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
