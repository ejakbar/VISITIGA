"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Camera, CameraOff, AlertTriangle } from "lucide-react";

export function CameraBarcodeScanner({
  onScan,
  activeLabel,
}: {
  onScan: (decodedText: string) => void;
  activeLabel?: string;
}) {
  const rawId = useId();
  const containerId = `qr-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const onScanRef = useRef(onScan);
  const lastScannedRef = useRef<{ code: string; at: number } | null>(null);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!cameraActive) return;

    let cancelled = false;
    let scannerInstance: {
      stop: () => Promise<void>;
      clear: () => void;
    } | null = null;

    async function startScanner() {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
          "html5-qrcode"
        );
        if (cancelled) return;

        const scanner = new Html5Qrcode(containerId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
          useBarCodeDetectorIfSupported: true,
          verbose: false,
        });
        scannerInstance = scanner;

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 15,
            qrbox: (viewfinderWidth, viewfinderHeight) => ({
              width: Math.min(
                Math.max(120, viewfinderWidth - 16),
                Math.max(200, Math.floor(viewfinderWidth * 0.88)),
              ),
              height: Math.min(
                Math.max(80, viewfinderHeight - 16),
                Math.max(96, Math.floor(viewfinderHeight * 0.45)),
              ),
            }),
          },
          (decodedText) => {
            const clean = decodedText.trim().toUpperCase();
            if (!clean) return;
            const now = Date.now();
            if (
              lastScannedRef.current &&
              lastScannedRef.current.code === clean &&
              now - lastScannedRef.current.at < 1800
            ) {
              return;
            }
            lastScannedRef.current = { code: clean, at: now };
            onScanRef.current(clean);
          },
          () => {
            // Ignore frame-level miss noise
          },
        );
      } catch (err) {
        if (!cancelled) {
          setCameraActive(false);
          setCameraError(
            err instanceof Error
              ? `Kamera tidak dapat diakses (${err.message}). Pastikan browser mengizinkan akses kamera & menggunakan HTTPS.`
              : "Kamera tidak dapat diakses pada perangkat ini.",
          );
        }
      }
    }

    void startScanner();

    return () => {
      cancelled = true;
      const instance = scannerInstance;
      if (instance) {
        void instance
          .stop()
          .then(() => instance.clear())
          .catch(() => undefined);
      }
    };
  }, [cameraActive, containerId]);

  return (
    <div className="space-y-3 rounded-2xl border border-[#e4e7ec] bg-[#fafbfd] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#141c27]">
            Pemindai Kamera Barcode Garis
          </p>
          <p className="text-[11px] text-[#555d68]">
            {activeLabel ??
              "Arahkan kamera belakang smartphone ke stiker barcode garis (Code 128) unit gudang."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCameraError(null);
            setCameraActive((prev) => !prev);
          }}
          className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
            cameraActive
              ? "bg-red-600 text-white hover:bg-red-700"
              : "bg-[#f25f22] text-white hover:bg-[#dc4f14]"
          }`}
        >
          {cameraActive ? (
            <>
              <CameraOff className="h-3.5 w-3.5" />
              <span>Matikan Kamera</span>
            </>
          ) : (
            <>
              <Camera className="h-3.5 w-3.5" />
              <span>Aktifkan Kamera Scanner</span>
            </>
          )}
        </button>
      </div>

      {cameraError && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{cameraError}</span>
        </div>
      )}

      {cameraActive ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-black">
          <div id={containerId} className="mx-auto w-full max-w-sm" />
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white py-6 text-center text-[11px] text-slate-500">
          <Camera className="mb-1.5 h-6 w-6 text-slate-400" />
          <p>Kamera sedang nonaktif.</p>
          <p>Anda juga dapat mengetik atau memindai kode dengan input manual di bawah.</p>
        </div>
      )}
    </div>
  );
}
