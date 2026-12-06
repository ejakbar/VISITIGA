/*  */import Link from "next/link";
import { PublicShell } from "@/components/public/public-shell";
import { Reveal } from "@/components/ui/motion-reveal";
import { fetchPublicLandingBundle } from "@/lib/api";
import { SmartFillImage } from "@/components/public/optimized-media";

const COMPANY_VALUES = [
  {
    num: "01",
    title: "Persistence",
    desc: "Konsisten menjaga ketangguhan teknis dan semangat solutif di setiap proyek lapangan.",
  },
  {
    num: "02",
    title: "Stewardship",
    desc: "Mengutamakan efisiensi daya, umur pakai perangkat, serta keberlanjutan investasi klien.",
  },
  {
    num: "03",
    title: "Service",
    desc: "Memberikan respon layanan purna jual terbaik dan kemitraan jangka panjang yang transparan.",
  },
  {
    num: "04",
    title: "Integrity",
    desc: "Menjunjung kejujuran spesifikasi komponen resmi dan standar keselamatan kerja.",
  },
] as const;

const GALLERY_PHOTOS = [
  {
    src: "/figma/about-photo-1.png",
    caption: "Lightbox · Sudirman, Jakarta",
  },
  {
    src: "/figma/about-photo-2.png",
    caption: "LED Indoor · BPD DIY, Yogyakarta",
  },
  {
    src: "/figma/about-photo-3.png",
    caption: "LED Rental · Paskal 23, Bandung",
  },
] as const;

export const revalidate = 20;

