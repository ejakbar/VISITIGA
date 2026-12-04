"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { sanitizeDynamicText } from "@/lib/sanitize";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  GitBranch,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  RefreshCw,
  Ticket,
  User,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import {
  PrintDocumentHeader,
  PrintSignatureGrid,
} from "@/components/portal/print-document-layout";
import { resolveBackendMediaUrl } from "@/lib/api";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  BRANCH_LABELS,
  BRANCH_OPTIONS,
  type Branch,
} from "@/lib/auth";
import {
  completeServiceOrder,
  fetchPicOptions,
  fetchServiceOrderById,
  reviewServiceOrder,
  type PicOptionDto,
  type ServiceOrderDto,
} from "@/lib/portal-api";

function ServiceRequestDetailContent() {
  const params = useParams<{ id: string }>();
  const orderId = params.id;
  const { lastEvent } = usePortalContext();

  const [order, setOrder] = useState<ServiceOrderDto | null>(null);
  const [pics, setPics] = useState<PicOptionDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [estimatedPrice, setEstimatedPrice] = useState("");
  const [picBranchFilter, setPicBranchFilter] = useState<Branch | "ALL">("ALL");
  const [selectedPicId, setSelectedPicId] = useState("");
  const [ticketTitle, setTicketTitle] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const [detail, picList] = await Promise.all([
        fetchServiceOrderById(orderId),
        fetchPicOptions().catch(() => []),
      ]);
      setOrder(detail);
      setPics(picList);
      setEstimatedPrice(
        detail.estimatedPrice ? String(detail.estimatedPrice) : "",
      );
      setSelectedPicId(detail.ticket?.pic?.id ?? "");
      setTicketTitle(
        `Servis Klien: ${detail.companyName ?? detail.clientName} (${detail.location})`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat detail pengajuan servis.",
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (lastEvent) {
      void loadDetail();
    }
  }, [lastEvent, loadDetail]);

  const handleReview = async (decision: "APPROVED" | "REJECTED") => {
    if (!order) return;
    setError(null);
    setFeedback(null);

    if (decision === "APPROVED") {
      const priceNum = Number(estimatedPrice);
      if (!Number.isFinite(priceNum) || priceNum <= 0) {
        setError("Estimasi harga wajib diisi dengan angka lebih dari 0.");
        return;
      }
    }

    setSubmitting(true);
    try {
      await reviewServiceOrder(order.id, {
        status: decision,
        estimatedPrice:
          decision === "APPROVED" ? Number(estimatedPrice) : undefined,
        picId:
          decision === "APPROVED" && selectedPicId ? selectedPicId : undefined,
        ticketTitle:
          decision === "APPROVED" && ticketTitle.trim()
            ? ticketTitle.trim()
            : undefined,
      });
      setFeedback(
        decision === "APPROVED"
          ? "Order disetujui & tiket OPEN otomatis dibuat untuk PIC."
          : "Order servis ditandai REJECTED.",
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses review.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async () => {
    if (!order) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);
    try {
      await completeServiceOrder(order.id);
      setFeedback("Order servis diselesaikan (COMPLETED).");
      await loadDetail();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyelesaikan order.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !order) {
    return (
      <div className="py-16 text-center text-xs text-[#555d68]">
        Memuat detail pengajuan servis...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-4">
        <Link
          href="/portal/service-requests"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#555d68] hover:text-[#f25f22]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Daftar Pengajuan Servis</span>
        </Link>
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-xs text-red-700">
          {error ?? "Pengajuan servis tidak ditemukan."}
        </div>
      </div>
    );
  }

  const orderCode = `SR-${order.id.slice(0, 6).toUpperCase()}`;

  const isRejected = order.status === "REJECTED";
  const isCompleted = order.status === "COMPLETED";
  const isResolved = order.ticket?.status === "RESOLVED";
  const isInProgress = order.ticket?.status === "IN_PROGRESS";
  const isApproved = order.status === "APPROVED";

  const activeStageNumber = isCompleted
    ? 5
    : isRejected
      ? 2
      : isResolved
        ? 5
        : isInProgress
          ? 4
          : isApproved
            ? 3
            : 2;

  const flowSteps = [
    {
      num: 1,
      title: "Pengajuan",
      subtitle: "Registrasi Keluhan Klien",
      actor: "Klien",
      icon: FileText,
      state: "done" as const,
    },
    {
      num: 2,
      title: isRejected ? "Ditolak" : "Verifikasi & ACC",
      subtitle: isRejected ? "Pengajuan Ditolak" : "Estimasi Biaya & Tiket",
      actor: "Admin Servis",
      icon: ClipboardCheck,
      state: isRejected
        ? ("rejected" as const)
        : isApproved || isCompleted
          ? ("done" as const)
          : ("current" as const),
    },
    {
      num: 3,
      title: "Foto Awal",
      subtitle: "Bukti Kondisi Masalah",
      actor: order.ticket?.pic?.name ?? "PIC / Teknisi",
      icon: Camera,
      state: isRejected
        ? ("upcoming" as const)
        : isInProgress || isResolved || isCompleted
          ? ("done" as const)
          : isApproved
            ? ("current" as const)
            : ("upcoming" as const),
    },
    {
      num: 4,
      title: "Pemulihan",
      subtitle: "Perbaikan & Foto Akhir",
      actor: order.ticket?.pic?.name ?? "PIC / Teknisi",
      icon: Wrench,
      state: isRejected
        ? ("upcoming" as const)
        : isResolved || isCompleted
          ? ("done" as const)
          : isInProgress
            ? ("current" as const)
            : ("upcoming" as const),
    },
    {
      num: 5,
      title: "Selesai",
      subtitle: "Penutupan Order Servis",
      actor: "Admin Servis",
      icon: CheckCircle2,
      state: isRejected
        ? ("upcoming" as const)
        : isCompleted
          ? ("done" as const)
          : isResolved
            ? ("current" as const)
            : ("upcoming" as const),
    },
  ];

  const activeStepMeta =
    flowSteps.find((s) => s.num === activeStageNumber) ?? flowSteps[1];

  return (
    <>
      <div className="space-y-5 print:hidden">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              href="/portal/service-requests"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#555d68] hover:text-[#f25f22]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Daftar Pengajuan Servis</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
                Detail &amp; Review Pengajuan Servis
              </h1>
              <span className="rounded-lg bg-[#fff4ef] px-2.5 py-0.5 font-mono text-xs font-bold text-[#f25f22]">
                {orderCode}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${
                  order.status === "PENDING"
                    ? "bg-amber-100 text-amber-800"
                    : order.status === "APPROVED"
                      ? "bg-blue-100 text-blue-800"
                      : order.status === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-700"
                }`}
              >
                {order.status === "PENDING" && <Clock className="h-3 w-3" />}
                {order.status === "APPROVED" && (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                {order.status === "COMPLETED" && (
                  <CheckCircle2 className="h-3 w-3" />
                )}
                {order.status === "REJECTED" && <XCircle className="h-3 w-3" />}
                {order.status}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak Dokumen Order</span>
          </button>
        </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Top Stepper: Alur Pelayanan Servis */}
      <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
              <GitBranch className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#141c27]">
                Alur Pelayanan Servis
              </h2>
              <p className="text-[11px] text-[#555d68]">
                Tahapan penanganan dari pengajuan klien hingga verifikasi
                lapangan dan penyelesaian order
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-full border border-[#e4e7ec] bg-white px-3 py-1 font-medium text-[#555d68]">
              Tahap {activeStageNumber} dari 5:{" "}
              <strong
                className={
                  isRejected
                    ? "text-red-600"
                    : isCompleted
                      ? "text-emerald-600"
                      : "text-[#f25f22]"
                }
              >
                {activeStepMeta.title}
              </strong>
            </span>
            <span className="rounded-full bg-[#fff4ef] px-3 py-1 font-semibold text-[#f25f22]">
              PIC: {activeStepMeta.actor}
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-5 sm:gap-0">
          {flowSteps.map((step, idx) => {
            const StepIcon = step.icon;
            const isLast = idx === flowSteps.length - 1;
            const lineCompleted = step.state === "done";

            return (
              <div
                key={step.num}
                className="relative flex flex-row items-start gap-3 sm:flex-col sm:items-center sm:gap-0 sm:text-center"
              >
                {/* Connecting Line (Desktop) */}
                {!isLast && (
                  <div
                    aria-hidden="true"
                    className={`hidden sm:block absolute top-5 left-[calc(50%+24px)] right-[calc(-50%+24px)] h-0.5 ${
                      lineCompleted ? "bg-emerald-500" : "bg-slate-200"
                    }`}
                  />
                )}

                {/* Circle */}
                <div className="relative z-10 shrink-0">
                  {step.state === "done" ? (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500 text-white ring-4 ring-emerald-50">
                      <Check className="h-4 w-4 stroke-[2.5]" />
                    </div>
                  ) : step.state === "current" ? (
                    <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#f25f22] text-white ring-4 ring-[#fff4ef]">
                      <StepIcon className="h-4 w-4" />
                      <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-white" />
                    </div>
                  ) : step.state === "rejected" ? (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-white ring-4 ring-red-50">
                      <X className="h-4 w-4 stroke-[2.5]" />
                    </div>
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-400">
                      <StepIcon className="h-4 w-4" />
                    </div>
                  )}
                </div>

                {/* Labels */}
                <div className="sm:mt-3 sm:px-2">
                  <p
                    className={`font-mono text-[10px] font-bold tracking-wider uppercase ${
                      step.state === "done"
                        ? "text-emerald-600"
                        : step.state === "current"
                          ? "text-[#f25f22]"
                          : step.state === "rejected"
                            ? "text-red-600"
                            : "text-slate-400"
                    }`}
                  >
                    Tahap {step.num}
                  </p>
                  <p
                    className={`mt-0.5 text-xs font-bold ${
                      step.state === "upcoming"
                        ? "text-slate-500"
                        : "text-[#141c27]"
                    }`}
                  >
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-[#555d68]">
                    {step.subtitle}
                  </p>
                  <span
                    className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      step.state === "done"
                        ? "bg-emerald-50 text-emerald-700"
                        : step.state === "current"
                          ? "bg-[#fff4ef] text-[#f25f22]"
                          : step.state === "rejected"
                            ? "bg-red-50 text-red-700"
                            : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {step.actor}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left 7 cols: Client Info + Progress + Related Ticket */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
            <h2 className="mb-4 text-sm font-bold text-[#141c27]">
              Informasi Klien & Keluhan
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff4ff] text-[#141c27]">
                  <User className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-medium text-[#555d68]">
                    Nama Klien
                  </p>
                  <p className="text-xs font-bold text-[#141c27]">
                    {order.clientName}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff4ff] text-[#141c27]">
                  <Building2 className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-medium text-[#555d68]">
                    Perusahaan / Instansi
                  </p>
                  <p className="text-xs font-bold text-[#141c27]">
                    {order.companyName ?? "—"}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff4ff] text-[#141c27]">
                  <Phone className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-medium text-[#555d68]">
                    Telepon / WhatsApp
                  </p>
                  <p className="font-mono text-xs font-bold text-[#141c27]">
                    {order.clientPhone}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eff4ff] text-[#141c27]">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-medium text-[#555d68]">
                    Lokasi
                  </p>
                  <p className="text-xs font-bold text-[#141c27]">
                    {order.location}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-[#f8f9ff] p-4 text-xs ring-1 ring-slate-900/[0.04]">
              <p className="mb-1 font-semibold text-[#555d68]">
                Deskripsi Keluhan:
              </p>
              <p className="leading-relaxed text-[#141c27]">
                {sanitizeDynamicText(order.issueDescription)}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-[11px] text-[#555d68]">
                Diajukan pada{" "}
                <strong className="text-[#141c27]">
                  {new Date(order.createdAt).toLocaleString("id-ID")}
                </strong>
              </p>
              <a
                href={`https://wa.me/${order.clientPhone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Hubungi Klien via WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Related Ticket */}
          {order.ticket && (
            <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
                    <Ticket className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-xs font-bold text-[#141c27]">
                      Tiket Terkait: {order.ticket.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#555d68]">
                      Status Tiket:{" "}
                      <strong className="font-mono text-[#141c27]">
                        {order.ticket.status}
                      </strong>{" "}
                      · PIC:{" "}
                      <strong className="text-[#141c27]">
                        {order.ticket.pic?.name ?? "Belum ditugaskan"}
                      </strong>
                    </p>
                  </div>
                </div>
                <Link
                  href={`/portal/tickets/${order.ticket.id}`}
                  className="rounded-xl border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                >
                  Buka Detail Tiket →
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Right 5 cols: Review & Action Form */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]">
            <h2 className="mb-1 text-sm font-bold text-[#141c27]">
              Keputusan & Penugasan Servis
            </h2>
            <p className="mb-4 text-[11px] text-[#555d68]">
              {order.status === "PENDING"
                ? "Masukkan estimasi biaya dan tugaskan teknisi untuk menyetujui pengajuan ini."
                : "Ringkasan keputusan dan status penyelesaian order servis."}
            </p>

            {order.status === "PENDING" ? (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                    Estimasi Harga Servis (Rp) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={estimatedPrice}
                    onChange={(e) => setEstimatedPrice(e.target.value)}
                    placeholder="Contoh: 4500000"
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] px-3 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                    Judul Tiket Teknisi (Opsional)
                  </label>
                  <input
                    type="text"
                    value={ticketTitle}
                    onChange={(e) => setTicketTitle(e.target.value)}
                    className="h-9 w-full rounded-lg border border-transparent bg-[#eff4ff] px-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-[#141c27]">
                      Tugaskan PIC / Teknisi Terdekat (Opsional)
                    </label>
                    <FilterDropdown
                      icon={MapPin}
                      ariaLabel="Filter cabang PIC"
                      value={picBranchFilter}
                      onChange={setPicBranchFilter}
                      options={[
                        { value: "ALL", label: "Semua Cabang", icon: MapPin },
                        ...BRANCH_OPTIONS.map((b) => ({
                          value: b.value,
                          label: b.label,
                          icon: MapPin,
                        })),
                      ]}
                    />
                  </div>
                  <select
                    value={selectedPicId}
                    onChange={(e) => setSelectedPicId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#e4e7ec] bg-white px-3 text-xs text-[#141c27] focus:border-[#f25f22] focus:outline-none"
                  >
                    <option value="">-- Pilih PIC nanti --</option>
                    {pics
                      .filter(
                        (p) =>
                          picBranchFilter === "ALL" ||
                          (p.branch ?? "BANDUNG") === picBranchFilter,
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (@{p.username}) —{" "}
                          {BRANCH_LABELS[p.branch ?? "BANDUNG"]}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleReview("REJECTED")}
                    className="cursor-pointer rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    Tolak (REJECT)
                  </button>
                  <VisitigaButton
                    type="button"
                    size="sm"
                    disabled={submitting}
                    onClick={() => void handleReview("APPROVED")}
                  >
                    {submitting ? "Memproses..." : "ACC & Buat Tiket OPEN"}
                  </VisitigaButton>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl bg-[#f8f9ff] p-4 text-xs ring-1 ring-slate-900/[0.04]">
                  <p className="text-[#555d68]">Estimasi Harga Disetujui</p>
                  <p className="mt-1 font-mono text-base font-extrabold text-[#141c27]">
                    {order.estimatedPrice
                      ? `Rp ${Number(order.estimatedPrice).toLocaleString("id-ID")}`
                      : "—"}
                  </p>
                </div>

                {order.status === "APPROVED" &&
                  order.ticket?.status === "RESOLVED" && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleComplete()}
                      className="w-full cursor-pointer rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {submitting
                        ? "Menyelesaikan..."
                        : "Tandai Order COMPLETED"}
                    </button>
                  )}

                {order.status === "APPROVED" &&
                  order.ticket?.status !== "RESOLVED" && (
                    <p className="rounded-xl border border-blue-200 bg-[#eff4ff] p-3 text-[11px] text-[#141c27]">
                      Menunggu teknisi menyelesaikan tiket dan mengunggah foto
                      pemulihan sebelum order dapat ditandai{" "}
                      <strong>COMPLETED</strong>.
                    </p>
                  )}
              </div>
            )}
          </div>
        </div>
      </div>
      </div>

      {/* Dedicated Formal A4 Print Document (Admin Service Order & Quotation) */}
      <div className="hidden print:block text-slate-900">
        <PrintDocumentHeader
          title="DOKUMEN ORDER SERVIS & ESTIMASI BIAYA"
          subtitle="Konfirmasi Pengajuan Layanan, Estimasi Biaya & Penugasan Teknisi"
          docNumber={orderCode}
          statusLabel={order.status}
        />

        <table className="w-full border-collapse border border-slate-400 text-[11px]">
          <tbody>
            <tr>
              <td className="w-36 border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Nomor Order
              </td>
              <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold">
                {orderCode}
              </td>
              <td className="w-36 border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Tanggal Pengajuan
              </td>
              <td className="border border-slate-300 px-3 py-1.5">
                {new Date(order.createdAt).toLocaleString("id-ID")}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Nama Klien / PIC
              </td>
              <td className="border border-slate-300 px-3 py-1.5 font-semibold">
                {order.clientName}
              </td>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Perusahaan
              </td>
              <td className="border border-slate-300 px-3 py-1.5">
                {order.companyName ?? "-"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                No. Telepon
              </td>
              <td className="border border-slate-300 px-3 py-1.5 font-mono">
                {order.clientPhone}
              </td>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Email Klien
              </td>
              <td className="border border-slate-300 px-3 py-1.5">
                {order.clientEmail ?? "-"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Lokasi Pekerjaan
              </td>
              <td className="border border-slate-300 px-3 py-1.5" colSpan={3}>
                {order.location}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mt-4 border border-slate-400">
          <div className="border-b border-slate-300 bg-slate-100 px-3 py-1.5 text-[11px] font-bold uppercase">
            Keluhan &amp; Permintaan Layanan Servis
          </div>
          <p className="whitespace-pre-line px-3 py-2.5 text-[11px] leading-relaxed text-slate-800">
            {sanitizeDynamicText(order.issueDescription)}
          </p>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-[11px] font-bold tracking-wide uppercase">
            Ringkasan Persetujuan &amp; Penugasan
          </p>
          <table className="w-full border-collapse border border-slate-400 text-[11px]">
            <tbody>
              <tr>
                <td className="w-44 border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                  Status Verifikasi Admin
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-bold">
                  {order.status}
                </td>
                <td className="w-40 border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                  Estimasi Biaya (ACC)
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold">
                  {order.estimatedPrice
                    ? `Rp ${Number(order.estimatedPrice).toLocaleString("id-ID")}`
                    : "Menunggu Review Admin"}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                  Nomor Tiket Teknisi
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-mono">
                  {order.ticket
                    ? `#TKT-${order.ticket.id.slice(0, 6).toUpperCase()} (${order.ticket.status})`
                    : "Belum dibuat"}
                </td>
                <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                  PIC Ditugaskan
                </td>
                <td className="border border-slate-300 px-3 py-1.5 font-semibold">
                  {order.ticket?.pic?.name ?? "Belum ditugaskan"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {(order.ticket?.problemPhotoUrl || order.ticket?.resolvedPhotoUrl) && (
          <div className="mt-4 break-inside-avoid">
            <p className="mb-1.5 text-[11px] font-bold tracking-wide uppercase">
              Dokumentasi Foto Penanganan
            </p>
            <div className="grid grid-cols-2 gap-4">
              {order.ticket?.problemPhotoUrl && (
                <div className="border border-slate-300 p-2">
                  <p className="mb-1 text-center text-[10px] font-bold uppercase">
                    Foto Kondisi Awal
                  </p>
                  <img
                    src={
                      resolveBackendMediaUrl(order.ticket.problemPhotoUrl) ??
                      order.ticket.problemPhotoUrl
                    }
                    alt="Foto kondisi awal"
                    className="h-40 w-full bg-slate-50 object-contain"
                  />
                </div>
              )}
              {order.ticket?.resolvedPhotoUrl && (
                <div className="border border-slate-300 p-2">
                  <p className="mb-1 text-center text-[10px] font-bold uppercase">
                    Foto Kondisi Pemulihan
                  </p>
                  <img
                    src={
                      resolveBackendMediaUrl(order.ticket.resolvedPhotoUrl) ??
                      order.ticket.resolvedPhotoUrl
                    }
                    alt="Foto kondisi pemulihan"
                    className="h-40 w-full bg-slate-50 object-contain"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        <PrintSignatureGrid
          locationDateText={`Dicetak pada ${new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}`}
          signers={[
            {
              roleLabel: "Admin Layanan Pelanggan",
              titleLabel: "PT Visi Tiga Media",
            },
            {
              roleLabel: "PIC Teknisi Lapangan",
              nameLabel: order.ticket?.pic?.name,
              titleLabel: "Divisi Teknis",
            },
            {
              roleLabel: "Klien / Pemohon Servis",
              nameLabel: order.clientName,
              titleLabel: order.companyName ?? "Pemohon",
            },
          ]}
        />
      </div>
    </>
  );
}

export default function ServiceRequestDetailPage() {
  return (
    <PortalShell
      title="Detail Pengajuan Servis"
      allowedRoles={["SUPER_ADMIN", "ADMIN"]}
    >
      <ServiceRequestDetailContent />
    </PortalShell>
  );
}
