import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const visitigaButtonStyles = cva(
  "inline-flex items-center justify-center gap-2 font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f25f22]/40 disabled:pointer-events-none disabled:opacity-55 cursor-pointer",
  {
    variants: {
      tone: {
        brand:
          "bg-[#f25f22] text-white hover:bg-[#dc4f14] shadow-[0_6px_14px_-4px_rgba(242,95,34,0.35)]",
        glass:
          "backdrop-blur-md bg-white/10 border border-white/20 text-white hover:bg-white/20",
        surface:
          "bg-white text-[#141c27] border border-[#e4e7ec] hover:border-[#f25f22] hover:text-[#f25f22]",
        ghost: "bg-transparent text-[#404040] hover:text-[#f25f22]",
      },
      size: {
        sm: "px-3.5 py-1.5 text-xs rounded-lg",
        md: "px-5 py-2.5 text-xs sm:text-[13px] rounded-lg",
        lg: "px-6 py-2.5 text-[13px] rounded-lg",
      },
    },
    defaultVariants: {
      tone: "brand",
      size: "md",
    },
  },
);

export interface VisitigaButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof visitigaButtonStyles> {
  asChild?: boolean;
}

export function VisitigaButton({
  className,
  tone,
  size,
  asChild = false,
  ...props
}: VisitigaButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={cn(visitigaButtonStyles({ tone, size }), className)}
      {...props}
    />
  );
}

export function SoftFieldInput({
  className,
  iconSrc,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { iconSrc?: string }) {
  return (
    <div className="relative flex w-full items-center">
      {iconSrc && (
        <img
          src={iconSrc}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 h-3.5 w-3.5 object-contain opacity-80"
        />
      )}
      <input
        className={cn(
          "h-9 w-full rounded-md bg-[#eff4ff] py-2 pr-3.5 text-[13.5px] text-[#141c27] placeholder:text-[#555d68]/70 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors",
          iconSrc ? "pl-9" : "pl-3.5",
          className,
        )}
        {...props}
      />
    </div>
  );
}

export function SoftFieldTextarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-md bg-[#eff4ff] px-3.5 py-2 text-[13.5px] leading-relaxed text-[#141c27] placeholder:text-[#555d68]/70 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors",
        className,
      )}
      {...props}
    />
  );
}
