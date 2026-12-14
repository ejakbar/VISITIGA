"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  FileWarning,
  MapPin,
  Maximize2,
  Minus,
  Monitor,
  PackageMinus,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  UserPlus,
  Video,
  Wrench,
  X,
} from "lucide-react";
import { CctvHlsPlayer } from "@/components/portal/cctv-hls-player";
import { RustdeskPasswordCopyButton } from "@/components/portal/pc-status-badge";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import {
  PrintDocumentHeader,
  PrintSignatureGrid,
} from "@/components/portal/print-document-layout";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { resolveBackendMediaUrl } from "@/lib/api";
import { BRANCH_LABELS } from "@/lib/auth";
import {
  adjustTicketSparepart,
  assignTicketPic,
  fetchNocSiteById,
  fetchPicOptions,
  fetchTicketById,
  fetchWarehouseItems,
  reportTicketSparepart,
  resolveTicket,
  startTicketProgress,
  verifyTicket,
  type InventoryItemDto,
  type PicOptionDto,
  type TicketDto,
  type VideotronSiteDto,
} from "@/lib/portal-api";

const cardClass =
  "rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";

function TicketDetailBentoContent() {
  const params = useParams<{ id: string }>();
  const ticketId = params.id;
  const { user, lastEvent } = usePortalContext();

  const [ticket, setTicket] = useState<TicketDto | null>(null);
  const [siteDetail, setSiteDetail] = useState<VideotronSiteDto | null>(null);
  const [pics, setPics] = useState<PicOptionDto[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItemDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [assignPicId, setAssignPicId] = useState("");
  const [problemPhotoFile, setProblemPhotoFile] = useState<File | null>(null);
  const [problemPhotoUrl, setProblemPhotoUrl] = useState("");
  const [resolvedPhotoFile, setResolvedPhotoFile] = useState<File | null>(null);
  const [resolvedPhotoUrl, setResolvedPhotoUrl] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [sparepartItemId, setSparepartItemId] = useState("");
  const [sparepartQty, setSparepartQty] = useState("1");
  const [sparepartNotes, setSparepartNotes] = useState("");

  // SLA Verification Checklist
  const [slaRgbwPassed, setSlaRgbwPassed] = useState(false);
  const [slaClientApproved, setSlaClientApproved] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  const [uploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verificationNotesInput, setVerificationNotesInput] = useState("");
  const [previewPhoto, setPreviewPhoto] = useState<{
    url: string;
    title: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTicket = useCallback(async () => {
    setLoading(true);
    try {
      const [tData, picList, wList] = await Promise.all([
        fetchTicketById(ticketId),
        fetchPicOptions().catch(() => []),
        fetchWarehouseItems({ category: "SPAREPART_ASSET" }).catch(() => []),
      ]);
      setTicket(tData);
      setPics(picList);
      setInventoryItems(wList);
      setAssignPicId(tData.picId ?? "");
      setProblemPhotoUrl(tData.problemPhotoUrl ?? "");
      setResolvedPhotoUrl(tData.resolvedPhotoUrl ?? "");
      setVerificationNotesInput(tData.verificationNotes ?? "");
      if (tData.status === "RESOLVED") {
        setSlaRgbwPassed(true);
        setSlaClientApproved(true);
      }
      if (wList.length > 0) {
        setSparepartItemId((prev) => prev || wList[0].id);
      }
      if (tData.siteId) {
        const sData = await fetchNocSiteById(tData.siteId).catch(() => null);
        setSiteDetail(sData);
      } else {
        setSiteDetail(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat tiket.");
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    void loadTicket();
  }, [loadTicket]);

  useEffect(() => {
    if (!previewPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewPhoto(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [previewPhoto]);

  useEffect(() => {
    if (lastEvent) void loadTicket();
  }, [lastEvent, loadTicket]);

  const handleSelectPhotoFile = (
    file: File | undefined,
    onDoneUrl: (url: string) => void,
    onDoneFile: (f: File | null) => void,
  ) => {
    if (!file) return;
    setError(null);
    onDoneFile(file);
    onDoneUrl(URL.createObjectURL(file));
  };

  const handleCopyRustdesk = (id: string) => {
    void navigator.clipboard?.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleAssign = async () => {
    if (!ticket || !assignPicId) return;
    setSubmitting(true);
    setError(null);
    try {
      await assignTicketPic(ticket.id, assignPicId);
      setFeedback("PIC teknisi berhasil diperbarui.");
      await loadTicket();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menugaskan PIC.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStart = async () => {
    if (!ticket) return;
    if (!problemPhotoFile && !ticket.problemPhotoUrl) {
      setError("Foto bukti masalah wajib diunggah untuk memulai pengerjaan.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await startTicketProgress(ticket.id, {
        photo: problemPhotoFile ?? undefined,
        picId: assignPicId || undefined,
      });
      setProblemPhotoFile(null);
      setFeedback("Tiket berstatus IN_PROGRESS dengan foto bukti masalah.");
      await loadTicket();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memulai tiket.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSparepart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !sparepartItemId) return;
    setSubmitting(true);
    setError(null);
    try {
      await reportTicketSparepart(ticket.id, {
        itemId: sparepartItemId,
        quantity: Number(sparepartQty),
        notes: sparepartNotes.trim() || undefined,
      });
      setSparepartNotes("");
      setFeedback(
        "Pemakaian suku cadang dicatat & stok gudang dipotong permanen (SERVICE_PART_OUT).",
      );
      await loadTicket();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memotong stok suku cadang.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdjustSparepart = async (itemId: string, nextQty: number) => {
    if (!ticket) return;
    setSubmitting(true);
    setError(null);
    try {
      await adjustTicketSparepart(ticket.id, itemId, Math.max(0, nextQty));
      setFeedback(
        nextQty <= 0
          ? "Komponen dihapus & stok dikembalikan ke gudang."
          : "Jumlah komponen terpasang diperbarui & stok gudang disesuaikan.",
      );
      await loadTicket();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyesuaikan jumlah suku cadang.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async () => {
    if (!ticket) return;
    if (!resolvedPhotoFile) {
      setError("Foto bukti pemulihan wajib diunggah sebelum menutup tiket.");
      return;
    }
    if (!slaRgbwPassed || !slaClientApproved) {
      setError(
        "Lengkapi seluruh checklist Verifikasi Standar SLA sebelum menutup tiket.",
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await resolveTicket(ticket.id, {
        photo: resolvedPhotoFile,
        resolutionNotes: resolutionNotes.trim() || undefined,
      });
      setResolvedPhotoFile(null);
      setFeedback("Tiket berhasil ditutup (RESOLVED) dengan foto pemulihan.");
      await loadTicket();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menutup tiket.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyActivity = async (
    decision: "VERIFIED" | "NEEDS_REVISION",
  ) => {
    if (!ticket) return;
    const notes = verificationNotesInput.trim();
    if (decision === "NEEDS_REVISION" && !notes) {
      setError(
        "Catatan verifikasi wajib diisi jika kegiatan PIC dinilai Belum Sesuai.",
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await verifyTicket(ticket.id, {
        verificationStatus: decision,
        verificationNotes: notes || undefined,
      });
      setFeedback(
        decision === "VERIFIED"
          ? "Kegiatan PIC berhasil diverifikasi: Sudah Sesuai."
          : "Tiket ditandai Belum Sesuai & dikembalikan ke PIC untuk revisi.",
      );
      await loadTicket();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan verifikasi tiket.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !ticket) {
    return (
      <div className="py-16 text-center text-xs text-[#555d68]">
        Memuat detail tiket & controller videotron...
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="py-16 text-center text-xs text-red-600">
        {error ?? "Tiket tidak ditemukan."}
      </div>
    );
  }

  const isPic = user.role === "PIC";
  const isAdminReviewer =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const rustdeskId = siteDetail?.rustdeskId ?? ticket.site?.rustdeskId ?? null;
  const rustdeskPassword =
    siteDetail?.rustdeskPassword ?? ticket.site?.rustdeskPassword ?? null;
  const hasProblemPhoto = Boolean(problemPhotoUrl);
  const hasResolvedPhoto = Boolean(resolvedPhotoUrl);
  const canResolve =
    ticket.status === "IN_PROGRESS" &&
    hasProblemPhoto &&
    hasResolvedPhoto &&
    slaRgbwPassed &&
    slaClientApproved;

  const groupedSpareparts = (() => {
    const rawMoves = ticket.stockMovements ?? ticket.movements ?? [];
    const groupedMap = new Map<
      string,
      {
        itemId: string;
        sku: string;
        name: string;
        quantity: number;
      }
    >();
    for (const m of rawMoves) {
      const key = m.item?.id ?? m.itemId ?? m.id;
      const prev = groupedMap.get(key);
      if (prev) {
        prev.quantity += Math.abs(m.quantity);
      } else {
        groupedMap.set(key, {
          itemId: key,
          sku: m.item?.sku ?? "SKU",
          name: m.item?.name ?? "Komponen",
          quantity: Math.abs(m.quantity),
        });
      }
    }
    return Array.from(groupedMap.values());
  })();

  const ticketCode = `TKT-${ticket.id.slice(0, 6).toUpperCase()}`;
  const problemPhotoAbs = resolveBackendMediaUrl(
    ticket.problemPhotoUrl ?? problemPhotoUrl,
  );
  const resolvedPhotoAbs = resolveBackendMediaUrl(
    ticket.resolvedPhotoUrl ?? resolvedPhotoUrl,
  );

  return (
    <>
      <div className="space-y-5 print:hidden">
      {/* Top Utility Context Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#555d68]">
            <Link
              href="/portal/tickets"
              className="inline-flex items-center gap-1 rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1 font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Daftar Tiket</span>
            </Link>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${ticket.status === "OPEN"
                ? "bg-red-100 text-red-700"
                : ticket.status === "IN_PROGRESS"
                  ? "bg-[#fff4ef] text-[#f25f22]"
                  : "bg-emerald-100 text-emerald-700"
                }`}
            >
              ● {ticket.status}
            </span>
            {ticket.status !== "OPEN" && (
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${ticket.verificationStatus === "VERIFIED"
                  ? "bg-emerald-100 text-emerald-800"
                  : ticket.verificationStatus === "NEEDS_REVISION"
                    ? "bg-red-100 text-red-700"
                    : "bg-amber-100 text-amber-800"
                  }`}
              >
                {ticket.verificationStatus === "VERIFIED"
                  ? "✓ Verifikasi: Sesuai"
                  : ticket.verificationStatus === "NEEDS_REVISION"
                    ? "! Verifikasi: Belum Sesuai"
                    : "⏳ Menunggu Verifikasi Admin"}
              </span>
            )}
            <span className="rounded bg-[#fff4ef] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#f25f22]">
              #TKT-{ticket.id.slice(0, 6).toUpperCase()}
            </span>
            <span className="font-semibold text-[#141c27]">
              {ticket.serviceOrder?.companyName ??
                ticket.serviceOrder?.clientName ??
                ticket.site?.name ??
                "Operasional Internal"}
            </span>
          </div>

          <p className="mt-2 flex items-center gap-1.5 text-xs text-[#555d68]">
            <MapPin className="h-3.5 w-3.5 text-[#f25f22]" />
            <span>
              {ticket.site?.location ??
                ticket.serviceOrder?.location ??
                "Lokasi Lapangan"}
            </span>
          </p>
          <h1 className="mt-1 text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            {ticket.title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Cetak SPK</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}
      {ticket.verificationStatus === "NEEDS_REVISION" && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <p className="font-bold">
            Perlu Revisi PIC — Admin menandai kegiatan belum sesuai
          </p>
          {ticket.verificationNotes && (
            <p className="mt-1 text-red-700">
              Catatan Admin: {ticket.verificationNotes}
            </p>
          )}
          {ticket.verifiedBy && (
            <p className="mt-1 font-mono text-[10.5px] text-red-600">
              Oleh {ticket.verifiedBy.name}
              {ticket.verifiedAt
                ? ` · ${new Date(ticket.verifiedAt).toLocaleString("id-ID")}`
                : ""}
            </p>
          )}
        </div>
      )}

      {/* 2-Column Operational Workspace */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (7 Cols — Ringkasan, Deskripsi & Remote/CCTV jika ada) */}
        <div className="space-y-5 lg:col-span-7">
          {/* 1. Ringkasan Tiket & Akses Remote */}
          <div className={`${cardClass} space-y-4`}>
            <div className="grid gap-3 rounded-xl bg-[#f8f9ff] p-3.5 sm:grid-cols-3">
              <div>
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  TIPE TIKET
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-[#141c27]">
                  {ticket.type === "NOC_INTERNAL" ? "NOC Internal" : "Servis Klien"}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  PIC TEKNISI
                </p>
                <p className="mt-0.5 text-xs font-bold text-[#141c27]">
                  {ticket.pic?.name ?? "Belum ditugaskan"}
                </p>
              </div>
              <div>
                <p className="font-mono text-[10px] font-bold text-[#555d68]">
                  DIBUAT PADA
                </p>
                <p className="mt-0.5 font-mono text-xs font-bold text-[#141c27]">
                  {new Date(ticket.createdAt).toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </p>
              </div>
            </div>

            {siteDetail && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e4e7ec] bg-[#fafbfd] p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f25f22] text-white shadow-sm">
                    <Monitor className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-mono text-[10px] font-bold text-[#555d68]">
                      REMOTE ACCESS (RUSTDESK)
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-base font-extrabold tracking-tight text-[#141c27]">
                        {rustdeskId ?? "Belum diatur"}
                      </span>
                      {rustdeskId && (
                        <button
                          type="button"
                          onClick={() => handleCopyRustdesk(rustdeskId)}
                          title="Salin ID RustDesk"
                          className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-200/60 hover:text-[#141c27]"
                        >
                          {copiedId ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                    {rustdeskPassword && (
                      <div className="mt-1">
                        <RustdeskPasswordCopyButton password={rustdeskPassword} />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {rustdeskId && (
                    <VisitigaButton asChild size="sm">
                      <a href={`rustdesk://${rustdeskId}`}>
                        <Monitor className="h-3.5 w-3.5" />
                        <span>Buka Console</span>
                      </a>
                    </VisitigaButton>
                  )}
                  <Link
                    href={`/portal/noc/${siteDetail.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#e4e7ec] bg-white px-3 py-1.5 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
                  >
                    <span>Detail Site →</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* 2. Deskripsi Kendala */}
          <div className={`${cardClass} space-y-3`}>
            <div className="flex items-center gap-2">
              <FileWarning className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Deskripsi Kendala
              </h2>
            </div>
            <p className="rounded-xl bg-[#f8f9ff] p-3.5 text-xs leading-relaxed text-[#141c27]">
              {ticket.description}
            </p>
          </div>

          {/* 3. Live CCTV Stream (hanya tampil jika CCTV site sudah dikonfigurasi) */}
          {siteDetail && (siteDetail.hlsUrl || siteDetail.webrtcUrl) && (
            <div className={`${cardClass} space-y-3`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Video className="h-4 w-4 text-[#f25f22]" />
                  <h2 className="text-sm font-bold text-[#141c27]">
                    Live CCTV & Verifikasi Layar LED
                  </h2>
                </div>
                <span className="rounded-lg bg-[#fff4ef] px-2.5 py-1 font-mono text-[10.5px] font-bold text-[#f25f22]">
                  {siteDetail.name}
                </span>
              </div>
              <CctvHlsPlayer
                hlsUrl={siteDetail.hlsUrl}
                webrtcUrl={siteDetail.webrtcUrl}
                siteName={siteDetail.name}
              />
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (5 Cols — Dokumentasi Bukti, Pemakaian Suku Cadang & Verifikasi SLA) */}
        <div className="space-y-5 lg:col-span-5">
          {isAdminReviewer && ticket.status !== "RESOLVED" && (
            <div className={`${cardClass} space-y-3`}>
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#f25f22]" />
                <h2 className="text-sm font-bold text-[#141c27]">
                  Tugaskan PIC Teknisi
                </h2>
              </div>
              <div className="flex gap-2">
                <select
                  value={assignPicId}
                  onChange={(e) => setAssignPicId(e.target.value)}
                  className="h-9 flex-1 rounded-lg bg-[#eff4ff] px-3 text-xs"
                >
                  <option value="">-- Pilih PIC --</option>
                  {pics.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (@{p.username}) —{" "}
                      {BRANCH_LABELS[p.branch ?? "BANDUNG"]}
                    </option>
                  ))}
                </select>
                <VisitigaButton
                  type="button"
                  size="sm"
                  disabled={submitting || !assignPicId}
                  onClick={() => void handleAssign()}
                >
                  Simpan
                </VisitigaButton>
              </div>
            </div>
          )}

          {/* Panel Verifikasi Kegiatan PIC untuk Admin & Super Admin */}
          {isAdminReviewer && (
            <div className={`${cardClass} space-y-3.5 border border-slate-200`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#f25f22]" />
                  <h2 className="text-sm font-bold text-[#141c27]">
                    Verifikasi Kegiatan PIC
                  </h2>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${ticket.verificationStatus === "VERIFIED"
                    ? "bg-emerald-100 text-emerald-800"
                    : ticket.verificationStatus === "NEEDS_REVISION"
                      ? "bg-red-100 text-red-700"
                      : "bg-amber-100 text-amber-800"
                    }`}
                >
                  {ticket.verificationStatus === "VERIFIED"
                    ? "SESUAI"
                    : ticket.verificationStatus === "NEEDS_REVISION"
                      ? "BELUM SESUAI"
                      : "MENUNGGU VERIFIKASI"}
                </span>
              </div>

              {ticket.verifiedBy && (
                <div className="rounded-xl bg-[#f8f9ff] px-3 py-2 text-[11px] text-[#555d68]">
                  <p>
                    Terakhir diverifikasi oleh{" "}
                    <strong className="text-[#141c27]">
                      {ticket.verifiedBy.name}
                    </strong>{" "}
                    {ticket.verifiedAt
                      ? `(${new Date(ticket.verifiedAt).toLocaleString("id-ID")})`
                      : ""}
                  </p>
                  {ticket.verificationNotes && (
                    <p className="mt-0.5 text-[#141c27]">
                      Catatan: {ticket.verificationNotes}
                    </p>
                  )}
                </div>
              )}

              {ticket.status === "OPEN" && !hasProblemPhoto ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-[#fafbfd] p-3 text-center text-[11px] text-[#555d68]">
                  Belum ada aktivitas PIC untuk diverifikasi. Menunggu PIC
                  mengunggah foto bukti awal dan memulai pengerjaan.
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#141c27]">
                      Catatan Verifikasi (wajib diisi jika Belum Sesuai)
                    </label>
                    <textarea
                      rows={2}
                      value={verificationNotesInput}
                      onChange={(e) => setVerificationNotesInput(e.target.value)}
                      placeholder="Tuliskan hasil verifikasi atau poin yang perlu diperbaiki PIC..."
                      className="w-full rounded-xl bg-[#eff4ff] p-2.5 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleVerifyActivity("VERIFIED")}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Sudah Sesuai</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleVerifyActivity("NEEDS_REVISION")}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Belum Sesuai</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 1. Dokumentasi Bukti Lapangan */}
          <div className={`${cardClass} space-y-4`}>
            <div className="flex items-center gap-2">
              <Camera className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Dokumentasi Bukti Lapangan
              </h2>
            </div>

            {/* Problem Photo */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="font-mono font-bold text-[#555d68]">
                  1. FOTO KONDISI RUSAK / AWAL
                </span>
                <span
                  className={`font-semibold ${hasProblemPhoto ? "text-emerald-700" : "text-amber-700"
                    }`}
                >
                  {hasProblemPhoto ? "● Tersimpan" : "Belum Diunggah"}
                </span>
              </div>
              {problemPhotoUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewPhoto({
                      url:
                        resolveBackendMediaUrl(problemPhotoUrl) ??
                        problemPhotoUrl,
                      title: "Foto Kondisi Rusak / Awal",
                    })
                  }
                  className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl"
                >
                  <img
                    src={
                      resolveBackendMediaUrl(problemPhotoUrl) ?? problemPhotoUrl
                    }
                    alt="Foto Kondisi Awal"
                    className="h-36 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                  <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[10.5px] font-semibold text-white backdrop-blur-xs">
                    <Maximize2 className="h-3 w-3" />
                    <span>Lihat Full</span>
                  </span>
                </button>
              ) : (
                <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#fafbfd] text-xs text-slate-400">
                  Belum ada foto kondisi awal
                </div>
              )}
              {isPic && ticket.status === "OPEN" && (
                <div className="space-y-3">
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) =>
                      handleSelectPhotoFile(
                        e.target.files?.[0],
                        setProblemPhotoUrl,
                        setProblemPhotoFile,
                      )
                    }
                    className="block w-full text-xs text-[#555d68] file:mr-2 file:rounded-lg file:border-0 file:bg-[#fff4ef] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#f25f22]"
                  />
                  <div className="space-y-2 pt-1">
                    <VisitigaButton
                      type="button"
                      size="lg"
                      disabled={submitting || uploading || !hasProblemPhoto}
                      onClick={() => void handleStart()}
                      className="w-full"
                    >
                      <Wrench className="h-4 w-4" />
                      <span>
                        {submitting
                          ? "Memulai Pengerjaan..."
                          : "Mulai Pengerjaan (Set In Progress)"}
                      </span>
                    </VisitigaButton>
                    <p className="text-center font-mono text-[10.5px] text-[#555d68]">
                      {hasProblemPhoto
                        ? "Tiket akan dialihkan ke status IN_PROGRESS untuk pemakaian suku cadang & pemulihan."
                        : "Unggah foto kondisi awal terlebih dahulu untuk memulai pengerjaan."}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Recovery Photo — hidden for PIC while ticket is still OPEN */}
            {!(isPic && ticket.status === "OPEN") && (
              <div className="space-y-2">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="font-mono font-bold text-[#555d68]">
                  2. FOTO BUKTI HASIL KALIBRASI / NORMAL
                </span>
                <span
                  className={`font-semibold ${hasResolvedPhoto ? "text-emerald-700" : "text-red-600"
                    }`}
                >
                  {hasResolvedPhoto ? "● Tersimpan" : "Belum Diunggah"}
                </span>
              </div>
              {resolvedPhotoUrl ? (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewPhoto({
                      url:
                        resolveBackendMediaUrl(resolvedPhotoUrl) ??
                        resolvedPhotoUrl,
                      title: "Foto Bukti Hasil Kalibrasi / Normal",
                    })
                  }
                  className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl"
                >
                  <img
                    src={
                      resolveBackendMediaUrl(resolvedPhotoUrl) ??
                      resolvedPhotoUrl
                    }
                    alt="Foto Bukti Pemulihan"
                    className="h-36 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                  <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[10.5px] font-semibold text-white backdrop-blur-xs">
                    <Maximize2 className="h-3 w-3" />
                    <span>Lihat Full</span>
                  </span>
                </button>
              ) : isPic ? (
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#d0d7e2] bg-[#fafbfd] p-4 text-center hover:border-[#f25f22]">
                  <span className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#fff4ef] text-[#f25f22]">
                    <Camera className="h-4 w-4" />
                  </span>
                  <span className="text-xs font-bold text-[#141c27]">
                    Ambil Foto / Unggah Bukti Kalibrasi
                  </span>
                  <span className="mt-0.5 text-[10.5px] text-[#555d68]">
                    Format JPG/PNG maks 5MB · Sertakan tampilan penuh layar
                  </span>
                  {ticket.status === "IN_PROGRESS" && (
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png"
                      onChange={(e) =>
                        handleSelectPhotoFile(
                          e.target.files?.[0],
                          setResolvedPhotoUrl,
                          setResolvedPhotoFile,
                        )
                      }
                      className="hidden"
                    />
                  )}
                </label>
              ) : (
                <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-[#fafbfd] text-xs text-slate-400">
                  Belum ada foto hasil pemulihan dari PIC
                </div>
              )}
              {isPic && ticket.status === "IN_PROGRESS" && resolvedPhotoUrl && (
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png"
                  onChange={(e) =>
                    handleSelectPhotoFile(
                      e.target.files?.[0],
                      setResolvedPhotoUrl,
                      setResolvedPhotoFile,
                    )
                  }
                  className="block w-full text-xs text-[#555d68] file:mr-2 file:rounded-lg file:border-0 file:bg-emerald-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-emerald-800"
                />
              )}
              {isPic && ticket.status === "IN_PROGRESS" && (
                <textarea
                  rows={2}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Catatan tindakan pemulihan..."
                  className="w-full rounded-lg bg-[#eff4ff] p-2.5 text-xs focus:border-[#f25f22] focus:bg-white focus:outline-none"
                />
              )}
              </div>
            )}
          </div>

          {/* 2. Pemakaian Suku Cadang */}
          {!(isPic && ticket.status === "OPEN") && (
          <div className={`${cardClass} space-y-3.5`}>
            <div className="flex items-center gap-2">
              <PackageMinus className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Pemakaian Suku Cadang
              </h2>
            </div>

            {isPic && ticket.status === "IN_PROGRESS" && (
              <form
                onSubmit={handleSparepart}
                className="space-y-2 rounded-xl bg-[#f8f9ff] p-3"
              >
                <div className="flex gap-2">
                  <select
                    value={sparepartItemId}
                    onChange={(e) => setSparepartItemId(e.target.value)}
                    className="h-9 min-w-0 flex-1 rounded-lg bg-white px-2.5 text-xs ring-1 ring-slate-900/[0.06]"
                  >
                    {inventoryItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.sku} — {it.name} ({it.availableStock})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={sparepartQty}
                    onChange={(e) => setSparepartQty(e.target.value)}
                    className="h-9 w-16 rounded-lg bg-white px-2 text-center text-xs font-bold ring-1 ring-slate-900/[0.06]"
                  />
                  <button
                    type="submit"
                    disabled={submitting || !sparepartItemId}
                    className="h-9 shrink-0 cursor-pointer rounded-lg bg-[#141c27] px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    + Tambah
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              {(() => {
                const rawMoves = ticket.stockMovements ?? ticket.movements ?? [];
                const groupedMap = new Map<
                  string,
                  {
                    itemId: string;
                    sku: string;
                    name: string;
                    quantity: number;
                  }
                >();
                for (const m of rawMoves) {
                  const key = m.item?.id ?? m.itemId ?? m.id;
                  const prev = groupedMap.get(key);
                  if (prev) {
                    prev.quantity += Math.abs(m.quantity);
                  } else {
                    groupedMap.set(key, {
                      itemId: key,
                      sku: m.item?.sku ?? "SKU",
                      name: m.item?.name ?? "Komponen",
                      quantity: Math.abs(m.quantity),
                    });
                  }
                }
                const grouped = Array.from(groupedMap.values());

                if (grouped.length === 0) {
                  return (
                    <p className="rounded-xl bg-[#fafbfd] py-4 text-center text-xs text-slate-400">
                      Belum ada komponen gudang yang tercatat.
                    </p>
                  );
                }

                return (
                  <div className="space-y-2">
                    {grouped.map((g) => (
                      <div
                        key={g.itemId}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[#f8f9ff] px-3 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fff4ef] text-[#f25f22]">
                            <Cpu className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#141c27]">
                              {g.quantity}x {g.name}
                            </p>
                            <p className="truncate font-mono text-[10.5px] text-[#555d68]">
                              SKU: {g.sku}
                            </p>
                          </div>
                        </div>

                        {isPic && ticket.status === "IN_PROGRESS" ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                void handleAdjustSparepart(
                                  g.itemId,
                                  g.quantity - 1,
                                )
                              }
                              title="Kurangi 1"
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#e4e7ec] bg-white text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:opacity-45"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-[24px] text-center font-mono text-xs font-bold text-[#141c27]">
                              {g.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                void handleAdjustSparepart(
                                  g.itemId,
                                  g.quantity + 1,
                                )
                              }
                              title="Tambah 1"
                              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#e4e7ec] bg-white text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22] disabled:opacity-45"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                void handleAdjustSparepart(g.itemId, 0)
                              }
                              title="Hapus komponen & kembalikan stok"
                              className="ml-0.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 disabled:opacity-45"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <span className="shrink-0 rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-800">
                            Auto-Deducted
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
          )}

          {/* 3. Verifikasi Standar SLA & Penutupan (khusus PIC) */}
          {isPic && ticket.status !== "OPEN" && (
          <div className={`${cardClass} space-y-4`}>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#f25f22]" />
              <h2 className="text-sm font-bold text-[#141c27]">
                Penyelesaian &amp; Standar SLA
              </h2>
            </div>

            <div className="space-y-2.5 rounded-xl bg-[#eff4ff]/80 p-3.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2.5 font-medium text-[#141c27]">
                <input
                  type="checkbox"
                  disabled={ticket.status === "RESOLVED"}
                  checked={slaRgbwPassed}
                  onChange={(e) => setSlaRgbwPassed(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#f25f22]"
                />
                <span className={!slaRgbwPassed ? "text-[#b45309]" : ""}>
                  Test pattern RGBW 100% lulus tanpa dead pixel
                </span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 font-medium text-[#141c27]">
                <input
                  type="checkbox"
                  disabled={ticket.status === "RESOLVED"}
                  checked={slaClientApproved}
                  onChange={(e) => setSlaClientApproved(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#f25f22]"
                />
                <span className={!slaClientApproved ? "text-[#b45309]" : ""}>
                  Klien / operator menyetujui pemulihan tampilan tayang
                </span>
              </label>
            </div>

            {ticket.status === "IN_PROGRESS" ? (
              <VisitigaButton
                type="button"
                size="lg"
                disabled={submitting || uploading || !canResolve}
                onClick={() => void handleResolve()}
                className="w-full"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {submitting
                    ? "Menutup Tiket..."
                    : "Tutup Tiket (Mark as Resolved)"}
                </span>
              </VisitigaButton>
            ) : (
              <div className="rounded-xl bg-emerald-50 py-2.5 text-center text-xs font-bold text-emerald-700">
                ✓ Tiket telah ditutup & terverifikasi SLA
              </div>
            )}
          </div>
          )}
        </div>
      </div>

      {/* Fullscreen Photo Preview Lightbox */}
      {previewPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewPhoto.title}
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-[#141c27] shadow-2xl ring-1 ring-white/10"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white">
              <span className="text-xs font-bold">{previewPhoto.title}</span>
              <div className="flex items-center gap-2">
                <a
                  href={previewPhoto.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>Buka Tab Baru</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPhoto(null)}
                  className="cursor-pointer rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                  aria-label="Tutup preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-black/60 p-3">
              <img
                src={previewPhoto.url}
                alt={previewPhoto.title}
                className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Dedicated Formal A4 Print Document (SPK & Berita Acara Servis) */}
      <div className="hidden print:block text-slate-900">
        <PrintDocumentHeader
          title="SURAT PERINTAH KERJA (SPK) & BERITA ACARA SERVIS"
          subtitle="Dokumentasi Penugasan Teknis, Pemakaian Suku Cadang & Verifikasi Lapangan"
          docNumber={`SPK-${ticketCode}`}
          branchLabel={
            ticket.branch
              ? BRANCH_LABELS[ticket.branch]
              : ticket.pic?.branch
                ? BRANCH_LABELS[ticket.pic.branch]
                : undefined
          }
          statusLabel={ticket.status}
        />

        <table className="w-full border-collapse border border-slate-400 text-[11px]">
          <tbody>
            <tr>
              <td className="w-36 border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Nomor Tiket
              </td>
              <td className="border border-slate-300 px-3 py-1.5 font-mono font-bold">
                #{ticketCode}
              </td>
              <td className="w-36 border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Jenis Pekerjaan
              </td>
              <td className="border border-slate-300 px-3 py-1.5">
                {ticket.type === "CLIENT_SERVICE"
                  ? "Servis Klien Eksternal"
                  : "Pemeliharaan NOC Internal"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Site / Klien
              </td>
              <td className="border border-slate-300 px-3 py-1.5 font-semibold">
                {ticket.serviceOrder?.companyName ??
                  ticket.serviceOrder?.clientName ??
                  ticket.site?.name ??
                  "Operasional Internal"}
              </td>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                PIC Teknisi
              </td>
              <td className="border border-slate-300 px-3 py-1.5 font-semibold">
                {ticket.pic?.name ?? "Belum ditugaskan"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Lokasi Pemasangan
              </td>
              <td className="border border-slate-300 px-3 py-1.5" colSpan={3}>
                {ticket.site?.location ??
                  ticket.serviceOrder?.location ??
                  "-"}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Tanggal Dibuat
              </td>
              <td className="border border-slate-300 px-3 py-1.5">
                {new Date(ticket.createdAt).toLocaleString("id-ID")}
              </td>
              <td className="border border-slate-300 bg-slate-100 px-3 py-1.5 font-bold">
                Pembaruan Terakhir
              </td>
              <td className="border border-slate-300 px-3 py-1.5">
                {new Date(ticket.updatedAt).toLocaleString("id-ID")}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="mt-4 border border-slate-400">
          <div className="border-b border-slate-300 bg-slate-100 px-3 py-1.5 text-[11px] font-bold uppercase">
            Uraian Gangguan &amp; Catatan Pekerjaan
          </div>
          <div className="space-y-1.5 px-3 py-2.5 text-[11px] leading-relaxed">
            <p className="font-bold text-slate-950">{ticket.title}</p>
            <p className="whitespace-pre-line text-slate-800">
              {ticket.description}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-[11px] font-bold tracking-wide uppercase">
            Pemakaian Suku Cadang Gudang
          </p>
          <table className="w-full border-collapse border border-slate-400 text-[11px]">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="w-10 border border-slate-300 px-2.5 py-1.5 text-center">
                  No
                </th>
                <th className="w-36 border border-slate-300 px-2.5 py-1.5">
                  Kode SKU
                </th>
                <th className="border border-slate-300 px-2.5 py-1.5">
                  Nama Komponen
                </th>
                <th className="w-24 border border-slate-300 px-2.5 py-1.5 text-center">
                  Jumlah
                </th>
                <th className="w-32 border border-slate-300 px-2.5 py-1.5 text-center">
                  Status Stok
                </th>
              </tr>
            </thead>
            <tbody>
              {groupedSpareparts.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="border border-slate-300 px-3 py-2.5 text-center text-slate-500"
                  >
                    Tidak ada penggantian / pengambilan suku cadang gudang.
                  </td>
                </tr>
              ) : (
                groupedSpareparts.map((part, idx) => (
                  <tr key={part.itemId}>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-center">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-mono">
                      {part.sku}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                      {part.name}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono font-bold">
                      {part.quantity} unit
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 text-center font-mono text-[10px]">
                      SERVICE_PART_OUT
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {(problemPhotoAbs || resolvedPhotoAbs) && (
          <div className="mt-4 break-inside-avoid">
            <p className="mb-1.5 text-[11px] font-bold tracking-wide uppercase">
              Dokumentasi Foto Bukti Lapangan
            </p>
            <div className="grid grid-cols-2 gap-4">
              <div className="border border-slate-300 p-2">
                <p className="mb-1.5 text-center text-[10px] font-bold uppercase">
                  1. Kondisi Awal / Masalah
                </p>
                {problemPhotoAbs ? (
                  <img
                    src={problemPhotoAbs}
                    alt="Foto kondisi awal"
                    className="h-44 w-full bg-slate-50 object-contain"
                  />
                ) : (
                  <div className="flex h-44 items-center justify-center bg-slate-50 text-[10px] text-slate-400">
                    Belum ada foto
                  </div>
                )}
              </div>
              <div className="border border-slate-300 p-2">
                <p className="mb-1.5 text-center text-[10px] font-bold uppercase">
                  2. Kondisi Sesudah / Pemulihan
                </p>
                {resolvedPhotoAbs ? (
                  <img
                    src={resolvedPhotoAbs}
                    alt="Foto bukti pemulihan"
                    className="h-44 w-full bg-slate-50 object-contain"
                  />
                ) : (
                  <div className="flex h-44 items-center justify-center bg-slate-50 text-[10px] text-slate-400">
                    Belum ada foto
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <PrintSignatureGrid
          locationDateText={`Dicetak pada ${new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}`}
          signers={[
            {
              roleLabel: "Admin / Pemberi Tugas",
              titleLabel: "PT Visi Tiga Media",
            },
            {
              roleLabel: "PIC / Teknisi Pelaksana",
              nameLabel: ticket.pic?.name,
              titleLabel: "Teknisi Lapangan",
            },
            {
              roleLabel: "Mengetahui Klien / Operasional",
              nameLabel: ticket.serviceOrder?.clientName,
              titleLabel: ticket.serviceOrder?.companyName ?? "Site Operator",
            },
          ]}
        />
      </div>
    </>
  );
}

export default function TicketDetailPage() {
  return (
    <PortalShell title="Detail Tiket & Controller" allowedRoles={["SUPER_ADMIN", "ADMIN", "PIC"]}>
      <TicketDetailBentoContent />
    </PortalShell>
  );
}
