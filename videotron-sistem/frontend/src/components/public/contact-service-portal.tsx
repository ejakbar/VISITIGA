"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { CountryCodeSelector } from "@/components/ui/country-code-selector";
import { sanitizeDynamicText } from "@/lib/sanitize";
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  MapPin,
  Search,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  SoftFieldInput,
  SoftFieldTextarea,
  VisitigaButton,
} from "@/components/ui/visitiga-ui";
import { Reveal } from "@/components/ui/motion-reveal";
import {
  submitPublicServiceOrder,
  trackPublicServiceOrder,
  type TrackedServiceOrderDto,
} from "@/lib/api";

const DynamicHqLeafletMap = dynamic(
  () => import("@/components/public/hq-leaflet-map"),
  { ssr: false },
);

const SUBJECT_OPTIONS = [
  "Perbaikan Darurat Videotron / Modul Mati",
  "Maintenance Berkala & Kalibrasi Warna SLA",
  "Servis Video Wall / Proyektor / Sistem AV",
  "Survei Lokasi & Konsultasi Pengadaan Baru",
] as const;

const REGIONAL_DEPOTS = [
  {
    city: "Bandung HQ",
    badge: "Perakitan",
    detail: "Jl. Setra Dago Barat (Stock Sparepart & Lab QC)",
  },
  {
    city: "Jakarta Hub",
    badge: "Service Hub",
    detail: "Koridor Gatot Subroto & Hub Logistik Halim",
  },
  {
    city: "Surabaya Desk",
    badge: "Area Timur",
    detail: "Layanan Representatif Area Jatim & Bali",
  },
  {
    city: "Jateng & DIY",
    badge: "Mobile Unit",
    detail: "Armada Mobile Service Semarang - Yogyakarta",
  },
] as const;

function formatCurrencyIdr(val: number | null): string {
  if (val === null || val === undefined) return "Menunggu Kalkulasi Admin";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val);
}

