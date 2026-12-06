import Image from "next/image";

/**
 * Menentukan apakah URL gambar aman dioptimasi via Next.js Image Optimizer (AVIF/WebP).
 * Aset lokal `/...` dan upload dari backend Railway (`*.up.railway.app`) dioptimasi penuh;
 * URL eksternal sembarang fallback ke `<img>` agar tidak gagal domain whitelist.
 */
export function isNextOptimizableImage(src: string): boolean {
  if (!src) return false;
  if (src.startsWith("/")) return !src.toLowerCase().endsWith(".svg");
  try {
    const parsed = new URL(src);
    return (
      parsed.hostname.endsWith(".up.railway.app") ||
      parsed.hostname === "localhost"
    );
  } catch {
    return false;
  }
}

export function SmartFillImage({
  src,
  alt,
  className,
  sizes = "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw",
  priority = false,
  quality = 80,
}: {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
  quality?: number;
}) {
  if (isNextOptimizableImage(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        quality={quality}
        className={className}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={`h-full w-full ${className ?? ""}`}
    />
  );
}