export default async function AboutUsPage() {
  const bundle = await fetchPublicLandingBundle();
  const aboutCms = bundle?.sections.find((s) => s.sectionKey === "ABOUT");

  return (
    <PublicShell subpageSubtitle={aboutCms?.subtitle}>
      {/* 01 — Company Owner Profile & Since 2014 */}
      <section className="mx-auto max-w-[1140px] px-5 pt-4 pb-14 sm:px-8">
        <Reveal className="mb-10 rounded-2xl bg-[#fafbff] px-6 py-5 ring-1 ring-slate-900/[0.05] sm:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-[10.5px] font-bold tracking-[1.3px] uppercase text-[#f25f22]">
                BANDUNG, INDONESIA · ESTABLISHED 2014
              </p>
              <p className="mt-1 text-base font-bold text-[#101520] sm:text-lg">
                Planning to maintenance, all under one integrated vision.
              </p>
            </div>
            <span className="inline-flex w-fit items-center rounded-full bg-white px-3.5 py-1.5 font-mono text-xs font-bold text-[#141c27] shadow-2xs ring-1 ring-slate-900/[0.05]">
              PT Visi Tiga Media
            </span>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
          <Reveal
            direction="left"
            className="flex justify-center lg:col-span-4 lg:justify-start"
          >
            <div className="group relative h-[290px] w-full max-w-[260px] overflow-hidden rounded-3xl border-4 border-[#f25f22] shadow-sm transition-shadow duration-300 hover:shadow-md">
              <SmartFillImage
                src="/figma/about-director.png"
                alt="R. Nurul Fatahillah — Direktur"
                sizes="260px"
                className="object-cover transition-transform duration-500 group-hover:scale-105"
              />
            </div>
          </Reveal>

          <Reveal direction="right" delayMs={100} className="lg:col-span-8">
            <p className="text-[10.5px] font-bold tracking-[1.3px] uppercase text-[#62666c]">
              COMPANY OWNER PROFILE
            </p>
            <h2 className="mt-2 text-2xl font-bold leading-snug tracking-[-0.8px] text-[#101216] sm:text-[28px]">
              Experience meets a future-focused vision.
            </h2>
            <p className="mt-3.5 text-sm leading-relaxed text-[#62666c] sm:text-[15px]">
              Berbekal pengalaman panjang di industri periklanan luar ruang dan
              rekayasa sistem media digital, tim internal kami terdiri dari para
              spesialis lintas disiplin yang siap menangani perencanaan hingga
              pemeliharaan operasional secara menyeluruh.
            </p>
            <div className="my-5 h-px w-full bg-[#e4e5e7]" />
            <p className="text-lg font-bold text-[#101216]">
              R. Nurul Fatahillah
            </p>
            <p className="text-sm font-semibold text-[#f25f22]">Direktur</p>
          </Reveal>
        </div>
      </section>

      {/* 03 — Vision & Mission */}
      <section className="w-full bg-[#f6f6f4] py-14">
        <div className="mx-auto grid max-w-[1140px] grid-cols-1 gap-10 px-5 sm:px-8 lg:grid-cols-12">
          <Reveal direction="left" className="space-y-3.5 lg:col-span-6">
            <p className="text-[10.5px] font-bold tracking-[1.3px] uppercase text-[#62666c]">
              WHO IS VISITIGA MEDIA
            </p>
            <h2 className="text-2xl font-bold leading-snug tracking-[-0.8px] text-[#101216] sm:text-3xl">
              One partner.
              <br />
              Integrated solutions.
            </h2>
            <p className="text-sm leading-relaxed text-[#62666c]">
              {aboutCms?.body ??
                "Didirikan pada tahun 2014 di Bandung, PT Visi Tiga Media menyediakan solusi menyeluruh mulai dari perencanaan struktur, pengadaan perangkat LED videotron, integrasi sistem ruang kendali, hingga kontrak pemeliharaan NOC berkala."}
            </p>
            <p className="text-sm leading-relaxed text-[#62666c]">
              Kami mendengarkan setiap kebutuhan teknis klien secara seksama
              untuk merancang arsitektur visual yang tangguh, efisien, dan tepat
              sasaran.
            </p>
          </Reveal>

          <Reveal
            direction="right"
            delayMs={100}
            className="flex flex-col justify-center space-y-6 lg:col-span-6 lg:pl-6"
          >
            <div>
              <p className="text-[10.5px] font-bold tracking-[1.3px] uppercase text-[#62666c]">
                01 / VISION
              </p>
              <p className="mt-2 text-lg font-semibold leading-snug text-[#101216] sm:text-xl">
                Becoming a Reliable Digital Solution Media Company.
              </p>
            </div>
            <div className="h-px w-full bg-[#e4e5e7]" />
            <div>
              <p className="text-[10.5px] font-bold tracking-[1.3px] uppercase text-[#62666c]">
                02 / MISSION
              </p>
              <p className="mt-2 text-lg font-semibold leading-snug text-[#101216] sm:text-xl">
                Providing integrated Digital Media Solutions for customer
                satisfaction.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* 04 — Why Choose Us */}
      <section className="mx-auto max-w-[1140px] px-5 py-14 sm:px-8">
        <Reveal>
          <p className="text-[10.5px] font-bold tracking-[1.3px] uppercase text-[#62666c]">
            WHY CHOOSE US
          </p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-[-0.8px] text-[#101216] sm:text-3xl">
            The values behind our work.
          </h2>
        </Reveal>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {COMPANY_VALUES.map((val, idx) => (
            <Reveal key={val.num} delayMs={idx * 75}>
              <div className="border-t border-[#e4e5e7] pt-4 transition-all duration-300 hover:-translate-y-1 hover:border-[#f25f22]">
                <p className="text-xs font-bold text-[#f25f22]">{val.num}</p>
                <h3 className="mt-2 text-base font-bold text-[#101216]">
                  {val.title}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#62666c]">
                  {val.desc}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 05 — Company In Photos */}
      <section className="mx-auto max-w-[1140px] px-5 pb-14 sm:px-8">
        <Reveal>
          <h2 className="text-2xl font-bold uppercase text-[#101216] sm:text-[28px]">
            OUR COMPANY IN PHOTOS
          </h2>
        </Reveal>
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {GALLERY_PHOTOS.map((photo, idx) => (
            <Reveal key={photo.caption} delayMs={idx * 90}>
              <figure className="group space-y-2">
                <div className="relative h-[180px] w-full overflow-hidden rounded-lg bg-[#e6eefd] shadow-2xs transition-shadow duration-300 group-hover:shadow-md">
                  <SmartFillImage
                    src={photo.src}
                    alt={photo.caption}
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <figcaption className="text-xs font-medium text-[#62666c] transition-colors group-hover:text-[#101216]">
                  {photo.caption}
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </section>

      {/* 06 — Partnership Invitation */}
      <section className="w-full bg-[#101216] py-11">
        <Reveal direction="scale">
          <div className="mx-auto flex max-w-[1140px] flex-col items-start justify-between gap-6 px-5 sm:px-8 md:flex-row md:items-center">
            <div>
              <p className="text-[10.5px] font-bold tracking-[1.3px] uppercase text-[#b0b3b8]">
                LET’S WORK TOGETHER
              </p>
              <h2 className="mt-2 text-xl font-bold leading-snug text-white sm:text-2xl">
                Everyone on our team is a specialist,
                <br />
                every need requires its own unique solution.
              </h2>
            </div>

            <Link
              href="/contact"
              className="inline-flex h-10 shrink-0 items-center justify-center rounded-md bg-[#f25f22] px-5 text-xs font-bold tracking-wider uppercase text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#dc4f14] hover:shadow-lg"
            >
              CONTACT US NOW ↗
            </Link>
          </div>
        </Reveal>
      </section>
    </PublicShell>
  );
}
