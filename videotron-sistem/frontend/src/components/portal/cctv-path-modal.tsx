"use client";

import { useState } from "react";
import { Save, Video, X } from "lucide-react";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import { updateNocSiteCctv, type VideotronSiteDto } from "@/lib/portal-api";

export function CctvPathModal({
  site,
  onClose,
  onSaved,
}: {
  site: VideotronSiteDto;
  onClose: () => void;
  onSaved: (updated: VideotronSiteDto) => Promise<void> | void;
}) {
  const [cctvPath, setCctvPath] = useState(site.cctvUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updated = await updateNocSiteCctv(
        site.id,
        cctvPath.trim() || null,
      );
      await onSaved(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menyimpan path CCTV site.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#fff4ef] text-[#f25f22]">
              <Video className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-[#141c27]">
                Atur Path CCTV Lapangan
              </h2>
              <p className="text-[11px] text-[#555d68]">{site.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100"
            aria-label="Tutup modal path CCTV"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-[#141c27]">
            Path MediaMTX / URL Stream HTTPS HLS
          </label>
          <input
            type="text"
            autoFocus
            value={cctvPath}
            onChange={(e) => setCctvPath(e.target.value)}
            placeholder="Contoh: nvr-01 atau https://xxxx.trycloudflare.com/nvr-01/index.m3u8"
            className="h-10 w-full rounded-xl bg-[#eff4ff] px-3 font-mono text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
          />
          <p className="text-[11px] leading-relaxed text-[#555d68]">
            Masukkan URL tunnel HTTPS MediaMTX (mis.{" "}
            <span className="font-mono text-[#141c27]">
              https://xxxx.trycloudflare.com/nvr-01/index.m3u8
            </span>
            ) atau slug path MediaMTX (mis.{" "}
            <span className="font-mono text-[#141c27]">nvr-01</span>) jika{" "}
            <span className="font-mono text-[#141c27]">MEDIAMTX_HLS_BASE_URL</span>{" "}
            sudah diset. Kosongkan untuk menonaktifkan stream.
          </p>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Batal
          </button>
          <VisitigaButton type="submit" size="sm" disabled={saving}>
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? "Menyimpan..." : "Simpan Path CCTV"}</span>
          </VisitigaButton>
        </div>
      </form>
    </div>
  );
}
