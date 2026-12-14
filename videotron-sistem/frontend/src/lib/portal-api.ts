import { type LandingSectionDto, type PortfolioProjectDto, type ServiceOrderStatus } from "@/lib/api";
import { authenticatedFetch, type AuthUser, type Branch, type UserRole } from "@/lib/auth";

export class PortalApiError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "PortalApiError";
    this.statusCode = statusCode;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMsg = Array.isArray(body?.message)
      ? body.message.join(", ")
      : typeof body?.message === "string"
        ? body.message
        : `Permintaan gagal (${res.status}).`;
    throw new PortalApiError(rawMsg, res.status);
  }
  return body as T;
}

async function portalJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await authenticatedFetch(path, { cache: "no-store", ...init, headers });
  return parseJson<T>(res);
}

// ==========================================
// UPLOADS
// ==========================================
export async function uploadTicketPhoto(file: File): Promise<{ url: string }> {
  const form = new FormData();
  form.append("file", file);
  const res = await authenticatedFetch("/uploads/photo", {
    method: "POST",
    body: form,
  });
  return parseJson<{ url: string }>(res);
}

export async function uploadCmsMedia(file: File): Promise<{ url: string }> {
  const form = new FormData();
  form.append("file", file);
  const res = await authenticatedFetch("/uploads/cms", {
    method: "POST",
    body: form,
  });
  return parseJson<{ url: string }>(res);
}

