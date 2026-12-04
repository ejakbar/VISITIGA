import Link from "next/link";
import { PublicShell } from "@/components/public/public-shell";
import { Reveal } from "@/components/ui/motion-reveal";

const FLAGSHIP_SERVICES = [
  {
    tag: "CORE CAPABILITY",
    icon: "/figma/svc-1-advertising.svg",
    title: "ADVERTISING",
    description:
      "Perencanaan penempatan media strategis dan penyampaian pesan visual berdampak tinggi untuk memperkuat visibilitas brand di titik komersial utama.",
  },
  {
    tag: "OUTDOOR CORRIDORS",
    icon: "/figma/svc-2-ooh.svg",
    title: "OUT OF HOME (OOH)",
    description:
      "Konstruksi media luar ruang berdaya jangkau luas di koridor jalan protokol dan simpul transportasi nasional dengan ketahanan struktur tinggi.",
  },
  {
    tag: "DIGITAL SCREENS",
    icon: "/figma/svc-3-dooh.svg",
    title: "DIGITAL OUT OF HOME",
    description:
      "Layar videotron definisi tinggi dengan kecerahan optimal siang maupun malam serta pembaruan materi tayang dinamis secara instan.",
  },
  {
    tag: "SYSTEM INTEGRATION",
    icon: "/figma/svc-4-av.svg",
    title: "AUDIO VISUAL",
    description:
      "Integrasi sistem tata suara dan tampilan visual tersinkronisasi untuk ruang rapat eksekutif, auditorium, serta command center.",
  },
  {
    tag: "STATIC HARDWARE",
    icon: "/figma/svc-5-conventional.svg",
    title: "CONVENTIONAL MEDIA",
    description:
      "Fabrikasi lightbox arsitektural, 3D letter sign gedung, shopsign komersial kustom, serta instalasi booth pameran korporasi.",
  },
  {
    tag: "STAGE & MULTIMEDIA",
    icon: "/figma/svc-6-stage.svg",
    title: "LED RENTAL",
    description:
      "Dukungan teknis tata panggung layar LED modular untuk konferensi korporat, seremoni, dan acara berskala besar dengan instalasi presisi.",
  },
] as const;

export default function OurServicesPage() {
  return (
    <PublicShell>
      <section className="w-full bg-gradient-to-b from-white via-[#fafbfd] to-white pt-4 pb-16 lg:pb-20">
        <div className="mx-auto max-w-[1140px] px-5 sm:px-8">
          {/* 3x2 Bento Grid */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FLAGSHIP_SERVICES.map((svc, idx) => (
              <Reveal key={svc.title} delayMs={idx * 65} className="h-full">
                <article className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-white shadow-[0_10px_30px_-14px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05] transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_22px_45px_-16px_rgba(242,95,34,0.16)] hover:ring-[#f25f22]/25">
                  <div>
                    <div className="h-1 w-full bg-[#f25f22]" />
                    <div className="p-6">
                      <div className="flex items-center justify-between border-b border-[#f5f5f5] pb-3">
                        <span className="text-[11px] font-bold text-[#f25f22]">
                          {svc.tag}
                        </span>
                        <img
                          src={svc.icon}
                          alt=""
                          className="h-3.5 w-3.5 transition-transform duration-300 group-hover:scale-115"
                        />
                      </div>

                      <h2 className="mt-3.5 text-lg font-bold tracking-[-0.4px] uppercase text-[#0c0e12]">
                        {svc.title}
                      </h2>

                      <p className="mt-2 text-[13.5px] leading-relaxed text-[#525252]">
                        {svc.description}
                      </p>
                    </div>
                  </div>

                  <div className="px-6 pb-5">
                    <div className="border-t border-[#f5f5f5] pt-4">
                      <Link
                        href="/contact"
                        className="group/link inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase text-[#f25f22] hover:underline"
                      >
                        <span>CONTACT US</span>
                        <img
                          src="/figma/svc-arrow-contact.svg"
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
    </PublicShell>
  );
}