export function ContactServicePortal() {
  const [activeTab, setActiveTab] = useState<"submit" | "track">("submit");
  const [showInteractiveMap, setShowInteractiveMap] = useState(false);

  const [clientName, setClientName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [countryIso, setCountryIso] = useState("ID");
  const [countryCode, setCountryCode] = useState("+62");
  const [clientPhone, setClientPhone] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [location, setLocation] = useState("");
  const [subject, setSubject] = useState<string>(SUBJECT_OPTIONS[0]);
  const [message, setMessage] = useState("");

  const [numA, setNumA] = useState(3);
  const [numB, setNumB] = useState(9);
  const [sumAnswer, setSumAnswer] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const [trackInputId, setTrackInputId] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackedOrder, setTrackedOrder] =
    useState<TrackedServiceOrderDto | null>(null);

  useEffect(() => {
    setNumA(Math.floor(Math.random() * 8) + 2);
    setNumB(Math.floor(Math.random() * 8) + 2);
  }, []);

  const regenerateMath = () => {
    setNumA(Math.floor(Math.random() * 8) + 2);
    setNumB(Math.floor(Math.random() * 8) + 2);
    setSumAnswer("");
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (Number(sumAnswer.trim()) !== numA + numB) {
      setSubmitError(
        `Jawaban penjumlahan belum tepat (${numA} + ${numB} = ${numA + numB}).`,
      );
      return;
    }

    const digitsOnly = clientPhone.replace(/\D/g, "");
    if (digitsOnly.length < 7 || digitsOnly.length > 13) {
      setSubmitError("Nomor telepon harus terdiri dari 7 hingga 13 digit angka.");
      return;
    }

    const normalizedLocal =
      countryCode === "+62" ? digitsOnly.replace(/^0+/, "") : digitsOnly;

    setSubmitting(true);
    try {
      const composedDescription = `[Kategori: ${subject}]\n${message.trim()}`;
      const created = await submitPublicServiceOrder({
        clientName: clientName.trim(),
        companyName: companyName.trim() || undefined,
        clientPhone: `${countryCode}${normalizedLocal}`,
        clientEmail: clientEmail.trim() || undefined,
        location: location.trim(),
        issueDescription: composedDescription,
      });

      setCreatedOrderId(created.id);
      setTrackInputId(created.id);
      setClientName("");
      setCompanyName("");
      setClientPhone("");
      setClientEmail("");
      setLocation("");
      setMessage("");
      regenerateMath();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Terjadi kendala pengiriman form.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrackOrder = async (orderIdToFetch?: string) => {
    const targetId = (orderIdToFetch ?? trackInputId).trim();
    if (!targetId) {
      setTrackError("Masukkan Nomor ID Pengajuan Servis terlebih dahulu.");
      return;
    }

    setTrackError(null);
    setTrackingLoading(true);
    try {
      const data = await trackPublicServiceOrder(targetId);
      setTrackedOrder(data);
    } catch (err) {
      setTrackedOrder(null);
      setTrackError(
        err instanceof Error
          ? err.message
          : "ID pengajuan servis tidak ditemukan.",
      );
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleCopyOrderId = async (id: string) => {
    await navigator.clipboard.writeText(id).catch(() => undefined);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  return (
    <section className="w-full bg-gradient-to-b from-white via-[#f8f9ff] to-[#f8f9ff] pt-4 pb-12 lg:pb-16">
      <div className="mx-auto grid max-w-[1140px] grid-cols-1 gap-5 px-5 sm:px-8 lg:grid-cols-12">
        {/* Left Column: Form & Service Order Tracker */}
        <Reveal direction="left" className="lg:col-span-7">
          <div className="rounded-2xl bg-white p-5 shadow-[0_12px_36px_-16px_rgba(15,23,42,0.09)] ring-1 ring-slate-900/[0.05] sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-900/[0.06] pb-4">
              <div>
                <h2 className="text-xl font-bold tracking-[-0.5px] text-[#141c27] sm:text-2xl">
                  How Can We Help?
                </h2>
                <p className="mt-0.5 text-[13.5px] leading-relaxed text-[#5d5e62]">
                  Isi formulir pengajuan atau masukkan ID servis untuk memantau
                  status.
                </p>
              </div>

              <div className="inline-flex rounded-lg bg-[#eff4ff] p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("submit")}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold transition-all ${activeTab === "submit"
                    ? "bg-[#f25f22] text-white shadow-2xs"
                    : "text-[#141c27] hover:text-[#f25f22]"
                    }`}
                >
                  Ajukan Servis
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("track")}
                  className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold transition-all ${activeTab === "track"
                    ? "bg-[#f25f22] text-white shadow-2xs"
                    : "text-[#141c27] hover:text-[#f25f22]"
                    }`}
                >
                  Lacak Status Servis
                </button>
              </div>
            </div>

            {activeTab === "submit" ? (
              <form
                onSubmit={handleSubmitOrder}
                className="animate-hero-text mt-5 space-y-3.5"
              >
                {createdOrderId && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/90 p-3.5 text-xs text-emerald-950">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <div className="flex-1 space-y-1.5">
                        <p className="font-bold">
                          Pengajuan Servis Diterima (Status: PENDING)
                        </p>
                        <p className="leading-relaxed text-emerald-800">
                          Notifikasi telah diteruskan ke Admin VISITIGA MEDIA.
                          Simpan Nomor ID berikut untuk melacak progres:
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <code className="rounded bg-white px-2 py-1 font-mono text-[11.5px] font-bold text-[#141c27] border border-emerald-200">
                            {createdOrderId}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyOrderId(createdOrderId)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded bg-white px-2 py-1 text-[11.5px] font-semibold text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{copiedId ? "Tersalin!" : "Salin ID"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("track");
                              void handleTrackOrder(createdOrderId);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#f25f22] px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-[#dc4f14]"
                          >
                            <Search className="h-3 w-3" />
                            <span>Pantau Status</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {submitError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    {submitError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#141c27]">
                      Nama Lengkap <span className="text-[#f25f22]">*</span>
                    </label>
                    <SoftFieldInput
                      required
                      iconSrc="/figma/form-user.svg"
                      placeholder="Contoh: Ir. Hendra Saputra"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#141c27]">
                      Nama Perusahaan / Instansi
                    </label>
                    <div className="relative flex items-center">
                      <Building2 className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#555d68]" />
                      <input
                        type="text"
                        placeholder="Contoh: PT Maju Jaya Display"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className="h-9 w-full rounded-md bg-[#eff4ff] py-2 pr-3.5 pl-9 text-[13.5px] text-[#141c27] placeholder:text-[#555d68]/70 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#141c27]">
                      Nomor Telepon/WhatsApp Aktif{" "}
                      <span className="text-[#f25f22]">*</span>
                    </label>
                    <SoftFieldInput
                      required
                      type="tel"
                      iconSrc="/figma/form-phone.svg"
                      placeholder="Contoh: 081234567890"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#141c27]">
                      Email
                    </label>
                    <SoftFieldInput
                      type="email"
                      iconSrc="/figma/form-mail.svg"
                      placeholder="hendra@corporation.co.id"
                      value={clientEmail}
                      onChange={(e) => setClientEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#141c27]">
                      Lokasi Videotron / Kota{" "}
                      <span className="text-[#f25f22]">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <MapPin className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#555d68]" />
                      <input
                        required
                        type="text"
                        placeholder="Contoh: Jl. Asia Afrika No.12, Bandung"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        className="h-9 w-full rounded-md bg-[#eff4ff] py-2 pr-3.5 pl-9 text-[13.5px] text-[#141c27] placeholder:text-[#555d68]/70 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-[#141c27]">
                      Subject
                    </label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="h-9 w-full rounded-md bg-[#eff4ff] px-3 text-[13.5px] text-[#141c27] border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors"
                    >
                      {SUBJECT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#141c27]">
                    Message / Detail Keluhan Teknis{" "}
                    <span className="text-[#f25f22]">*</span>
                  </label>
                  <div className="flex h-11 items-center gap-2 rounded-xl border border-transparent bg-[#eff4ff] px-3 transition-colors focus-within:border-[#f25f22] focus-within:bg-white">
                    <img
                      src="/figma/form-phone.svg"
                      alt=""
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 opacity-70"
                    />
                    <CountryCodeSelector
                      valueIso={countryIso}
                      onChange={(country) => {
                        setCountryIso(country.iso);
                        setCountryCode(country.dialCode);
                      }}
                    />
                    <span className="h-5 w-px shrink-0 bg-slate-300/80" />
                    <input
                      required
                      type="tel"
                      inputMode="numeric"
                      maxLength={13}
                      placeholder="81234567890 (maks 13 digit)"
                      value={clientPhone}
                      onChange={(e) =>
                        setClientPhone(
                          e.target.value.replace(/\D/g, "").slice(0, 13),
                        )
                      }
                      className="min-w-0 flex-1 bg-transparent text-xs text-[#141c27] placeholder:text-[#555d68]/65 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#141c27]">
                    Verifikasi Keamanan:{" "}
                    <span className="font-mono font-normal text-[#404040]">
                      {numA} + {numB} =
                    </span>
                  </label>
                  <SoftFieldInput
                    required
                    inputMode="numeric"
                    placeholder="Enter sum"
                    value={sumAnswer}
                    onChange={(e) => setSumAnswer(e.target.value)}
                  />
                </div>

                <div className="space-y-2 pt-1">
                  <VisitigaButton
                    type="submit"
                    disabled={submitting}
                    size="lg"
                    className="w-full"
                  >
                    <span>{submitting ? "Mengirim Pengajuan..." : "Submit"}</span>
                    <img src="/figma/form-send.svg" alt="" className="h-3 w-3" />
                  </VisitigaButton>

                  <div className="flex items-center justify-center gap-1.5 text-center text-[11.5px] text-[#555d68]">
                    <img
                      src="/figma/form-lock.svg"
                      alt=""
                      className="h-3 w-2.5 shrink-0"
                    />
                    <span>
                      Data Anda aman, dilindungi enkripsi, dan ditangani langsung
                      oleh konsultan resmi PT Visi Tiga Media.
                    </span>
                  </div>
                </div>
              </form>
            ) : (
              <div className="animate-hero-text mt-5 space-y-5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleTrackOrder();
                  }}
                  className="space-y-2"
                >
                  <label className="block text-xs font-semibold text-[#141c27]">
                    Nomor ID Pengajuan Servis
                  </label>
                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <SoftFieldInput
                      placeholder="Masukkan UUID Pengajuan Servis Anda..."
                      value={trackInputId}
                      onChange={(e) => setTrackInputId(e.target.value)}
                      className="font-mono text-xs"
                    />
                    <VisitigaButton
                      type="submit"
                      disabled={trackingLoading}
                      size="md"
                      className="h-9 shrink-0"
                    >
                      <Search className="h-3.5 w-3.5" />
                      <span>{trackingLoading ? "Mencari..." : "Cek Status"}</span>
                    </VisitigaButton>
                  </div>
                </form>

                {trackError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    {trackError}
                  </div>
                )}

                {trackedOrder && (
                  <div className="space-y-4 rounded-xl border border-[#e4e7ec] bg-[#fafbfd] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#e4e7ec] pb-3">
                      <div>
                        <p className="font-mono text-[11px] text-[#737373]">
                          ID ORDER: {trackedOrder.id}
                        </p>
                        <h3 className="mt-0.5 text-base font-bold text-[#141c27]">
                          {trackedOrder.companyName ?? trackedOrder.clientName}
                        </h3>
                        <p className="text-xs text-[#555d68]">
                          Lokasi: {trackedOrder.location}
                        </p>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold uppercase ${trackedOrder.status === "COMPLETED"
                          ? "bg-emerald-100 text-emerald-800"
                          : trackedOrder.status === "APPROVED"
                            ? "bg-blue-100 text-blue-800"
                            : trackedOrder.status === "REJECTED"
                              ? "bg-red-100 text-red-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                      >
                        {trackedOrder.status === "REJECTED" ? (
                          <XCircle className="h-3 w-3" />
                        ) : trackedOrder.status === "COMPLETED" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {trackedOrder.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                      <div className="rounded-lg bg-white p-3 border border-[#e4e7ec]">
                        <p className="text-[11px] text-[#737373]">
                          Estimasi Biaya
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-[#141c27]">
                          {formatCurrencyIdr(trackedOrder.estimatedPrice)}
                        </p>
                      </div>

                      <div className="rounded-lg bg-white p-3 border border-[#e4e7ec]">
                        <p className="text-[11px] text-[#737373]">
                          Status Tiket Teknisi (PIC)
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-[#141c27]">
                          <Wrench className="h-3.5 w-3.5 text-[#f25f22]" />
                          <span>
                            {trackedOrder.ticket
                              ? `${trackedOrder.ticket.status}${trackedOrder.ticket.pic
                                ? ` · ${trackedOrder.ticket.pic.name}`
                                : ""
                              }`
                              : "Belum Dijadwalkan"}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg bg-white p-3 border border-[#e4e7ec] text-xs leading-relaxed text-[#555d68]">
                      <p className="font-semibold text-[#141c27]">
                        Deskripsi Keluhan:
                      </p>
                      <p className="mt-1 whitespace-pre-line">
                        {sanitizeDynamicText(trackedOrder.issueDescription)}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </Reveal>

        {/* Right Column: HQ Bandung Card & Regional Depots */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* Card 1: Kantor Pusat & Fabrikasi */}
          <Reveal direction="right" delayMs={80}>
            <div className="space-y-3.5 rounded-xl border border-[#e4e7ec]/80 bg-white p-5 shadow-2xs transition-shadow duration-300 hover:shadow-md">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e6eefd]">
                    <img
                      src="/figma/contact-hq-building.svg"
                      alt=""
                      className="h-4 w-4"
                    />
                  </div>
                  <div>
                    <h2 className="text-[15px] font-bold text-[#141c27]">
                      Kantor Pusat &amp; Fabrikasi
                    </h2>
                    <p className="text-[11.5px] font-medium text-[#5d5e62]">
                      Bandung Headquarters &amp; Lab
                    </p>
                  </div>
                </div>

                <span className="rounded bg-[#e6eefd] px-2 py-0.5 text-[10px] font-bold tracking-[1px] uppercase text-[#555d68]">
                  HQ PUSAT
                </span>
              </div>

              <div className="space-y-1.5 rounded-lg bg-[#eff4ff] p-3.5 text-xs">
                <div className="flex items-start gap-2 text-[13px] leading-snug text-[#141c27]">
                  <img
                    src="/figma/contact-hq-pin.svg"
                    alt=""
                    className="mt-0.5 h-3.5 w-2.5 shrink-0"
                  />
                  <p>
                    Jl. Setra Dago Barat No.9, Antapani Wetan, Kec. Antapani, Kota
                    Bandung, Jawa Barat 40291
                  </p>
                </div>
                <div className="flex items-center gap-2 pl-4 text-[#5d5e62]">
                  <img
                    src="/figma/contact-hq-clock.svg"
                    alt=""
                    className="h-3 w-3"
                  />
                  <span>Senin – Jumat: 08:30 – 17:30 WIB</span>
                </div>
                <div className="flex items-center gap-2 pl-4 font-medium text-[#141c27]">
                  <img
                    src="/figma/contact-hq-noc.svg"
                    alt=""
                    className="h-2.5 w-2.5"
                  />
                  <span>Sabtu &amp; Minggu: Siaga Pemeliharaan NOC</span>
                </div>
              </div>

              {showInteractiveMap ? (
                <div className="space-y-2">
                  <DynamicHqLeafletMap />
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => setShowInteractiveMap(false)}
                      className="cursor-pointer font-semibold text-[#555d68] hover:text-[#141c27]"
                    >
                      ← Kembali ke Pratinjau
                    </button>
                    <a
                      href="https://www.google.com/maps/search/?api=1&query=-6.9147,107.6582"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#f25f22] hover:underline"
                    >
                      Buka di Google Maps ↗
                    </a>
                  </div>
                </div>
              ) : (
                <div className="relative h-36 w-full overflow-hidden rounded-lg">
                  <img
                    src="/figma/contact-map-antapani.png"
                    alt="Lab Uji Coba Videotron Antapani"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#29313c]/90 via-[#29313c]/40 to-transparent" />
                  <div className="absolute inset-x-3.5 bottom-3 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#eaf1ff]">
                        Lab Uji Coba Videotron Antapani
                      </p>
                      <p className="font-mono text-[10.5px] text-[#bfc7d4]">
                        Lat: -6.9147° S, Long: 107.6582° E
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowInteractiveMap(true)}
                        className="cursor-pointer rounded bg-white/15 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-xs hover:bg-white/25"
                      >
                        Peta Live
                      </button>
                      <a
                        href="https://www.google.com/maps/search/?api=1&query=-6.9147,107.6582"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded bg-[#f25f22] px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs hover:bg-[#dc4f14]"
                      >
                        <span>Arahkan</span>
                        <img
                          src="/figma/contact-map-dir.svg"
                          alt=""
                          className="h-2.5 w-2.5"
                        />
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Reveal>

          {/* Card 2: Jaringan Depo Regional */}
          <Reveal direction="right" delayMs={160}>
            <div className="space-y-3.5 rounded-xl border border-[#e4e7ec]/80 bg-white p-5 shadow-2xs transition-shadow duration-300 hover:shadow-md">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e6eefd]">
                  <img
                    src="/figma/contact-regional-hub.svg"
                    alt=""
                    className="h-4 w-4"
                  />
                </div>
                <div>
                  <h2 className="text-[15px] font-bold text-[#141c27]">
                    Jaringan Depo Regional
                  </h2>
                  <p className="text-[11.5px] font-medium text-[#5d5e62]">
                    Hub Logistik &amp; Teknisi Lapangan
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {REGIONAL_DEPOTS.map((depot) => (
                  <div
                    key={depot.city}
                    className="space-y-0.5 rounded-lg bg-[#eff4ff] p-2.5 transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#e6eefd]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-[#141c27]">
                        {depot.city}
                      </span>
                      <span className="rounded bg-[#e6eefd] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#f25f22]">
                        {depot.badge}
                      </span>
                    </div>
                    <p className="text-xs leading-snug text-[#5d5e62]">
                      {depot.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
