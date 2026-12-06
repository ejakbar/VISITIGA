import Link from "next/link";
import { PublicShell } from "@/components/public/public-shell";
import { ProjectShowcase } from "@/components/public/project-showcase";
import { SmartFillImage } from "@/components/public/optimized-media";
import { Reveal } from "@/components/ui/motion-reveal";
import { fetchPublicLandingBundle } from "@/lib/api";

const PRODUCT_CARDS = [
  {
    tag: "ACOUSTICS & VISUAL",
    icon: "/figma/prod-1-av.svg",
    image: "/figma/about-photo-2.png",
    title: "Audio Visual System Solution",
    desc: "Integrasi sistem tata suara pro-audio, mikrofon konferensi nirkabel, dan video switching auditorium dengan sinkronisasi digital bebas delay.",
  },
  {
    tag: "SMART CONNECTIVITY",
    icon: "/figma/prod-2-iot.svg",
    image: "/figma/hero-slide-2.png",
    title: "Internet Of Things (Smart AV & Telemetry)",
    desc: "Sistem kendali cloud IoT, penjadwalan konten otomatis jarak jauh, dan sensor telemetri suhu daya layar untuk pemantauan performa real-time.",
  },
  {
    tag: "DMX & AUTOMATION",
    icon: "/figma/prod-3-lighting.svg",
    image: "/figma/about-photo-3.png",
    title: "Lighting and Automation System",
    desc: "Tata cahaya arsitektural gedung, ambient DMX wash lighting, dan otomasi ruang rapat terpadu via touch screen controller pintar.",
  },
  {
    tag: "OUTDOOR ADVERTISING",
    icon: "/figma/prod-4-dooh.svg",
    image: "/figma/hero-slide-1.png",
    title: "Media Placement & Outdoor DOOH",
    desc: "Pengadaan titik videotron reklame digital komersial di lokasi strategis pusat kota beresolusi tinggi, tahan cuaca ekstrem, dan visibilitas siang hari maksimal.",
  },
  {
    tag: "MISSION CRITICAL",
    icon: "/figma/prod-5-security.svg",
    image: "/figma/hero-slide-3.png",
    title: "Security and Integrated System",
    desc: "Video wall CCTV surveillance, sistem kontrol akses RFID, dan integrasi command center darurat 24/7 dengan arsitektur redundansi daya dan sinyal.",
  },
  {
    tag: "SLA TECHNICAL SUPPORT",
    icon: "/figma/prod-6-sla.svg",
    image: "/figma/solution-banner.png",
    title: "Contract Maintenance & SLA",
    desc: "Kontrak perawatan berkala terjadwal, kalibrasi warna piksel modul, dan garansi penggantian komponen resmi dengan respon teknis cepat di seluruh Indonesia.",
  },
] as const;

export const revalidate = 20;

export default async function ProductPage() {
  const bundle = await fetchPublicLandingBundle();

  return (
    <PublicShell>
      {/* Product Grid 2x3 */}
      <section className="w-full bg-gradient-to-b from-white via-[#f8f9ff] to-[#f8f9ff] pt-4 pb-14 lg:pb-16">
        <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
          <Reveal>
            <div className="flex flex-col items-start justify-between gap-3 md:flex-row md:items-end">
              <div>
                <p className="text-[10.5px] font-bold tracking-[1.1px] uppercase text-[#f25f22]">
                  PRODUCT CATEGORIES
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-[-0.8px] text-[#141c27] sm:text-3xl">
                  Spesialisasi Hardware &amp; Integrasi Display
                </h2>
              </div>

              <p className="max-w-sm text-[13px] leading-relaxed text-[#555d68]">
                Pilihan lini produk terstandarisasi untuk kebutuhan korporasi,
                ruang kendali, arsitektural komersial, dan periklanan luar ruang.
              </p>
            </div>
          </Reveal>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PRODUCT_CARDS.map((card, idx) => (
              <Reveal key={card.title} delayMs={idx * 65} className="h-full">
                <article className="group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_10px_30px_-14px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_22px_45px_-16px_rgba(242,95,34,0.16)] hover:ring-[#f25f22]/25">
                  <div className="relative h-[172px] w-full overflow-hidden bg-[#e6eefd]">
                    <SmartFillImage
                      src={card.image}
                      alt={card.title}
                      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#141c27]/30 via-transparent to-transparent" />
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <img src={card.icon} alt="" className="h-3.5 w-3.5" />
                        <span className="text-[11px] font-semibold tracking-[0.5px] uppercase text-[#f25f22]">
                          {card.tag}
                        </span>
                      </div>
                      <h3 className="text-base font-bold leading-snug text-[#141c27]">
                        {card.title}
                      </h3>
                      <p className="text-[13.5px] leading-relaxed text-[#555d68]">
                        {card.desc}
                      </p>
                    </div>

                    <div className="pt-4">
                      <Link
                        href="/contact"
                        className="group/link inline-flex items-center gap-1.5 text-xs font-bold text-[#f25f22] hover:underline"
                      >
                        <span>More info</span>
                        <img
                          src="/figma/prod-more-arrow.svg"
                          alt=""
                          className="h-2.5 w-2.5 transition-transform duration-300 group-hover/link:translate-x-1"
                        />
                      </Link>
                    </div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Dynamic Portfolio Showcase */}
      <ProjectShowcase cmsPortfolios={bundle?.portfolios ?? []} />
    </PublicShell>
  );
}
