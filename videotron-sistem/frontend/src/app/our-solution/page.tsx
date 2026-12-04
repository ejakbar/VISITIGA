import { PublicShell } from "@/components/public/public-shell";
import { Reveal } from "@/components/ui/motion-reveal";

interface SolutionCategoryItem {
  code: string;
  titleTop: string;
  titleAccent: string;
  extraTitleLine?: string;
  headline: string;
  summary: string;
  badgeText: string;
  icon: string;
  align: "left-card" | "right-card";
}

const SOLUTION_CATEGORIES: SolutionCategoryItem[] = [
  {
    code: "SERVICE CATEGORY 01",
    titleTop: "AFTER SALES",
    titleAccent: "SERVICE",
    headline: "Guaranteed Continuity & Immediate Field Support",
    summary:
      "Layanan purna jual terukur untuk menangani kendala teknis videotron, video wall, maupun sistem ruang kendali secara cepat dengan dukungan teknisi bersertifikat dan pasokan suku cadang pabrikan.",
    badgeText: "SLA Response Window < 2 Hours",
    icon: "/figma/sol-after-sales.svg",
    align: "left-card",
  },
  {
    code: "SERVICE CATEGORY 02",
    titleTop: "MANAGED",
    titleAccent: "SERVICE",
    headline: "Proactive Health Audits & Broadcast Reliability",
    summary:
      "Program pemeliharaan preventif terjadwal mencakup inspeksi termal panel daya, pembersihan modul, dan diagnostik menyeluruh demi menjaga tingkat kecerahan puncak serta memperpanjang masa pakai aset.",
    badgeText: "Preventative Bi-Weekly Scheduled Patrols",
    icon: "/figma/sol-managed-service.svg",
    align: "right-card",
  },
  {
    code: "SERVICE CATEGORY 03",
    titleTop: "EXTENDED",
    titleAccent: "WARRANTY",
    headline: "Multi-Year Enterprise Protection Assurance",
    summary:
      "Perlindungan perpanjangan masa garansi untuk korporasi dan instansi pemerintah yang mencakup penggantian modul LED, receiving card, catu daya, serta jasa perbaikan di lokasi tanpa lonjakan biaya tak terduga.",
    badgeText: "Up to 5 Years Complete Component Coverage",
    icon: "/figma/sol-extended-warranty.svg",
    align: "left-card",
  },
  {
    code: "SERVICE CATEGORY 04",
    titleTop: "MULTIMEDIA",
    titleAccent: "SPAREPART",
    headline: "Zero Downtime Buffer Stock in Bandung Hub",
    summary:
      "Ketersediaan stok cadangan komponen orisinal di gudang pusat Bandung untuk berbagai standar pixel pitch (P1.8 hingga P10), termasuk PSU MeanWell, kartu kontrol Novastar, dan modul LED terkalibrasi.",
    badgeText: "100% Genuine OEM Certified Inventory",
    icon: "/figma/sol-multimedia-sparepart.svg",
    align: "right-card",
  },
  {
    code: "SERVICE CATEGORY 05",
    titleTop: "MULTIMEDIA",
    extraTitleLine: "INSTALLATION",
    titleAccent: "& CONSTRUCTION",
    headline: "Heavy Structural Rigging & Architectural Engineering",
    summary:
      "Tim konstruksi dan rigging bersertifikat K3 TKPK yang menangani perhitungan beban angin struktur baja, fabrikasi kabinet fasad gedung bertingkat, hingga instalasi panel kelistrikan industri.",
    badgeText: "Licensed Civil & Electrical PE Endorsed",
    icon: "/figma/sol-installation.svg",
    align: "left-card",
  },
];

const OPERATIONAL_PILLARS = [
  {
    icon: "/figma/pillar-1-warranty.svg",
    title: "Warranty Management",
    desc: "Satu pintu pengelolaan klaim garansi perangkat keras lengkap dengan siklus penggantian suku cadang dan penyelarasan kalibrasi warna.",
  },
  {
    icon: "/figma/pillar-2-onsite.svg",
    title: "On-Site Support",
    desc: "Pengiriman teknisi lapangan dan spesialis ketinggian langsung ke titik lokasi ketika dibutuhkan penanganan fisik darurat.",
  },
  {
    icon: "/figma/pillar-3-asset.svg",
    title: "Asset Register & Telemetry",
    desc: "Pencatatan inventaris aset terpasang beserta pemantauan konsumsi daya, suhu operasional, dan riwayat servis tiap titik.",
  },
  {
    icon: "/figma/pillar-4-remote.svg",
    title: "Remote Diagnostics",
    desc: "Pemantauan jarak jauh berbasis NOC visual CCTV & akses kendali instan untuk mendeteksi anomali tampilan lebih dini.",
  },
  {
    icon: "/figma/pillar-5-helpdesk.svg",
    title: "Helpdesk Support 24/7/365",
    desc: "Tim NOC Bandung siap menerima laporan kendala, memprioritaskan tiket gangguan, dan memastikan kepatuhan SLA dengan bukti foto.",
  },
  {
    icon: "/figma/pillar-6-construction.svg",
    title: "Installation & Construction",
    desc: "Layanan terintegrasi perhitungan struktur, fabrikasi rangka baja, dan instalasi kelistrikan layar indoor maupun outdoor.",
  },
] as const;

