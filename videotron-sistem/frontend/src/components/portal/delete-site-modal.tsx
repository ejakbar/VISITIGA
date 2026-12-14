"use client";

import { useState } from "react";
import { AlertTriangle, Trash2, X } from "lucide-react";
import { deleteNocSite, type VideotronSiteDto } from "@/lib/portal-api";

export function DeleteSiteModal({
  site,
  onClose,
  onDeleted,
}: {
  site: VideotronSiteDto;
  onClose: () => void;
  onDeleted: (deletedSite: VideotronSiteDto) => Promise<void> | void;
}) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirmDelete = async () => {
    setDeleting(true);
    setError(null);
    try {
      await deleteNocSite(site.id);
      await onDeleted(site);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menghapus titik videotron NOC.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <Trash2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#141c27]">
                Hapus Titik Videotron NOC
              </h2>
              <p className="text-[11px] text-[#555d68]">{site.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-50"
            aria-label="Tutup konfirmasi hapus titik"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">
              Anda yakin ingin menghapus titik{" "}
              <span className="font-bold">&quot;{site.name}&quot;</span> (
              {site.location})?
            </p>
            <p className="text-[11px] text-amber-900">
              Titik dan konfigurasi CCTV-nya akan dihapus dari peta NOC. Titik
              yang masih memiliki perangkat aktif terpasang (DEPLOYED) tidak
              dapat dihapus sebelum perangkat di-Scan Kembali ke gudang.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmDelete()}
            disabled={deleting}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{deleting ? "Menghapus..." : "Hapus Titik"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