// ==========================================
// USERS & RBAC
// ==========================================
export interface PortalUserDto {
  id: string;
  name: string;
  username: string;
  email: string | null;
  role: UserRole;
  branch?: Branch;
  twoFactorEnabled?: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PicOptionDto {
  id: string;
  name: string;
  username: string;
  email: string | null;
  branch?: Branch;
}

export function fetchPortalUsers() {
  return portalJson<PortalUserDto[]>("/users");
}

export function fetchPortalUserById(id: string) {
  return portalJson<PortalUserDto>(`/users/${id}`);
}

export function fetchPicOptions() {
  return portalJson<PicOptionDto[]>("/users/pics");
}

export function createPortalUser(payload: {
  name: string;
  username: string;
  email?: string;
  password: string;
  role: UserRole;
  branch?: Branch;
}) {
  return portalJson<PortalUserDto>("/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePortalUser(
  id: string,
  payload: Partial<{
    name: string;
    email: string;
    password: string;
    role: UserRole;
    branch: Branch;
    isActive: boolean;
  }>,
) {
  return portalJson<PortalUserDto>(`/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function unlockPortalUser(id: string) {
  return portalJson<PortalUserDto>(`/users/${id}/unlock`, {
    method: "PATCH",
  });
}

export function changePortalUserPassword(id: string, newPassword: string) {
  return portalJson<{ message: string; user: PortalUserDto }>(
    `/users/${id}/password`,
    {
      method: "PATCH",
      body: JSON.stringify({ newPassword }),
    },
  );
}

export function changeOwnPassword(payload: {
  currentPassword: string;
  newPassword: string;
}) {
  return portalJson<{ message: string }>("/auth/change-password", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function uploadOwnProfileAvatar(photo: File) {
  const fd = new FormData();
  fd.append("photo", photo);
  return portalFormData<{ message: string; user: AuthUser }>(
    "/auth/profile/avatar",
    "PATCH",
    fd,
  );
}

export function deletePortalUser(id: string) {
  return portalJson<{ deleted?: boolean; message?: string }>(`/users/${id}`, {
    method: "DELETE",
  });
}

// ==========================================
// SERVICE ORDERS
// ==========================================
export type TicketType = "NOC_INTERNAL" | "CLIENT_SERVICE";
export type TicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export interface ServiceOrderDto {
  id: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string | null;
  companyName: string | null;
  location: string;
  issueDescription: string;
  estimatedPrice: number | null;
  status: ServiceOrderStatus;
  createdAt: string;
  updatedAt: string;
  ticket?: {
    id: string;
    title: string;
    status: TicketStatus;
    problemPhotoUrl: string | null;
    resolvedPhotoUrl: string | null;
    pic: { id: string; name: string; username: string } | null;
  } | null;
}

export function fetchServiceOrders(status?: ServiceOrderStatus) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return portalJson<ServiceOrderDto[]>(`/service-orders${qs}`);
}

export function fetchServiceOrderById(id: string) {
  return portalJson<ServiceOrderDto>(`/service-orders/${id}`);
}

export function reviewServiceOrder(
  id: string,
  payload: {
    status: "APPROVED" | "REJECTED";
    estimatedPrice?: number;
    picId?: string;
    ticketTitle?: string;
  },
) {
  return portalJson<ServiceOrderDto>(`/service-orders/${id}/review`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function completeServiceOrder(id: string) {
  return portalJson<ServiceOrderDto>(`/service-orders/${id}/complete`, {
    method: "PATCH",
  });
}

// ==========================================
// TICKETS (NOC & CLIENT SERVICE)
// ==========================================
export type VerificationStatus = "PENDING" | "VERIFIED" | "NEEDS_REVISION";

export interface TicketDto {
  id: string;
  type: TicketType;
  status: TicketStatus;
  title: string;
  description: string;
  problemPhotoUrl: string | null;
  resolvedPhotoUrl: string | null;
  siteId: string | null;
  serviceOrderId: string | null;
  picId: string | null;
  verificationStatus?: VerificationStatus;
  verificationNotes?: string | null;
  verifiedAt?: string | null;
  verifiedBy?: {
    id: string;
    name: string;
    username: string;
    role?: UserRole;
  } | null;
  createdAt: string;
  updatedAt: string;
  site?: {
    id: string;
    name: string;
    location: string;
    status: "NORMAL" | "NEEDS_ATTENTION";
    rustdeskId: string | null;
    rustdeskPassword?: string | null;
  } | null;
  serviceOrder?: {
    id: string;
    clientName: string;
    companyName: string | null;
    location: string;
    estimatedPrice: number | null;
    status: ServiceOrderStatus;
  } | null;
  pic?: {
    id: string;
    name: string;
    username: string;
    branch?: Branch;
  } | null;
  branch?: Branch;
  stockMovements?: Array<{
    id: string;
    itemId?: string;
    type: MovementType;
    quantity: number;
    notes: string | null;
    createdAt: string;
    item?: { id: string; sku: string; name: string };
  }>;
  movements?: Array<{
    id: string;
    itemId?: string;
    type: MovementType;
    quantity: number;
    notes: string | null;
    createdAt: string;
    item?: { id: string; sku: string; name: string };
  }>;
}

export function fetchTickets(params?: {
  status?: TicketStatus;
  type?: TicketType;
  siteId?: string;
}) {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.type) sp.set("type", params.type);
  if (params?.siteId) sp.set("siteId", params.siteId);
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  return portalJson<TicketDto[]>(`/tickets${qs}`);
}

export function fetchTicketById(id: string) {
  return portalJson<TicketDto>(`/tickets/${id}`);
}

async function portalFormData<T>(
  path: string,
  method: "POST" | "PATCH",
  formData: FormData,
): Promise<T> {
  const res = await authenticatedFetch(path, {
    method,
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const msg = Array.isArray(body?.message)
      ? body.message.join(", ")
      : typeof body?.message === "string"
        ? body.message
        : `Permintaan gagal (${res.status}).`;
    throw new Error(msg);
  }

  return (await res.json()) as T;
}

export function createNocTicket(payload: {
  title: string;
  description: string;
  siteId: string;
  picId?: string;
  photo: File;
}) {
  const fd = new FormData();
  fd.append("title", payload.title);
  fd.append("description", payload.description);
  fd.append("siteId", payload.siteId);
  if (payload.picId) fd.append("picId", payload.picId);
  fd.append("photo", payload.photo);
  return portalFormData<TicketDto>("/tickets", "POST", fd);
}

export function assignTicketPic(id: string, picId: string) {
  return portalJson<TicketDto>(`/tickets/${id}/assign`, {
    method: "PATCH",
    body: JSON.stringify({ picId }),
  });
}

export function startTicketProgress(
  id: string,
  payload: { photo?: File; picId?: string },
) {
  const fd = new FormData();
  if (payload.picId) fd.append("picId", payload.picId);
  if (payload.photo) fd.append("photo", payload.photo);
  return portalFormData<TicketDto>(`/tickets/${id}/start`, "PATCH", fd);
}

export function reportTicketSparepart(
  id: string,
  payload: { itemId: string; quantity: number; notes?: string },
) {
  return portalJson<{ ticket: TicketDto; movement: StockMovementDto }>(
    `/tickets/${id}/spareparts`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function adjustTicketSparepart(
  id: string,
  itemId: string,
  quantity: number,
) {
  return portalJson<{ ticket: TicketDto }>(
    `/tickets/${id}/spareparts/${itemId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    },
  );
}

export function resolveTicket(
  id: string,
  payload: { photo: File; resolutionNotes?: string },
) {
  const fd = new FormData();
  fd.append("photo", payload.photo);
  if (payload.resolutionNotes) {
    fd.append("resolutionNotes", payload.resolutionNotes);
  }
  return portalFormData<TicketDto>(`/tickets/${id}/resolve`, "PATCH", fd);
}

export function verifyTicket(
  id: string,
  payload: {
    verificationStatus: "VERIFIED" | "NEEDS_REVISION";
    verificationNotes?: string;
  },
) {
  return portalJson<TicketDto>(`/tickets/${id}/verify`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

// ==========================================
// NOC SITES & TELEMETRY
// ==========================================
export type SiteStatus = "NORMAL" | "NEEDS_ATTENTION";

export interface ManifestUnitSummaryDto {
  id: string;
  barcodeUid: string;
  serialNumber: string | null;
  name: string;
  unitType: UnitHardwareType;
  branch: Branch;
  capacity: number | null;
  status: UnitStatus;
  parentHardcaseId: string | null;
}

export interface ProjectManifestEntryDto {
  id: string;
  unitId: string;
  siteId: string;
  sourceBranch: Branch;
  ticketId: string | null;
  checkoutAt: string;
  returnedAt: string | null;
  conditionNote: string | null;
  unit: ManifestUnitSummaryDto;
  scannedBy: { id: string; name: string; username: string } | null;
  ticket: { id: string; title: string; status: TicketStatus } | null;
}

export interface SiteProjectManifestDto {
  totalUnits: number;
  sourceBranches: Branch[];
  hardcases: Array<
    ProjectManifestEntryDto & {
      packedCabinets: ProjectManifestEntryDto[];
    }
  >;
  standaloneUnits: ProjectManifestEntryDto[];
  items: ProjectManifestEntryDto[];
}

export interface VideotronSiteDto {
  id: string;
  name: string;
  location: string;
  latitude: number;
  longitude: number;
  status: SiteStatus;
  cctvUrl: string | null;
  hlsUrl: string | null;
  webrtcUrl: string | null;
  streamUrls?: {
    rtspUrl: string;
    webrtcUrl: string | null;
    hlsUrl: string | null;
  } | null;
  rustdeskId: string | null;
  rustdeskPassword?: string | null;
  hasRustdeskPassword?: boolean;
  rustdeskUri: string | null;
  lastHeartbeatAt: string | null;
  lastPingAt?: string | null;
  pcOnline?: boolean;
  pcStatus?: "ONLINE" | "OFFLINE" | "WAITING";
  liveHeartbeat?: {
    siteId?: string;
    status?: SiteStatus;
    lastPingAt?: string;
    rustdeskRunning?: boolean | null;
    agentNotes?: string | null;
  } | null;
  verificationStatus?: VerificationStatus;
  verificationNotes?: string | null;
  verifiedAt?: string | null;
  verifiedBy?: {
    id: string;
    name: string;
    username: string;
    role?: UserRole;
  } | null;
  createdAt: string;
  updatedAt: string;
  activeTicketCount?: number;
  activeManifestCount?: number;
  tickets?: TicketDto[];
  projectManifest?: SiteProjectManifestDto;
}

export interface NocSummaryDto {
  totalSites: number;
  normalSites: number;
  attentionSites: number;
  openTickets: number;
  inProgressTickets: number;
}

export function fetchNocSites(status?: SiteStatus) {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return portalJson<VideotronSiteDto[]>(`/noc/sites${qs}`);
}

export function fetchNocSummary() {
  return portalJson<NocSummaryDto>("/noc/sites/summary");
}

export function fetchNocSiteById(id: string) {
  return portalJson<VideotronSiteDto>(`/noc/sites/${id}`);
}

export function fetchNocSiteManifest(id: string) {
  return portalJson<SiteProjectManifestDto>(`/noc/sites/${id}/manifest`);
}

export function createNocSite(payload: {
  name: string;
  location: string;
  latitude: number;
  longitude: number;
  status?: SiteStatus;
  cctvUrl?: string;
  rustdeskId?: string;
  rustdeskPassword?: string;
}) {
  return portalJson<VideotronSiteDto>("/noc/sites", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateNocSite(
  id: string,
  payload: Partial<{
    name: string;
    location: string;
    latitude: number;
    longitude: number;
    status: SiteStatus;
    cctvUrl: string | null;
    rustdeskId: string | null;
    rustdeskPassword: string | null;
  }>,
) {
  return portalJson<VideotronSiteDto>(`/noc/sites/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function updateNocSiteCctv(id: string, cctvUrl: string | null) {
  return portalJson<VideotronSiteDto>(`/noc/sites/${id}/cctv`, {
    method: "PATCH",
    body: JSON.stringify({ cctvUrl }),
  });
}

export function verifyNocSite(
  id: string,
  payload: {
    verificationStatus: "VERIFIED" | "NEEDS_REVISION";
    verificationNotes?: string;
  },
) {
  return portalJson<VideotronSiteDto>(`/noc/sites/${id}/verify`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteNocSite(id: string) {
  return portalJson<{ deleted?: boolean }>(`/noc/sites/${id}`, {
    method: "DELETE",
  });
}

export interface NocSiteAgentConfigDto {
  siteId: string;
  siteName: string;
  agentToken: string;
  intervalSeconds: number;
  onlineThresholdSeconds: number;
  rustdeskId: string | null;
}

export function fetchNocSiteAgentConfig(id: string) {
  return portalJson<NocSiteAgentConfigDto>(`/noc/sites/${id}/agent-config`);
}

export function triggerSiteHeartbeat(
  id: string,
  payload: {
    status?: SiteStatus;
    agentNotes?: string;
    rustdeskId?: string;
    rustdeskRunning?: boolean;
  },
) {
  return portalJson<VideotronSiteDto>(`/noc/sites/${id}/heartbeat`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ==========================================
// WAREHOUSE & INVENTORY
// ==========================================
export type UnitHardwareType =
  | "HARDCASE"
  | "CABINET"
  | "MODULE"
  | "PROCESSOR"
  | "CABLE"
  | "OTHER";

export type UnitStatus = "AVAILABLE" | "DEPLOYED" | "MAINTENANCE" | "DAMAGED";
export type HardcaseFillStatus = "EMPTY" | "PARTIAL" | "FULL";

export interface InventoryUnitDto {
  id: string;
  barcodeUid: string;
  serialNumber: string | null;
  name: string;
  unitType: UnitHardwareType;
  branch: Branch;
  capacity: number | null;
  status: UnitStatus;
  notes: string | null;
  itemId: string | null;
  parentHardcaseId: string | null;
  childCount: number;
  fillStatus: HardcaseFillStatus | null;
  createdAt: string;
  updatedAt: string;
  item?: {
    id: string;
    sku: string;
    name: string;
    branch: Branch;
    category: ItemCategory;
  } | null;
  parentHardcase?: {
    id: string;
    barcodeUid: string;
    name: string;
    capacity: number | null;
    status: UnitStatus;
    branch: Branch;
  } | null;
  childCabinets?: Array<{
    id: string;
    barcodeUid: string;
    serialNumber: string | null;
    name: string;
    unitType: UnitHardwareType;
    status: UnitStatus;
    branch: Branch;
  }>;
  activeManifest?: {
    id: string;
    siteId: string;
    sourceBranch: Branch;
    checkoutAt: string;
    returnedAt: string | null;
    conditionNote: string | null;
    site: { id: string; name: string; location: string };
    scannedBy: { id: string; name: string; username: string } | null;
  } | null;
}

export function fetchSerializedUnits(params?: {
  branch?: Branch;
  unitType?: UnitHardwareType;
  status?: UnitStatus;
  search?: string;
  itemId?: string;
  unpackedOnly?: boolean;
}) {
  const sp = new URLSearchParams();
  if (params?.branch) sp.set("branch", params.branch);
  if (params?.unitType) sp.set("unitType", params.unitType);
  if (params?.status) sp.set("status", params.status);
  if (params?.search) sp.set("search", params.search);
  if (params?.itemId) sp.set("itemId", params.itemId);
  if (params?.unpackedOnly) sp.set("unpackedOnly", "true");
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  return portalJson<InventoryUnitDto[]>(`/warehouse/units${qs}`);
}

export function fetchUnitByBarcode(barcodeUid: string) {
  return portalJson<InventoryUnitDto>(
    `/warehouse/units/barcode/${encodeURIComponent(barcodeUid.trim().toUpperCase())}`,
  );
}

export function createSerializedUnitsBatch(payload: {
  name?: string;
  unitType: UnitHardwareType;
  quantity: number;
  branch?: Branch;
  capacity?: number;
  itemId?: string;
  serialPrefix?: string;
  notes?: string;
  syncItemStock?: boolean;
}) {
  return portalJson<{ count: number; branch: Branch; units: InventoryUnitDto[] }>(
    "/warehouse/units/batch",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
}

export function updateSerializedUnit(
  id: string,
  payload: Partial<{
    name: string;
    serialNumber: string;
    status: "AVAILABLE" | "MAINTENANCE" | "DAMAGED";
    capacity: number;
    notes: string;
  }>,
) {
  return portalJson<InventoryUnitDto>(`/warehouse/units/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteSerializedUnit(id: string, decrementStock = false) {
  const qs = decrementStock ? "?decrementStock=true" : "";
  return portalJson<{ deleted: boolean; id: string }>(
    `/warehouse/units/${id}${qs}`,
    {
      method: "DELETE",
    },
  );
}

export function packHardcaseCabinets(payload: {
  hardcaseBarcode: string;
  cabinetBarcodes: string[];
}) {
  return portalJson<InventoryUnitDto>("/warehouse/units/pack", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function unpackHardcaseCabinet(cabinetBarcode: string) {
  return portalJson<InventoryUnitDto>("/warehouse/units/unpack", {
    method: "POST",
    body: JSON.stringify({ cabinetBarcode }),
  });
}

export function outboundScanUnitsToSite(payload: {
  siteId: string;
  barcodes: string[];
  ticketId?: string;
  conditionNote?: string;
}) {
  return portalJson<{
    site: { id: string; name: string; location: string };
    deployedCount: number;
  }>("/warehouse/manifests/outbound", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function returnScanUnitsFromSite(payload: {
  barcodes: string[];
  conditionStatus?: "AVAILABLE" | "MAINTENANCE" | "DAMAGED";
  conditionNote?: string;
}) {
  return portalJson<{
    returnedCount: number;
    conditionStatus: UnitStatus;
    returnedUnitIds: string[];
  }>("/warehouse/manifests/return", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type ItemCategory = "SPAREPART_ASSET" | "TOOLS_EQUIPMENT" | "CONSUMABLE";
export type MovementType =
  | "IN"
  | "SERVICE_PART_OUT"
  | "DAMAGED_OUT"
  | "WEEKLY_OPNAME";

export interface WarehouseSubCategoryDto {
  id: string;
  name: string;
  minStockPercent: number;
  createdAt: string;
  updatedAt: string;
  _count?: { items: number };
}

export interface InventoryItemDto {
  id: string;
  sku: string;
  branch?: Branch;
  name: string;
  category: ItemCategory;
  subCategoryId: string | null;
  subCategory: WarehouseSubCategoryDto | null;
  availableStock: number;
  installedStock: number;
  totalStock: number;
  minStockPercent: number;
  minStockAlert: number;
  isLowStock: boolean;
  description: string | null;
  lastOpnameAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovementDto {
  id: string;
  itemId: string;
  type: MovementType;
  quantity: number;
  notes: string | null;
  ticketId: string | null;
  recordedById: string | null;
  createdAt: string;
  item?: { id: string; sku: string; name: string; category: ItemCategory };
  recordedBy?: { id: string; name: string; username: string } | null;
  ticket?: { id: string; title: string; type: TicketType } | null;
}

export interface MonthlyWarehouseReportDto {
  period: {
    month: number;
    year: number;
    label: string;
  };
  generatedAt: string;
  totals: {
    totalSku: number;
    lowStockCount: number;
    movementCount: number;
  };
  items: Array<
    InventoryItemDto & {
      monthlyStats: {
        totalIn: number;
        totalServiceOut: number;
        totalDamagedOut: number;
        netOpname: number;
      };
    }
  >;
  movements: StockMovementDto[];
}

export function fetchWarehouseSubCategories() {
  return portalJson<WarehouseSubCategoryDto[]>("/warehouse/sub-categories");
}

export function createWarehouseSubCategory(payload: {
  name: string;
  minStockPercent?: number;
}) {
  return portalJson<WarehouseSubCategoryDto>("/warehouse/sub-categories", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateWarehouseSubCategory(
  id: string,
  payload: Partial<{ name: string; minStockPercent: number }>,
) {
  return portalJson<WarehouseSubCategoryDto>(
    `/warehouse/sub-categories/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(payload),
    },
  );
}

export function fetchWarehouseItems(params?: {
  category?: ItemCategory;
  lowStockOnly?: boolean;
  search?: string;
  branch?: Branch;
}) {
  const sp = new URLSearchParams();
  if (params?.category) sp.set("category", params.category);
  if (params?.lowStockOnly) sp.set("lowStockOnly", "true");
  if (params?.search) sp.set("search", params.search);
  if (params?.branch) sp.set("branch", params.branch);
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  return portalJson<InventoryItemDto[]>(`/warehouse/items${qs}`);
}

export function fetchWarehouseAlerts(branch?: Branch) {
  const qs = branch ? `?branch=${encodeURIComponent(branch)}` : "";
  return portalJson<InventoryItemDto[]>(`/warehouse/alerts${qs}`);
}

export function createWarehouseItem(payload: {
  sku: string;
  branch?: Branch;
  name: string;
  category: ItemCategory;
  subCategoryId?: string;
  availableStock?: number;
  installedStock?: number;
  description?: string;
}) {
  return portalJson<InventoryItemDto>("/warehouse/items", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateWarehouseItem(
  id: string,
  payload: Partial<{
    sku: string;
    name: string;
    category: ItemCategory;
    subCategoryId: string;
    availableStock: number;
    installedStock: number;
    description: string;
  }>,
) {
  return portalJson<InventoryItemDto>(`/warehouse/items/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteWarehouseItem(id: string) {
  return portalJson<{ deleted?: boolean }>(`/warehouse/items/${id}`, {
    method: "DELETE",
  });
}

export function fetchWarehouseMovements(params?: {
  itemId?: string;
  type?: MovementType;
  branch?: Branch;
}) {
  const sp = new URLSearchParams();
  if (params?.itemId) sp.set("itemId", params.itemId);
  if (params?.type) sp.set("type", params.type);
  if (params?.branch) sp.set("branch", params.branch);
  const qs = sp.toString() ? `?${sp.toString()}` : "";
  return portalJson<StockMovementDto[]>(`/warehouse/movements${qs}`);
}

export function createWarehouseMovement(payload: {
  itemId: string;
  type: MovementType;
  quantity: number;
  notes?: string;
  ticketId?: string;
}) {
  return portalJson<StockMovementDto>("/warehouse/movements", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitStockOpname(payload: {
  itemId: string;
  physicalCount: number;
  discrepancyType?: "WEEKLY_OPNAME" | "DAMAGED_OUT";
  notes?: string;
}) {
  return portalJson<{
    item: InventoryItemDto;
    movement: StockMovementDto | null;
  }>("/warehouse/opname", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

function parseMonthYearQuery(monthStr: string): string {
  const [yearPart, monthPart] = monthStr.split("-");
  const year = Number(yearPart) || new Date().getFullYear();
  const month = Number(monthPart) || new Date().getMonth() + 1;
  return `month=${month}&year=${year}`;
}

export function fetchMonthlyWarehouseReport(monthStr: string, branch?: Branch) {
  const branchQs = branch ? `&branch=${encodeURIComponent(branch)}` : "";
  return portalJson<MonthlyWarehouseReportDto>(
    `/warehouse/reports/monthly?${parseMonthYearQuery(monthStr)}${branchQs}`,
  );
}

export async function downloadWarehouseReportFile(
  format: "excel" | "pdf",
  monthStr: string,
  branch?: Branch,
): Promise<void> {
  const branchQs = branch ? `&branch=${encodeURIComponent(branch)}` : "";
  const endpoint = `/warehouse/reports/monthly/${format}?${parseMonthYearQuery(monthStr)}${branchQs}`;
  const res = await authenticatedFetch(endpoint);
  if (!res.ok) {
    throw new PortalApiError(
      `Gagal mengunduh laporan ${format.toUpperCase()} (${res.status}).`,
      res.status,
    );
  }
  const blob = await res.blob();
  const ext = format === "excel" ? "xlsx" : "pdf";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `laporan-gudang-visitiga-${monthStr}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ==========================================
// CMS (WEBSITE & PORTFOLIO)
// ==========================================
export function fetchCmsSections() {
  return portalJson<LandingSectionDto[]>("/cms/sections");
}

function triggerPublicLandingRevalidate() {
  if (typeof window === "undefined") return;
  void fetch("/api/revalidate", { method: "POST" }).catch(() => undefined);
}

export async function upsertCmsSection(payload: {
  sectionKey: string;
  title: string;
  subtitle?: string;
  body?: string;
  mediaUrl?: string;
}) {
  const result = await portalJson<LandingSectionDto>("/cms/sections", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  triggerPublicLandingRevalidate();
  return result;
}

export function fetchCmsPortfolios() {
  return portalJson<PortfolioProjectDto[]>("/cms/portfolios");
}

export async function createCmsPortfolio(payload: {
  title: string;
  category?: string;
  sectorLabel?: string;
  specBadge?: string;
  clientName?: string;
  location?: string;
  description: string;
  imageUrl: string;
  isFeatured?: boolean;
  displayOrder?: number;
  completedAt?: string;
}) {
  const result = await portalJson<PortfolioProjectDto>("/cms/portfolios", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  triggerPublicLandingRevalidate();
  return result;
}

export async function updateCmsPortfolio(
  id: string,
  payload: Partial<{
    title: string;
    category: string;
    sectorLabel: string;
    specBadge: string;
    clientName: string;
    location: string;
    description: string;
    imageUrl: string;
    isFeatured: boolean;
    displayOrder: number;
    completedAt: string;
  }>,
) {
  const result = await portalJson<PortfolioProjectDto>(`/cms/portfolios/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  triggerPublicLandingRevalidate();
  return result;
}

export async function deleteCmsPortfolio(id: string) {
  const result = await portalJson<{ deleted?: boolean }>(`/cms/portfolios/${id}`, {
    method: "DELETE",
  });
  triggerPublicLandingRevalidate();
  return result;
}

// ==========================================
// BRANCH OFFICES (LOKASI KANTOR CABANG)
// ==========================================
export interface BranchOfficeDto {
  id: string;
  code: string;
  name: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  latitude: number | null;
  longitude: number | null;
  isHeadOffice: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  usage?: {
    users: number;
    inventoryItems: number;
    tickets: number;
  };
}

export function fetchBranches(includeInactive = false) {
  const qs = includeInactive ? "?includeInactive=true" : "";
  return portalJson<BranchOfficeDto[]>(`/branches${qs}`);
}

export function fetchBranchesForManagement() {
  return portalJson<BranchOfficeDto[]>("/branches/manage");
}

export function createBranchOffice(payload: {
  code?: string;
  name: string;
  city?: string;
  address?: string;
  phone?: string;
  latitude?: number | null;
  longitude?: number | null;
  isHeadOffice?: boolean;
  isActive?: boolean;
}) {
  return portalJson<BranchOfficeDto>("/branches", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateBranchOffice(
  id: string,
  payload: Partial<{
    name: string;
    city: string;
    address: string;
    phone: string;
    latitude: number | null;
    longitude: number | null;
    isHeadOffice: boolean;
    isActive: boolean;
  }>,
) {
  return portalJson<BranchOfficeDto>(`/branches/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteBranchOffice(id: string) {
  return portalJson<{ deleted?: boolean; id: string }>(`/branches/${id}`, {
    method: "DELETE",
  });
}

// ==========================================
// EXECUTIVE MONTHLY REPORTS (ADMIN & SUPER_ADMIN)
// ==========================================
export interface ExecutiveMonthlyReportDto {
  period: {
    month: number;
    year: number;
    label: string;
  };
  branchFilter: string;
  generatedAt: string;
  summary: {
    serviceOrders: {
      total: number;
      pending: number;
      approved: number;
      rejected: number;
      completed: number;
      totalEstimatedRevenue: number;
      completedRevenue: number;
    };
    tickets: {
      total: number;
      nocInternal: number;
      clientService: number;
      open: number;
      inProgress: number;
      resolved: number;
      verified: number;
      pendingVerification: number;
      needsRevision: number;
    };
    noc: {
      totalSites: number;
      normalSites: number;
      attentionSites: number;
      verifiedSites: number;
    };
    warehouse: {
      movementCount: number;
      totalIn: number;
      totalServiceOut: number;
      totalDamagedOut: number;
      netOpname: number;
    };
  };
  branchBreakdown: Array<{
    branch: string;
    branchName: string;
    ticketCount: number;
    resolvedCount: number;
    verifiedCount: number;
    serviceOutQty: number;
    movementCount: number;
  }>;
  serviceOrders: Array<{
    id: string;
    clientName: string;
    companyName: string | null;
    location: string;
    issueDescription: string;
    estimatedPrice: number | null;
    status: ServiceOrderStatus;
    createdAt: string;
    ticket: {
      id: string;
      title: string;
      status: string;
      branch: string;
      pic: { id: string; name: string; username: string } | null;
    } | null;
  }>;
  tickets: Array<{
    id: string;
    title: string;
    type: "NOC_INTERNAL" | "CLIENT_SERVICE";
    branch: string;
    status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
    verificationStatus: "PENDING" | "VERIFIED" | "NEEDS_REVISION";
    createdAt: string;
    site: { id: string; name: string; location: string } | null;
    pic: { id: string; name: string; username: string } | null;
    verifiedBy: { id: string; name: string } | null;
    serviceOrder: {
      id: string;
      clientName: string;
      companyName: string | null;
      estimatedPrice: number | null;
    } | null;
  }>;
  movements: Array<{
    id: string;
    type: MovementType;
    quantity: number;
    notes: string | null;
    createdAt: string;
    item: {
      id: string;
      sku: string;
      name: string;
      branch: string;
      category: ItemCategory;
    };
    user: { id: string; name: string; role: UserRole } | null;
    ticket: { id: string; title: string } | null;
  }>;
}

export function fetchExecutiveMonthlyReport(monthStr: string, branch?: Branch) {
  const branchQs =
    branch && branch !== "ALL"
      ? `&branch=${encodeURIComponent(branch)}`
      : "";
  return portalJson<ExecutiveMonthlyReportDto>(
    `/reports/monthly?${parseMonthYearQuery(monthStr)}${branchQs}`,
  );
}

export type ExecutiveReportCategory = "all" | "orders" | "tickets" | "movements";

const REPORT_DOWNLOAD_PREFIX: Record<ExecutiveReportCategory, string> = {
  all: "laporan-bulanan-visitiga",
  orders: "laporan-pengajuan-servis-visitiga",
  tickets: "laporan-tiket-noc-visitiga",
  movements: "laporan-mutasi-gudang-visitiga",
};

export async function downloadExecutiveReportFile(
  format: "excel" | "pdf",
  monthStr: string,
  branch?: Branch,
  category: ExecutiveReportCategory = "all",
): Promise<void> {
  const branchQs =
    branch && branch !== "ALL"
      ? `&branch=${encodeURIComponent(branch)}`
      : "";
  const categoryQs =
    category && category !== "all"
      ? `&category=${encodeURIComponent(category)}`
      : "";
  const endpoint = `/reports/monthly/${format}?${parseMonthYearQuery(monthStr)}${branchQs}${categoryQs}`;
  const res = await authenticatedFetch(endpoint);
  if (!res.ok) {
    throw new PortalApiError(
      `Gagal mengunduh laporan ${format.toUpperCase()} (${res.status}).`,
      res.status,
    );
  }
  const blob = await res.blob();
  const ext = format === "excel" ? "xlsx" : "pdf";
  const prefix = REPORT_DOWNLOAD_PREFIX[category] ?? REPORT_DOWNLOAD_PREFIX.all;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${prefix}-${monthStr}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