export default function OurSolutionPage() {
  return (
    <PublicShell>
      {/* 5 Alternating Solution Categories */}
      <section className="mx-auto max-w-[1140px] space-y-10 px-5 pt-4 pb-8 sm:px-8">
        {SOLUTION_CATEGORIES.map((cat) => {
          const isLeftCard = cat.align === "left-card";

          const iconBlock = (
            <div className="group flex flex-col items-center justify-center rounded-xl border border-[#e4e7ec] bg-white p-6 shadow-2xs transition-all duration-300 hover:-translate-y-1 hover:border-[#f25f22]/40 hover:shadow-md lg:col-span-4">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-xl bg-[#f25f22]/10 transition-transform duration-300 group-hover:scale-110">
                <img
                  src={cat.icon}
                  alt=""
                  className="h-7 w-7 object-contain"
                />
              </div>
              <div className="text-center text-lg font-bold leading-6 tracking-[-0.4px] uppercase text-[#141c27] sm:text-xl">
                <p>{cat.titleTop}</p>
                {cat.extraTitleLine && <p>{cat.extraTitleLine}</p>}
                <p className="text-[#f25f22]">{cat.titleAccent}</p>
              </div>
              <div className="mt-2.5 h-[3px] w-9 rounded-full bg-[#f25f22] transition-all duration-300 group-hover:w-14" />
            </div>
          );

          const textBlock = (
            <div
              className={`flex flex-col justify-center lg:col-span-8 ${
                isLeftCard
                  ? "items-start text-left"
                  : "items-start lg:items-end lg:text-right"
              }`}
            >
              <p className="text-[10.5px] font-bold tracking-[1.1px] uppercase text-[#5d5e62]">
                {cat.code}
              </p>
              <h2 className="mt-1 text-lg font-bold leading-snug text-[#141c27] sm:text-xl">
                {cat.headline}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#5d5e62] sm:text-[14.5px]">
                {cat.summary}
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#f25f22]">
                {!isLeftCard && (
                  <img
                    src="/figma/icon-arrow-left-orange.svg"
                    alt=""
                    className="hidden h-2.5 w-2.5 lg:block"
                  />
                )}
                <span>{cat.badgeText}</span>
                {isLeftCard && (
                  <img
                    src="/figma/icon-arrow-right-orange.svg"
                    alt=""
                    className="h-2.5 w-2.5"
                  />
                )}
              </div>
            </div>
          );

          return (
            <Reveal
              key={cat.code}
              direction={isLeftCard ? "left" : "right"}
              delayMs={40}
            >
              <div className="grid grid-cols-1 items-center gap-6 rounded-2xl bg-[#fafbfd] p-5 border border-[#e4e7ec]/60 lg:grid-cols-12 lg:gap-10 lg:bg-transparent lg:p-0 lg:border-none">
                {isLeftCard ? (
                  <>
                    {iconBlock}
                    {textBlock}
                  </>
                ) : (
                  <>
                    <div className="order-2 lg:order-1 lg:col-span-8">
                      {textBlock}
                    </div>
                    <div className="order-1 lg:order-2 lg:col-span-4">
                      {iconBlock}
                    </div>
                  </>
                )}
              </div>
            </Reveal>
          );
        })}
      </section>

      {/* Orange Highlight Banner */}
      <section className="mx-auto max-w-[1140px] px-5 py-6 sm:px-8">
        <Reveal direction="scale">
          <div className="relative flex min-h-[104px] items-center justify-center overflow-hidden rounded-xl bg-[#f25f22] px-6 py-6 text-center shadow-md">
            <div className="pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-xl bg-white/10 blur-2xl" />
            <h2 className="relative z-10 text-xl font-bold tracking-[-0.6px] text-white sm:text-2xl">
              Professional Multimedia Service Solutions
            </h2>
          </div>
        </Reveal>
      </section>

      {/* Core Operational Pillars */}
      <section className="mx-auto max-w-[1140px] px-5 py-12 sm:px-8 lg:py-14">
        <Reveal className="mx-auto max-w-xl text-center">
          <p className="text-[10.5px] font-bold tracking-[1.1px] uppercase text-[#f25f22]">
            ENTERPRISE FRAMEWORK
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-[-0.8px] text-[#141c27] sm:text-3xl">
            Core Operational Pillars
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#5d5e62]">
            Standarisasi operasional berkelanjutan untuk menjamin display LED dan
            infrastruktur AV Anda tetap berfungsi dengan stabilitas maksimal 24
            jam sehari.
          </p>
        </Reveal>

        <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          {OPERATIONAL_PILLARS.map((pillar, idx) => (
            <Reveal key={pillar.title} delayMs={idx * 65} className="h-full">
              <div className="group flex h-full items-start gap-3.5 rounded-xl border border-[#e4e7ec] bg-white p-5 shadow-2xs transition-all duration-300 hover:-translate-y-1 hover:border-[#f25f22]/40 hover:shadow-md">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#f25f22]/10 transition-transform duration-300 group-hover:scale-110">
                  <img src={pillar.icon} alt="" className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-[15px] font-bold text-[#141c27]">
                    {pillar.title}
                  </h3>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-[#5d5e62]">
                    {pillar.desc}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </PublicShell>
  );
}
