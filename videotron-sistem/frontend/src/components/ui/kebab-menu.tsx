"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";

export interface KebabMenuItem {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
  href?: string;
  externalHref?: string;
  danger?: boolean;
}

export function KebabMenu({
  items,
  ariaLabel = "Menu aksi",
}: {
  items: KebabMenuItem[];
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = () => {
    const btn = btnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 196;
    const estimatedHeight = items.length * 36 + 12;
    const openUpward =
      window.innerHeight - rect.bottom < estimatedHeight + 12 &&
      rect.top > estimatedHeight + 12;

    const top = openUpward
      ? rect.top - estimatedHeight - 4
      : rect.bottom + 4;
    const left = Math.max(8, rect.right - menuWidth);
    setCoords({ top, left });
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        btnRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onScrollOrResize = () => setOpen(false);

    document.addEventListener("mousedown", onOutside);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, items.length]);

  return (
    <div className="inline-block text-left">
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label={ariaLabel}
        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#555d68] transition-colors hover:bg-[#f8f9ff] hover:text-[#141c27]"
      >
        <MoreVertical className="h-4 w-4" />
      </button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-50 w-[196px] rounded-xl border border-[#e4e7ec] bg-white p-1 shadow-xl"
          >
            {items.map((item) => {
              const Icon = item.icon;
              const cls = `flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                item.danger
                  ? "text-red-600 hover:bg-red-50"
                  : "text-[#141c27] hover:bg-[#fff4ef] hover:text-[#f25f22]"
              }`;

              if (item.href) {
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cls}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              }

              if (item.externalHref) {
                return (
                  <a
                    key={item.label}
                    href={item.externalHref}
                    onClick={() => setOpen(false)}
                    className={cls}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </a>
                );
              }

              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    item.onClick?.();
                  }}
                  className={cls}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
