"use client";

export function PrintDocumentHeader({
  title,
  subtitle,
  docNumber,
  printedAt,
  branchLabel,
  statusLabel,
}: {
  title: string;
  subtitle?: string;
  docNumber: string;
  printedAt?: string;
  branchLabel?: string;
  statusLabel?: string;
}) {
  const timestamp =
    printedAt ??
    new Date().toLocaleString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="mb-5 text-slate-900">
      {/* Official Company Letterhead (Kop Surat) */}
      <div className="flex items-start justify-between gap-4 border-b-[3px] border-double border-slate-900 pb-3.5">
        <div className="flex items-center gap-3.5">
          <img
            src="/figma/visitiga-logo.png"
            alt="PT Visi Tiga Media"
            className="h-12 w-auto object-contain"
          />
          <div>
            <p className="text-base font-extrabold tracking-tight text-slate-950 uppercase">
              PT VISI TIGA MEDIA
            </p>
            <p className="text-[10.5px] font-semibold text-slate-700">
              LED Videotron, Digital Out-of-Home &amp; Control Room Engineering
            </p>
            <p className="mt-0.5 text-[9.5px] text-slate-600">
              Pusat: Bandung · Cabang: Jakarta, Yogyakarta, Surabaya · Web:
              www.visitigamedia.com
            </p>
          </div>
        </div>

        <div className="text-right text-[10px]">
          <p className="font-mono font-bold text-slate-900">{docNumber}</p>
          {branchLabel && (
            <p className="mt-0.5 text-slate-700">Cabang: {branchLabel}</p>
          )}
          <p className="mt-0.5 text-slate-500">Dicetak: {timestamp}</p>
        </div>
      </div>

      {/* Document Title Banner */}
      <div className="mt-4 flex items-center justify-between gap-3 border-b border-slate-300 pb-2.5">
        <div>
          <h1 className="text-sm font-extrabold tracking-wide text-slate-950 uppercase">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-[10.5px] text-slate-600">{subtitle}</p>
          )}
        </div>
        {statusLabel && (
          <span className="border border-slate-900 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-slate-950 uppercase">
            STATUS: {statusLabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function PrintSignatureGrid({
  signers,
  locationDateText,
}: {
  signers: Array<{
    roleLabel: string;
    nameLabel?: string | null;
    titleLabel?: string;
  }>;
  locationDateText?: string;
}) {
  return (
    <div className="mt-7 break-inside-avoid">
      {locationDateText && (
        <p className="mb-3 text-right text-[10.5px] text-slate-700">
          {locationDateText}
        </p>
      )}
      <div
        className={`grid gap-6 text-center text-[10.5px] text-slate-900 ${
          signers.length === 2 ? "grid-cols-2" : "grid-cols-3"
        }`}
      >
        {signers.map((signer, idx) => (
          <div key={`${signer.roleLabel}-${idx}`} className="flex flex-col">
            <p className="font-semibold text-slate-800">{signer.roleLabel}</p>
            <div className="h-16" />
            <div className="mx-auto w-4/5 border-t border-slate-800 pt-1">
              <p className="font-bold text-slate-950">
                {signer.nameLabel?.trim() || "( ................................ )"}
              </p>
              {signer.titleLabel && (
                <p className="text-[9.5px] text-slate-600">
                  {signer.titleLabel}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
