"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import {
  ALL_COUNTRIES,
  type CountryDialOption,
} from "@/lib/country-codes";

function CountryFlag({
  country,
}: {
  country: Pick<CountryDialOption, "iso" | "name" | "flag">;
}) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <span className="inline-flex w-5 shrink-0 justify-center text-sm leading-none">
        {country.flag}
      </span>
    );
  }

  return (
    <img
      src={`https://flagcdn.com/w20/${country.iso.toLowerCase()}.png`}
      srcSet={`https://flagcdn.com/w40/${country.iso.toLowerCase()}.png 2x`}
      alt={country.name}
      width={20}
      height={15}
      onError={() => setImgError(true)}
      className="h-3.5 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-slate-900/10"
    />
  );
}

export function CountryCodeSelector({
  valueIso,
  onChange,
}: {
  valueIso: string;
  onChange: (country: CountryDialOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selected = useMemo(
    () =>
      ALL_COUNTRIES.find((c) => c.iso === valueIso) ?? ALL_COUNTRIES[0],
    [valueIso],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ALL_COUNTRIES;
    return ALL_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.iso.toLowerCase().includes(q),
    );
  }, [search]);

  useEffect(() => {
    if (!open) return;
    setTimeout(() => searchInputRef.current?.focus(), 40);

    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        aria-label="Pilih kode negara"
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => !prev);
          setSearch("");
        }}
        className="flex cursor-pointer items-center gap-1.5 rounded-lg py-1 pr-1 font-mono text-xs font-bold text-[#141c27] hover:text-[#f25f22] focus:outline-none"
      >
        <CountryFlag country={selected} />
        <span>{selected.dialCode}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
            open ? "rotate-180 text-[#f25f22]" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute top-full left-0 z-50 mt-2 w-72 overflow-hidden rounded-xl border border-[#e4e7ec] bg-white shadow-xl">
          <div className="border-b border-slate-100 p-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari negara atau +kode..."
                className="h-8 w-full rounded-lg bg-[#eff4ff] pr-2.5 pl-8 text-xs text-[#141c27] placeholder:text-slate-400 focus:border-[#f25f22] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-400">
                Negara tidak ditemukan.
              </p>
            ) : (
              filtered.map((country) => {
                const isSelected = country.iso === selected.iso;
                return (
                  <button
                    key={country.iso}
                    type="button"
                    onClick={() => {
                      onChange(country);
                      setOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? "bg-[#fff4ef] font-semibold text-[#f25f22]"
                        : "text-[#141c27] hover:bg-[#f8f9ff]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <CountryFlag country={country} />
                      <span className="truncate">{country.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-bold">
                      <span>{country.dialCode}</span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-[#f25f22]" />
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
