export const BACKEND_PUBLIC_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"
).replace(/\/+$/, "");

export const API_BASE_URL =
  typeof window !== "undefined" ? "/api/backend" : BACKEND_PUBLIC_URL;

export interface LandingSectionDto {
  id: string;
  sectionKey: string;
  title: string;
  subtitle: string | null;
  body: string | null;
  mediaUrl: string | null;
  updatedAt: string;
}

export const PORTFOLIO_CATEGORIES = [
  "Outdoor Media",
  "Indoor Media",
  "Conventional Media",
  "LED Rental",
] as const;

export type PortfolioCategory = (typeof PORTFOLIO_CATEGORIES)[number];

export interface PortfolioProjectDto {
  id: string;
  title: string;
  category?: string | null;
  sectorLabel?: string | null;
  specBadge?: string | null;
  clientName: string | null;
  location: string | null;
  description: string;
  imageUrl: string;
  isFeatured?: boolean;
  displayOrder?: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LandingBundleDto {
  sections: LandingSectionDto[];
  portfolios: PortfolioProjectDto[];
}

export type ServiceOrderStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "COMPLETED";

export interface CreateServiceOrderPayload {
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  companyName?: string;
  location: string;
  issueDescription: string;
}

export interface TrackedServiceOrderDto {
  id: string;
  clientName: string;
  companyName: string | null;
  location: string;
  issueDescription: string;
  estimatedPrice: number | null;
  status: ServiceOrderStatus;
  createdAt: string;
  updatedAt: string;
  ticket: {
    id: string;
    title: string;
    status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
    updatedAt: string;
    pic: { id: string; name: string } | null;
  } | null;
}

export function resolveBackendMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/figma/")) return url;
  return `${BACKEND_PUBLIC_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function fetchPublicLandingBundle(): Promise<LandingBundleDto | null> {
  try {
    const res = await fetch(`${BACKEND_PUBLIC_URL}/cms/landing`, {
      next: { revalidate: 20, tags: ["cms-landing"] },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as LandingBundleDto;
  } catch {
    return null;
  }
}

export async function submitPublicServiceOrder(
  payload: CreateServiceOrderPayload,
): Promise<{ id: string; status: ServiceOrderStatus; createdAt: string }> {
  const res = await fetch(`${API_BASE_URL}/service-orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data?.message)
      ? data.message.join(", ")
      : (data?.message ?? "Gagal mengirim permohonan servis.");
    throw new Error(msg);
  }

  return data;
}

export async function trackPublicServiceOrder(
  orderId: string,
): Promise<TrackedServiceOrderDto> {
  const cleanId = orderId.trim();
  const res = await fetch(
    `${API_BASE_URL}/service-orders/track/${encodeURIComponent(cleanId)}`,
    { cache: "no-store" },
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof data?.message === "string"
        ? data.message
        : "Nomor ID pengajuan servis tidak ditemukan.";
    throw new Error(msg);
  }

  return data as TrackedServiceOrderDto;
}
