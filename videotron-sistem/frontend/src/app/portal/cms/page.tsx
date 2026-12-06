"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  Building2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  Home,
  Images,
  Italic,
  Layers,
  Link2,
  List,
  MessageSquareQuote,
  Package,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  Users,
  Wrench,
  X,
  ZoomIn,
} from "lucide-react";
import { PortalShell, usePortalContext } from "@/components/portal/portal-shell";
import {
  DEFAULT_HERO_SLIDES,
  type HeroCarouselConfig,
} from "@/components/public/hero-carousel";
import { KebabMenu } from "@/components/ui/kebab-menu";
import { VisitigaButton } from "@/components/ui/visitiga-ui";
import {
  PORTFOLIO_CATEGORIES,
  resolveBackendMediaUrl,
  type LandingSectionDto,
  type PortfolioProjectDto,
} from "@/lib/api";
import {
  PortalApiError,
  createCmsPortfolio,
  deleteCmsPortfolio,
  fetchCmsPortfolios,
  fetchCmsSections,
  updateCmsPortfolio,
  uploadCmsMedia,
  upsertCmsSection,
} from "@/lib/portal-api";

type CmsSectionNavId =
  | "homepage"
  | "about"
  | "services"
  | "portfolio"
  | "contact";

interface CompanyProfileData {
  companyName: string;
  tagline: string;
  logoUrl: string;
  vision: string;
  mission: string;
  history: string;
  operatingHours: string;
  address: string;
  email: string;
  phone: string;
  whatsappNumber: string;
  whatsappMessage: string;
  instagramUrl: string;
  linkedinUrl: string;
  youtubeUrl: string;
  websiteUrl: string;
}

interface HeroSlideItem {
  id: string;
  badge: string;
  headlineTop: string;
  headlineBottom: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  imageUrl: string;
  active?: boolean;
}

const DEFAULT_CAROUSEL_CONFIG: Required<HeroCarouselConfig> = {
  autoplay: true,
  intervalSeconds: 6,
  showIndicators: true,
  showArrows: true,
  transitionStyle: "kenburns",
};

interface ProductItem {
  id: string;
  name: string;
  category: string;
  specs: string;
  description: string;
  imageUrl: string;
  visible: boolean;
}

interface ServiceItem {
  id: string;
  name: string;
  slaHighlight: string;
  description: string;
  imageUrl: string;
}

interface TeamMemberItem {
  id: string;
  name: string;
  role: string;
  division: string;
  photoUrl: string;
}

interface TestimonialItem {
  id: string;
  clientName: string;
  company: string;
  project: string;
  quote: string;
}

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const DEFAULT_COMPANY_PROFILE: CompanyProfileData = {
  companyName: "PT Visi Tiga Media",
  tagline: "Solusi Integrasi Videotron, Audio-Visual & Managed NOC Terpadu",
  logoUrl: "/figma/visitiga-logo.png",
  vision:
    "Menjadi mitra infrastruktur visual LED dan sistem kendali NOC paling andal di Indonesia.",
  mission:
    "Menghadirkan instalasi videotron presisi, perawatan preventif berbasis SLA, serta pemantauan visual 24/7.",
  history:
    "Berdiri sejak 2014, PT Visi Tiga Media melayani proyek LED komersial, pemerintahan, dan ruang kendali di seluruh Indonesia.",
  operatingHours: "Senin – Jumat, 08:30 – 17:30 WIB (NOC 24/7)",
  address: "Jl. Setra Dago Barat No.9 Antapani, Bandung, Jawa Barat",
  email: "info@visitigamedia.com",
  phone: "0822-5878-8780",
  whatsappNumber: "6282258788780",
  whatsappMessage:
    "Halo tim teknis Visi Tiga Media, saya ingin berkonsultasi mengenai layanan videotron.",
  instagramUrl: "https://instagram.com/visitigamedia",
  linkedinUrl: "https://linkedin.com/company/visitigamedia",
  youtubeUrl: "https://youtube.com/@visitigamedia",
  websiteUrl: "https://visitigamedia.com",
};

const DEFAULT_VISIBILITY: Record<string, boolean> = {
  heroSlider: true,
  brandEthos: true,
  serviceSolutions: true,
  metricsBand: true,
  portfolioShowcase: true,
  teamSection: true,
  testimonialsSection: true,
  faqSection: true,
  contactServiceForm: true,
};

const VISIBILITY_LABELS: Array<{ key: string; label: string }> = [
  { key: "heroSlider", label: "Banner / Slider Beranda" },
  { key: "brandEthos", label: "Pita Identitas & Etos" },
  { key: "serviceSolutions", label: "Solusi & Layanan" },
  { key: "metricsBand", label: "Metrik Kredibilitas" },
  { key: "portfolioShowcase", label: "Etalase Portofolio" },
  { key: "teamSection", label: "Profil Tim" },
  { key: "testimonialsSection", label: "Testimoni Klien" },
  { key: "faqSection", label: "Pertanyaan Umum (FAQ)" },
  { key: "contactServiceForm", label: "Form Pengajuan Servis" },
];

const NAV_TO_SECTION_KEY: Record<
  Exclude<CmsSectionNavId, "portfolio">,
  { key: string; code: string; title: string }
> = {
  homepage: {
    key: "HERO",
    code: "SECTION 01 / HOMEPAGE",
    title: "Homepage Content",
  },
  about: {
    key: "ABOUT",
    code: "SECTION 02 / ABOUT",
    title: "About Company",
  },
  services: {
    key: "SERVICES",
    code: "SECTION 03 / SERVICES & SOLUTIONS",
    title: "Services / Solutions",
  },
  contact: {
    key: "CONTACT",
    code: "SECTION 05 / CONTACT",
    title: "Contact Information",
  },
};

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function uid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const cardClass =
  "rounded-2xl bg-white p-5 ring-1 ring-slate-900/[0.06] shadow-[0_2px_10px_-4px_rgba(20,28,39,0.05)]";
const inputClass =
  "h-9 w-full rounded-lg bg-[#eff4ff] px-3 text-xs text-[#141c27] placeholder:text-[#555d68]/65 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors";
const textareaClass =
  "w-full rounded-lg bg-[#eff4ff] p-3 text-xs text-[#141c27] placeholder:text-[#555d68]/65 border border-transparent focus:border-[#f25f22] focus:bg-white focus:outline-none transition-colors";

function CmsWorkspaceContent() {
  const searchParams = useSearchParams();
  const initialNav: CmsSectionNavId =
    searchParams.get("tab") === "portfolio" ? "portfolio" : "homepage";

  const [activeNav, setActiveNav] = useState<CmsSectionNavId>(initialNav);
  const [sections, setSections] = useState<LandingSectionDto[]>([]);
  const [portfolios, setPortfolios] = useState<PortfolioProjectDto[]>([]);
  const { lastEvent } = usePortalContext();
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Image Preview Lightbox
  const [previewImage, setPreviewImage] = useState<{
    url: string;
    label: string;
  } | null>(null);

  // Publish Status & Section Editor State
  const [publishedMap, setPublishedMap] = useState<Record<string, boolean>>({
    HERO: true,
    ABOUT: true,
    SERVICES: true,
    CONTACT: true,
  });
  const [secTitle, setSecTitle] = useState("");
  const [secSubtitle, setSecSubtitle] = useState("1");
  const [secBody, setSecBody] = useState("");
  const [secMediaUrl, setSecMediaUrl] = useState("");

  // Company Identity
  const [company, setCompany] = useState<CompanyProfileData>(
    DEFAULT_COMPANY_PROFILE,
  );

  // Homepage Sliders & Carousel Config & Visibility
  const [slides, setSlides] = useState<HeroSlideItem[]>([]);
  const [carouselConfig, setCarouselConfig] = useState<
    Required<HeroCarouselConfig>
  >(DEFAULT_CAROUSEL_CONFIG);
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [newSlideBadge, setNewSlideBadge] = useState("");
  const [newSlideTop, setNewSlideTop] = useState("");
  const [newSlideBottom, setNewSlideBottom] = useState("");
  const [newSlideSubtitle, setNewSlideSubtitle] = useState("");
  const [newSlideCtaLabel, setNewSlideCtaLabel] = useState(
    "DISCOVER OUR SERVICES",
  );
  const [newSlideCtaHref, setNewSlideCtaHref] = useState("/our-services");
  const [newSlideSecondaryLabel, setNewSlideSecondaryLabel] = useState("");
  const [newSlideSecondaryHref, setNewSlideSecondaryHref] =
    useState("/contact");
  const [newSlideImg, setNewSlideImg] = useState("");
  const [newSlideActive, setNewSlideActive] = useState(true);
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [showSlideMediaPicker, setShowSlideMediaPicker] = useState(false);
  const [visibility, setVisibility] =
    useState<Record<string, boolean>>(DEFAULT_VISIBILITY);

  // Products, Services & Portfolio
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodCat, setProdCat] = useState("Outdoor LED");
  const [prodSpecs, setProdSpecs] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodImg, setProdImg] = useState("");

  const [servicesList, setServicesList] = useState<ServiceItem[]>([]);
  const [editingSrvId, setEditingSrvId] = useState<string | null>(null);
  const [srvName, setSrvName] = useState("");
  const [srvSla, setSrvSla] = useState("");
  const [srvDesc, setSrvDesc] = useState("");
  const [srvImg, setSrvImg] = useState("");

  const [editingPortId, setEditingPortId] = useState<string | null>(null);
  const [portTitle, setPortTitle] = useState("");
  const [portCategory, setPortCategory] = useState<string>("Outdoor Media");
  const [portSectorLabel, setPortSectorLabel] = useState("");
  const [portSpecBadge, setPortSpecBadge] = useState("");
  const [portClient, setPortClient] = useState("");
  const [portLocation, setPortLocation] = useState("");
  const [portDesc, setPortDesc] = useState("");
  const [portImageUrl, setPortImageUrl] = useState("");
  const [portIsFeatured, setPortIsFeatured] = useState(false);
  const [portDisplayOrder, setPortDisplayOrder] = useState("0");
  const [portCompletedAt, setPortCompletedAt] = useState("");
  const [portFilterCat, setPortFilterCat] = useState<string>("ALL");

  // Team, Testimonials & FAQ
  const [team, setTeam] = useState<TeamMemberItem[]>([]);
  const [teamName, setTeamName] = useState("");
  const [teamRole, setTeamRole] = useState("");
  const [teamDiv, setTeamDiv] = useState("");
  const [teamPhoto, setTeamPhoto] = useState("");

  const [testimonials, setTestimonials] = useState<TestimonialItem[]>([]);
  const [testiClient, setTestiClient] = useState("");
  const [testiCompany, setTestiCompany] = useState("");
  const [testiProject, setTestiProject] = useState("");
  const [testiQuote, setTestiQuote] = useState("");

  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [faqQ, setFaqQ] = useState("");
  const [faqA, setFaqA] = useState("");

  useEffect(() => {
    if (searchParams.get("tab") === "portfolio") {
      setActiveNav("portfolio");
    }
  }, [searchParams]);

  const currentSectionKey =
    activeNav === "homepage" ||
      activeNav === "about" ||
      activeNav === "services" ||
      activeNav === "contact"
      ? NAV_TO_SECTION_KEY[activeNav].key
      : "HERO";

  const currentSectionKeyRef = useRef(currentSectionKey);
  currentSectionKeyRef.current = currentSectionKey;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const fetchPair = () =>
        Promise.all([fetchCmsSections(), fetchCmsPortfolios()]);

      let secList: LandingSectionDto[];
      let portList: PortfolioProjectDto[];
      try {
        [secList, portList] = await fetchPair();
      } catch (firstErr) {
        if (firstErr instanceof PortalApiError && firstErr.statusCode >= 500) {
          await new Promise((resolve) => setTimeout(resolve, 250));
          [secList, portList] = await fetchPair();
        } else {
          throw firstErr;
        }
      }

      setSections(secList);
      setPortfolios(portList);
      setError(null);

      const byKey = (k: string) => secList.find((s) => s.sectionKey === k);

      const compSec = byKey("COMPANY_PROFILE");
      if (compSec) {
        setCompany({
          ...DEFAULT_COMPANY_PROFILE,
          ...safeParseJson<Partial<CompanyProfileData>>(compSec.body, {}),
          companyName: compSec.title || DEFAULT_COMPANY_PROFILE.companyName,
          tagline: compSec.subtitle || DEFAULT_COMPANY_PROFILE.tagline,
          logoUrl: compSec.mediaUrl || DEFAULT_COMPANY_PROFILE.logoUrl,
        });
      }

      const heroSlidesSec = byKey("HERO_SLIDES");
      const parsedSlides = safeParseJson<HeroSlideItem[]>(
        heroSlidesSec?.body,
        [],
      );
      setSlides(
        heroSlidesSec
          ? parsedSlides
          : DEFAULT_HERO_SLIDES.map((s, idx) => ({
            id: `default-slide-${idx + 1}`,
            badge: s.badge ?? "LED DISPLAY",
            headlineTop: s.headlineTop,
            headlineBottom: s.headlineBottom,
            subtitle: s.subtitle ?? "",
            ctaLabel: s.ctaLabel ?? "DISCOVER OUR SERVICES",
            ctaHref: s.ctaHref ?? "/our-services",
            secondaryCtaLabel: s.secondaryCtaLabel ?? "",
            secondaryCtaHref: s.secondaryCtaHref ?? "/contact",
            imageUrl: s.image,
            active: true,
          })),
      );
      setCarouselConfig({
        ...DEFAULT_CAROUSEL_CONFIG,
        ...safeParseJson<HeroCarouselConfig>(
          byKey("HERO_CAROUSEL_CONFIG")?.body,
          {},
        ),
      });
      setVisibility({
        ...DEFAULT_VISIBILITY,
        ...safeParseJson<Record<string, boolean>>(
          byKey("PAGE_VISIBILITY")?.body,
          {},
        ),
      });
      setProducts(
        safeParseJson<ProductItem[]>(byKey("PRODUCTS_CATALOG")?.body, []),
      );
      setServicesList(
        safeParseJson<ServiceItem[]>(byKey("SERVICES_LIST")?.body, []),
      );
      setTeam(safeParseJson<TeamMemberItem[]>(byKey("TEAM_MEMBERS")?.body, []));
      setTestimonials(
        safeParseJson<TestimonialItem[]>(byKey("TESTIMONIALS")?.body, []),
      );
      setFaqs(safeParseJson<FaqItem[]>(byKey("FAQ_ITEMS")?.body, []));

      const activeSec = byKey(currentSectionKeyRef.current);
      setSecTitle(activeSec?.title ?? "");
      setSecSubtitle(activeSec?.subtitle ?? "1");
      setSecBody(activeSec?.body ?? "");
      setSecMediaUrl(activeSec?.mediaUrl ?? "");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data CMS dari server. Silakan segarkan halaman.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (lastEvent && !saving) {
      void loadData();
    }
  }, [lastEvent, saving, loadData]);

  const handleSelectNav = (nav: CmsSectionNavId) => {
    setActiveNav(nav);
    setFeedback(null);
    setError(null);
    if (
      nav === "homepage" ||
      nav === "about" ||
      nav === "services" ||
      nav === "contact"
    ) {
      const k = NAV_TO_SECTION_KEY[nav].key;
      const found = sections.find((s) => s.sectionKey === k);
      setSecTitle(found?.title ?? "");
      setSecSubtitle(found?.subtitle ?? "1");
      setSecBody(found?.body ?? "");
      setSecMediaUrl(found?.mediaUrl ?? "");
    }
  };

  const handleUpload = async (
    file: File | undefined,
    onDone: (url: string) => void,
  ) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const res = await uploadCmsMedia(file);
      onDone(res.url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengunggah media CMS.",
      );
    } finally {
      setUploading(false);
    }
  };

  const saveStructuredSection = async (
    key: string,
    title: string,
    data: unknown,
    successMsg: string,
    subtitle?: string,
    mediaUrl?: string,
  ) => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await upsertCmsSection({
        sectionKey: key,
        title,
        subtitle,
        body: JSON.stringify(data),
        mediaUrl,
      });
      setFeedback(successMsg);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan data CMS.");
    } finally {
      setSaving(false);
    }
  };

  const handlePublishCurrentSection = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (
      activeNav !== "homepage" &&
      activeNav !== "about" &&
      activeNav !== "services" &&
      activeNav !== "contact"
    ) {
      return;
    }
    if (!secTitle.trim()) {
      setError("Title wajib diisi sebelum mempublikasikan section.");
      return;
    }
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await upsertCmsSection({
        sectionKey: currentSectionKey,
        title: secTitle.trim(),
        subtitle: secSubtitle.trim() || undefined,
        body: secBody.trim() || undefined,
        mediaUrl: secMediaUrl.trim() || undefined,
      });
      setFeedback(
        `Perubahan pada "${NAV_TO_SECTION_KEY[activeNav].title}" berhasil dipublikasikan.`,
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mempublikasikan.");
    } finally {
      setSaving(false);
    }
  };

  const applyBodyFormat = (syntax: "bold" | "italic" | "list" | "link") => {
    const snippets: Record<typeof syntax, string> = {
      bold: "**teks tebal**",
      italic: "_teks miring_",
      list: "\n- Poin baru",
      link: "[tautan](https://visitigamedia.com)",
    };
    setSecBody((prev) => `${prev}${prev ? " " : ""}${snippets[syntax]}`);
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveStructuredSection(
      "COMPANY_PROFILE",
      company.companyName.trim(),
      company,
      "Identitas, kontak, dan tautan media sosial perusahaan berhasil disimpan.",
      company.tagline.trim(),
      company.logoUrl.trim() || undefined,
    );
  };

  const resetSlideForm = () => {
    setEditingSlideId(null);
    setNewSlideBadge("");
    setNewSlideTop("");
    setNewSlideBottom("");
    setNewSlideSubtitle("");
    setNewSlideCtaLabel("DISCOVER OUR SERVICES");
    setNewSlideCtaHref("/our-services");
    setNewSlideSecondaryLabel("");
    setNewSlideSecondaryHref("/contact");
    setNewSlideImg("");
    setNewSlideActive(true);
    setShowSlideMediaPicker(false);
  };

  const handleSaveSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlideImg) {
      setError("Unggah atau pilih gambar banner slide terlebih dahulu.");
      return;
    }
    const payloadSlide: HeroSlideItem = {
      id: editingSlideId ?? uid(),
      badge: newSlideBadge.trim() || "LED DISPLAY",
      headlineTop: newSlideTop.trim(),
      headlineBottom: newSlideBottom.trim(),
      subtitle: newSlideSubtitle.trim() || undefined,
      ctaLabel: newSlideCtaLabel.trim() || "DISCOVER OUR SERVICES",
      ctaHref: newSlideCtaHref.trim() || "/our-services",
      secondaryCtaLabel: newSlideSecondaryLabel.trim() || undefined,
      secondaryCtaHref: newSlideSecondaryHref.trim() || "/contact",
      imageUrl: newSlideImg,
      active: newSlideActive,
    };
    const next = editingSlideId
      ? slides.map((s) => (s.id === editingSlideId ? payloadSlide : s))
      : [...slides, payloadSlide];

    setSlides(next);
    const wasEditing = Boolean(editingSlideId);
    resetSlideForm();
    await saveStructuredSection(
      "HERO_SLIDES",
      "Banner & Slider Beranda",
      next,
      wasEditing
        ? "Perubahan slide carousel disimpan."
        : "Slide carousel baru ditambahkan.",
    );
  };

  const handleEditSlide = (slide: HeroSlideItem) => {
    setEditingSlideId(slide.id);
    setNewSlideBadge(slide.badge ?? "");
    setNewSlideTop(slide.headlineTop);
    setNewSlideBottom(slide.headlineBottom);
    setNewSlideSubtitle(slide.subtitle ?? "");
    setNewSlideCtaLabel(slide.ctaLabel ?? "DISCOVER OUR SERVICES");
    setNewSlideCtaHref(slide.ctaHref ?? "/our-services");
    setNewSlideSecondaryLabel(slide.secondaryCtaLabel ?? "");
    setNewSlideSecondaryHref(slide.secondaryCtaHref ?? "/contact");
    setNewSlideImg(slide.imageUrl);
    setNewSlideActive(slide.active !== false);
    setShowSlideMediaPicker(false);
  };

  const handleMoveSlide = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSlides(next);
    setPreviewSlideIdx(target);
    await saveStructuredSection(
      "HERO_SLIDES",
      "Banner & Slider Beranda",
      next,
      "Urutan slide carousel diperbarui.",
    );
  };

  const handleToggleSlideActive = async (id: string) => {
    const next = slides.map((s) =>
      s.id === id ? { ...s, active: s.active === false } : s,
    );
    setSlides(next);
    await saveStructuredSection(
      "HERO_SLIDES",
      "Banner & Slider Beranda",
      next,
      "Status tampil slide carousel diperbarui.",
    );
  };

  const handleDuplicateSlide = async (slide: HeroSlideItem) => {
    const copy: HeroSlideItem = {
      ...slide,
      id: uid(),
      headlineTop: `${slide.headlineTop} (Salinan)`,
    };
    const next = [...slides, copy];
    setSlides(next);
    await saveStructuredSection(
      "HERO_SLIDES",
      "Banner & Slider Beranda",
      next,
      "Slide carousel berhasil diduplikasi.",
    );
  };

  const handleSaveCarouselConfig = async () => {
    await saveStructuredSection(
      "HERO_CAROUSEL_CONFIG",
      "Pengaturan Pemutaran Carousel",
      carouselConfig,
      "Pengaturan pemutaran carousel beranda disimpan.",
    );
  };

  const handleResetDefaultSlides = async () => {
    const defaults: HeroSlideItem[] = DEFAULT_HERO_SLIDES.map((s, idx) => ({
      id: `default-slide-${idx + 1}`,
      badge: s.badge ?? "LED DISPLAY",
      headlineTop: s.headlineTop,
      headlineBottom: s.headlineBottom,
      subtitle: s.subtitle ?? "",
      ctaLabel: s.ctaLabel ?? "DISCOVER OUR SERVICES",
      ctaHref: s.ctaHref ?? "/our-services",
      secondaryCtaLabel: s.secondaryCtaLabel ?? "",
      secondaryCtaHref: s.secondaryCtaHref ?? "/contact",
      imageUrl: s.image,
      active: true,
    }));
    setSlides(defaults);
    setPreviewSlideIdx(0);
    await saveStructuredSection(
      "HERO_SLIDES",
      "Banner & Slider Beranda",
      defaults,
      "4 slide default beranda berhasil dimuat & disimpan.",
    );
  };

  const handleToggleVisibility = async (key: string) => {
    const next = { ...visibility, [key]: !visibility[key] };
    setVisibility(next);
    await saveStructuredSection(
      "PAGE_VISIBILITY",
      "Visibilitas Bagian Halaman",
      next,
      "Pengaturan visibilitas halaman diperbarui.",
    );
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: ProductItem[] = editingProdId
      ? products.map((p) =>
        p.id === editingProdId
          ? {
            ...p,
            name: prodName.trim(),
            category: prodCat,
            specs: prodSpecs.trim(),
            description: prodDesc.trim(),
            imageUrl: prodImg || p.imageUrl,
          }
          : p,
      )
      : [
        ...products,
        {
          id: uid(),
          name: prodName.trim(),
          category: prodCat,
          specs: prodSpecs.trim(),
          description: prodDesc.trim(),
          imageUrl: prodImg || "/figma/product-1.png",
          visible: true,
        },
      ];
    setProducts(next);
    const wasEditing = Boolean(editingProdId);
    setEditingProdId(null);
    setProdName("");
    setProdSpecs("");
    setProdDesc("");
    setProdImg("");
    await saveStructuredSection(
      "PRODUCTS_CATALOG",
      "Katalog Produk Videotron",
      next,
      wasEditing
        ? "Produk di katalog berhasil diperbarui."
        : "Produk baru berhasil ditambahkan ke katalog.",
    );
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: ServiceItem[] = editingSrvId
      ? servicesList.map((s) =>
        s.id === editingSrvId
          ? {
            ...s,
            name: srvName.trim(),
            slaHighlight: srvSla.trim(),
            description: srvDesc.trim(),
            imageUrl: srvImg || s.imageUrl,
          }
          : s,
      )
      : [
        ...servicesList,
        {
          id: uid(),
          name: srvName.trim(),
          slaHighlight: srvSla.trim(),
          description: srvDesc.trim(),
          imageUrl: srvImg,
        },
      ];
    setServicesList(next);
    const wasEditing = Boolean(editingSrvId);
    setEditingSrvId(null);
    setSrvName("");
    setSrvSla("");
    setSrvDesc("");
    setSrvImg("");
    await saveStructuredSection(
      "SERVICES_LIST",
      "Daftar Layanan Perusahaan",
      next,
      wasEditing
        ? "Layanan berhasil diperbarui."
        : "Layanan baru berhasil ditambahkan.",
    );
  };

  const resetPortfolioForm = () => {
    setEditingPortId(null);
    setPortTitle("");
    setPortCategory("Outdoor Media");
    setPortSectorLabel("");
    setPortSpecBadge("");
    setPortClient("");
    setPortLocation("");
    setPortDesc("");
    setPortImageUrl("");
    setPortIsFeatured(false);
    setPortDisplayOrder("0");
    setPortCompletedAt("");
  };

  const handleStartEditPortfolio = (p: PortfolioProjectDto) => {
    setEditingPortId(p.id);
    setPortTitle(p.title);
    setPortCategory(p.category?.trim() || "Outdoor Media");
    setPortSectorLabel(p.sectorLabel ?? "");
    setPortSpecBadge(p.specBadge ?? "");
    setPortClient(p.clientName ?? "");
    setPortLocation(p.location ?? "");
    setPortDesc(p.description);
    setPortImageUrl(p.imageUrl);
    setPortIsFeatured(Boolean(p.isFeatured));
    setPortDisplayOrder(String(p.displayOrder ?? 0));
    setPortCompletedAt(p.completedAt ? p.completedAt.slice(0, 10) : "");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleCreatePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portImageUrl.trim()) {
      setError("Unggah foto atau masukkan URL gambar proyek terlebih dahulu.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const parsedOrder = Number(portDisplayOrder);
      const payload = {
        title: portTitle.trim(),
        category: portCategory.trim() || "Outdoor Media",
        sectorLabel: portSectorLabel.trim() || undefined,
        specBadge: portSpecBadge.trim() || undefined,
        clientName: portClient.trim() || undefined,
        location: portLocation.trim() || undefined,
        description: portDesc.trim(),
        imageUrl: portImageUrl.trim(),
        isFeatured: portIsFeatured,
        displayOrder: Number.isFinite(parsedOrder) ? parsedOrder : 0,
        completedAt: portCompletedAt ? `${portCompletedAt}T00:00:00.000Z` : undefined,
      };

      if (editingPortId) {
        await updateCmsPortfolio(editingPortId, payload);
        setFeedback(`Proyek portofolio "${payload.title}" berhasil diperbarui.`);
      } else {
        await createCmsPortfolio(payload);
        setFeedback("Proyek portofolio baru ditambahkan.");
      }

      resetPortfolioForm();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan portofolio.",
      );
    } finally {
      setSaving(false);
    }
  };

  const filledCoreCount = useMemo(() => {
    const keys = ["HERO", "ABOUT", "SERVICES", "CONTACT"];
    let count = keys.filter((k) => {
      const found = sections.find((s) => s.sectionKey === k);
      return Boolean(found?.title && (found?.body || found?.subtitle));
    }).length;
    if (portfolios.length > 0) count += 1;
    if (company.companyName) count += 1;
    return count;
  }, [sections, portfolios.length, company.companyName]);

  const contentHealthPct = Math.round((filledCoreCount / 6) * 100);
  const lastUpdatedText = useMemo(() => {
    if (sections.length === 0) return "Belum ada publikasi";
    const latest = [...sections].sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )[0];
    return new Date(latest.updatedAt).toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }, [sections]);

  const isSectionFormActive =
    activeNav === "homepage" ||
    activeNav === "about" ||
    activeNav === "services" ||
    activeNav === "contact";

  const activeMeta = isSectionFormActive
    ? NAV_TO_SECTION_KEY[activeNav]
    : null;

  return (
    <div className="space-y-5">
      {/* Top Header matching Figma Screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-md bg-[#fff4ef] px-2 py-0.5 font-mono font-bold text-[#f25f22]">
              PUBLIC WEBSITE
            </span>
            <span className="text-[#555d68]">
              Last published:{" "}
              <strong className="text-[#141c27]">{lastUpdatedText}</strong>
            </span>
          </div>
          <h1 className="mt-1 text-xl font-extrabold tracking-tight text-[#141c27] sm:text-2xl">
            Company Profile CMS
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-white px-3.5 py-2 text-xs font-semibold text-[#141c27] hover:border-[#f25f22] hover:text-[#f25f22]"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Preview</span>
          </Link>
          {isSectionFormActive && (
            <VisitigaButton
              type="button"
              size="sm"
              disabled={saving || uploading}
              onClick={() => void handlePublishCurrentSection()}
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Menyimpan..." : "Publish Changes"}</span>
            </VisitigaButton>
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* 2-Column Layout matching Figma Screenshot (Left 4 cols + Right 8 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: WEBSITE SECTIONS + SEO & CONTENT HEALTH */}
        <div className="space-y-5 lg:col-span-4">
          <div className={`${cardClass} space-y-1.5 p-3.5`}>
            <p className="px-2.5 py-1 font-mono text-[10px] font-bold tracking-wider text-[#64748b] uppercase">
              WEBSITE SECTIONS
            </p>
            {(
              [
                {
                  id: "homepage",
                  label: "Homepage Content",
                  icon: Home,
                  ready: Boolean(
                    sections.find((s) => s.sectionKey === "HERO")?.title,
                  ),
                },
                {
                  id: "about",
                  label: "About Company",
                  icon: Building2,
                  ready: Boolean(
                    sections.find((s) => s.sectionKey === "ABOUT")?.title,
                  ),
                },
                {
                  id: "services",
                  label: "Services / Solutions",
                  icon: Layers,
                  ready: Boolean(
                    sections.find((s) => s.sectionKey === "SERVICES")?.title,
                  ),
                },
                {
                  id: "portfolio",
                  label: "Portfolio Projects",
                  icon: Images,
                  ready: portfolios.length > 0,
                },
                {
                  id: "contact",
                  label: "Contact Information",
                  icon: Phone,
                  ready: Boolean(
                    sections.find((s) => s.sectionKey === "CONTACT")?.title,
                  ),
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${active
                    ? "bg-[#fff4ef] text-[#f25f22]"
                    : "text-[#555d68] hover:bg-[#f8f9ff] hover:text-[#141c27]"
                    }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? "text-[#f25f22]" : "text-slate-400"
                        }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full ${item.ready ? "bg-emerald-500" : "bg-amber-400"
                      }`}
                  />
                </button>
              );
            })}
          </div>

          {/* SEO & Content Health Ring */}
          <div className={`${cardClass} space-y-3`}>
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-[#141c27]">
                SEO & Content Health
              </h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                {contentHealthPct >= 80 ? "Optimal" : "Perlu Lengkapi"}
              </span>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 border-[#f25f22] bg-[#fff4ef] font-mono text-sm font-extrabold text-[#141c27]">
                {contentHealthPct}%
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[#141c27]">
                  {contentHealthPct >= 80
                    ? "Semua field utama terisi"
                    : "Lengkapi konten halaman"}
                </p>
                <p className="text-[11px] leading-relaxed text-[#555d68]">
                  {filledCoreCount} dari 6 bagian website publik telah
                  terverifikasi dan siap tayang.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (8 Cols) */}
        <div className="space-y-5 lg:col-span-8">
          {/* SECTION EDITOR CARD (Homepage, About, Services, Contact) */}
          {isSectionFormActive && activeMeta && (
            <form
              onSubmit={handlePublishCurrentSection}
              className={`${cardClass} space-y-4`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div>
                  <span className="font-mono text-[10px] font-bold text-[#f25f22]">
                    {activeMeta.code}
                  </span>
                  <h2 className="text-base font-extrabold text-[#141c27]">
                    {activeMeta.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setPublishedMap((prev) => ({
                      ...prev,
                      [activeMeta.key]: !prev[activeMeta.key],
                    }))
                  }
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#e4e7ec] bg-[#fafbfd] px-3 py-1.5 text-xs font-semibold"
                >
                  <span className="text-[#555d68]">Publish Status:</span>
                  <span
                    className={`flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${publishedMap[activeMeta.key] !== false
                      ? "justify-end bg-emerald-600"
                      : "justify-start bg-slate-300"
                      }`}
                  >
                    <span className="h-4 w-4 rounded-full bg-white shadow-xs" />
                  </span>
                  <span
                    className={
                      publishedMap[activeMeta.key] !== false
                        ? "text-emerald-700"
                        : "text-slate-500"
                    }
                  >
                    {publishedMap[activeMeta.key] !== false
                      ? "Published"
                      : "Draft"}
                  </span>
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Title *
                  </label>
                  <input
                    required
                    type="text"
                    value={secTitle}
                    onChange={(e) => setSecTitle(e.target.value)}
                    placeholder="Judul utama yang tampil di halaman publik..."
                    className={inputClass}
                  />
                  <p className="mt-1 text-[10.5px] text-[#555d68]">
                    Ditampilkan sebagai headline utama pada halaman publik.
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Subtitle / Order
                  </label>
                  <input
                    type="text"
                    value={secSubtitle}
                    onChange={(e) => setSecSubtitle(e.target.value)}
                    placeholder="1"
                    className={inputClass}
                  />
                  <p className="mt-1 text-[10.5px] text-[#555d68]">
                    Subjudul / urutan tampil.
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <label className="font-semibold text-[#141c27]">
                    Body Text *
                  </label>
                  <span className="font-mono text-[10.5px] text-[#555d68]">
                    {secBody.length} / 1000 characters
                  </span>
                </div>
                <div className="overflow-hidden rounded-xl border border-[#e4e7ec] bg-[#fafbfd]">
                  <div className="flex items-center gap-1 border-b border-[#e4e7ec] bg-white px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => applyBodyFormat("bold")}
                      title="Bold"
                      className="cursor-pointer rounded p-1.5 text-[#555d68] hover:bg-slate-100 hover:text-[#141c27]"
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBodyFormat("italic")}
                      title="Italic"
                      className="cursor-pointer rounded p-1.5 text-[#555d68] hover:bg-slate-100 hover:text-[#141c27]"
                    >
                      <Italic className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBodyFormat("list")}
                      title="List"
                      className="cursor-pointer rounded p-1.5 text-[#555d68] hover:bg-slate-100 hover:text-[#141c27]"
                    >
                      <List className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyBodyFormat("link")}
                      title="Link"
                      className="cursor-pointer rounded p-1.5 text-[#555d68] hover:bg-slate-100 hover:text-[#141c27]"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    maxLength={1000}
                    value={secBody}
                    onChange={(e) => setSecBody(e.target.value)}
                    placeholder="Tulis deskripsi konten untuk bagian ini..."
                    className="w-full bg-transparent p-3 text-xs leading-relaxed text-[#141c27] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Featured Section Image with Preview Lightbox */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#141c27]">
                  Featured Section Image
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#d0d7e2] bg-[#f8f9ff] p-5 text-center transition-colors hover:border-[#f25f22]">
                    <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#fff4ef] text-[#f25f22]">
                      <Upload className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-bold text-[#141c27]">
                      Click to upload or drag and drop
                    </span>
                    <span className="mt-0.5 text-[10.5px] text-[#555d68]">
                      JPG atau PNG (maks. 5MB)
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png"
                      onChange={(e) =>
                        void handleUpload(e.target.files?.[0], setSecMediaUrl)
                      }
                      className="hidden"
                    />
                  </label>

                  <div className="overflow-hidden rounded-xl border border-[#e4e7ec] bg-[#fafbfd]">
                    {secMediaUrl ? (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImage({
                              url: secMediaUrl,
                              label: `${activeMeta.title} — Featured Image`,
                            })
                          }
                          className="group relative block w-full cursor-pointer"
                        >
                          <img
                            src={
                              resolveBackendMediaUrl(secMediaUrl) ?? secMediaUrl
                            }
                            alt="Preview section"
                            className="h-36 w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#141c27]">
                              <ZoomIn className="h-3.5 w-3.5 text-[#f25f22]" />
                              <span>Preview Gambar</span>
                            </span>
                          </span>
                        </button>
                        <div className="flex items-center justify-between px-3 py-2 text-[11px]">
                          <span className="truncate font-mono text-[#555d68]">
                            {secMediaUrl.split("/").pop()}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewImage({
                                  url: secMediaUrl,
                                  label: `${activeMeta.title} — Featured Image`,
                                })
                              }
                              className="cursor-pointer font-semibold text-[#f25f22] hover:underline"
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => setSecMediaUrl("")}
                              className="cursor-pointer text-slate-400 hover:text-red-600"
                              title="Hapus gambar"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-36 items-center justify-center text-xs text-slate-400">
                        Belum ada gambar dipilih
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* CONTEXTUAL SUB-MODULES PER SECTION */}
          {activeNav === "homepage" && (
            <>
              {/* Hero Carousel Manager */}
              <div className={`${cardClass} space-y-5`}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f2f6] pb-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[#141c27]">
                        Hero Carousel Manager ({slides.length} Slide)
                      </h3>
                      <span className="rounded-full bg-[#fff4ef] px-2.5 py-0.5 text-[10px] font-bold text-[#f25f22]">
                        {slides.filter((s) => s.active !== false).length} Aktif
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-[#555d68]">
                      Atur urutan slide, gambar banner, teks headline, tombol
                      CTA, serta perilaku autoplay carousel halaman utama.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleResetDefaultSlides()}
                    disabled={saving}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e4e7ec] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#141c27] transition-colors hover:bg-[#f8f9ff]"
                  >
                    <RefreshCw className="h-3 w-3 text-[#f25f22]" />
                    <span>Muat 4 Slide Default</span>
                  </button>
                </div>

                {/* Carousel Playback & Behavior Settings */}
                <div className="rounded-xl border border-[#e4e7ec] bg-[#f8f9ff] p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="h-4 w-4 text-[#f25f22]" />
                      <span className="text-xs font-bold text-[#141c27]">
                        Pengaturan Pemutaran Carousel
                      </span>
                    </div>
                    <VisitigaButton
                      type="button"
                      size="sm"
                      onClick={() => void handleSaveCarouselConfig()}
                      disabled={saving}
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Simpan Pengaturan</span>
                    </VisitigaButton>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <button
                      type="button"
                      onClick={() =>
                        setCarouselConfig((prev) => ({
                          ...prev,
                          autoplay: !prev.autoplay,
                        }))
                      }
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-[#e4e7ec] bg-white px-3 py-2 text-left"
                    >
                      <div>
                        <p className="text-[11px] font-bold text-[#141c27]">
                          Autoplay
                        </p>
                        <p className="text-[10px] text-[#555d68]">
                          Putar otomatis
                        </p>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${carouselConfig.autoplay
                          ? "bg-emerald-600"
                          : "bg-slate-300"
                          }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${carouselConfig.autoplay
                            ? "translate-x-4.5"
                            : "translate-x-1"
                            }`}
                        />
                      </span>
                    </button>

                    <div className="rounded-xl border border-[#e4e7ec] bg-white px-3 py-2">
                      <label className="block text-[11px] font-bold text-[#141c27]">
                        Durasi Slide ({carouselConfig.intervalSeconds} detik)
                      </label>
                      <input
                        type="range"
                        min={3}
                        max={15}
                        step={1}
                        value={carouselConfig.intervalSeconds}
                        onChange={(e) =>
                          setCarouselConfig((prev) => ({
                            ...prev,
                            intervalSeconds: Number(e.target.value),
                          }))
                        }
                        className="mt-1.5 h-1.5 w-full cursor-pointer accent-[#f25f22]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setCarouselConfig((prev) => ({
                          ...prev,
                          showIndicators: !prev.showIndicators,
                        }))
                      }
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-[#e4e7ec] bg-white px-3 py-2 text-left"
                    >
                      <div>
                        <p className="text-[11px] font-bold text-[#141c27]">
                          Indikator Bar
                        </p>
                        <p className="text-[10px] text-[#555d68]">
                          Progress bawah
                        </p>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${carouselConfig.showIndicators
                          ? "bg-emerald-600"
                          : "bg-slate-300"
                          }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${carouselConfig.showIndicators
                            ? "translate-x-4.5"
                            : "translate-x-1"
                            }`}
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setCarouselConfig((prev) => ({
                          ...prev,
                          showArrows: !prev.showArrows,
                        }))
                      }
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-[#e4e7ec] bg-white px-3 py-2 text-left"
                    >
                      <div>
                        <p className="text-[11px] font-bold text-[#141c27]">
                          Panah Prev/Next
                        </p>
                        <p className="text-[10px] text-[#555d68]">
                          Navigasi kiri-kanan
                        </p>
                      </div>
                      <span
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${carouselConfig.showArrows
                          ? "bg-emerald-600"
                          : "bg-slate-300"
                          }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${carouselConfig.showArrows
                            ? "translate-x-4.5"
                            : "translate-x-1"
                            }`}
                        />
                      </span>
                    </button>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-[#555d68]">
                      Efek Transisi:
                    </span>
                    {(
                      [
                        {
                          value: "kenburns",
                          label: "Fade + Ken Burns Zoom",
                        },
                        { value: "fade", label: "Smooth Fade Only" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          setCarouselConfig((prev) => ({
                            ...prev,
                            transitionStyle: opt.value,
                          }))
                        }
                        className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${carouselConfig.transitionStyle === opt.value
                          ? "border-[#f25f22] bg-[#fff4ef] text-[#f25f22]"
                          : "border-[#e4e7ec] bg-white text-[#555d68] hover:bg-slate-50"
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Mini-Preview Carousel */}
                {slides.length > 0 && (() => {
                  const previewSlide =
                    slides[previewSlideIdx % slides.length] ?? slides[0];
                  return (
                    <div className="overflow-hidden rounded-xl border border-[#e4e7ec] bg-[#0f172a]">
                      <div className="flex items-center justify-between border-b border-white/10 bg-[#141c27] px-3.5 py-2 text-[11px] text-white/80">
                        <span className="font-semibold">
                          Live Preview Carousel — Slide{" "}
                          {(previewSlideIdx % slides.length) + 1} dari{" "}
                          {slides.length}
                          {previewSlide.active === false && (
                            <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                              Disembunyikan di Publik
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url: previewSlide.imageUrl,
                                label: `${previewSlide.headlineTop} ${previewSlide.headlineBottom}`,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-white/20"
                          >
                            <ZoomIn className="h-3 w-3" />
                            <span>Perbesar</span>
                          </button>
                        </div>
                      </div>
                      <div className="relative h-52 w-full overflow-hidden">
                        <img
                          src={
                            resolveBackendMediaUrl(previewSlide.imageUrl) ??
                            previewSlide.imageUrl
                          }
                          alt={previewSlide.headlineTop}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/30" />

                        {carouselConfig.showArrows && slides.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewSlideIdx(
                                  (prev) =>
                                    (prev - 1 + slides.length) % slides.length,
                                )
                              }
                              className="absolute top-1/2 left-3 z-10 -translate-y-1/2 cursor-pointer rounded-full bg-black/45 p-1.5 text-white hover:bg-[#f25f22]"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewSlideIdx(
                                  (prev) => (prev + 1) % slides.length,
                                )
                              }
                              className="absolute top-1/2 right-3 z-10 -translate-y-1/2 cursor-pointer rounded-full bg-black/45 p-1.5 text-white hover:bg-[#f25f22]"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                          </>
                        )}

                        <div className="absolute inset-0 flex flex-col items-center justify-center px-10 text-center">
                          <p className="text-base font-extrabold leading-tight uppercase text-white sm:text-lg">
                            {previewSlide.headlineTop}
                            <br />
                            {previewSlide.headlineBottom}
                          </p>
                          {previewSlide.subtitle && (
                            <p className="mt-1 max-w-md line-clamp-2 text-[11px] text-white/85">
                              {previewSlide.subtitle}
                            </p>
                          )}
                          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                            <span className="rounded-full bg-[#f25f22] px-3 py-1 text-[10px] font-bold uppercase text-white">
                              {previewSlide.ctaLabel || "DISCOVER OUR SERVICES"}
                            </span>
                            {previewSlide.secondaryCtaLabel && (
                              <span className="rounded-full border border-white/35 bg-white/15 px-3 py-1 text-[10px] font-bold uppercase text-white">
                                {previewSlide.secondaryCtaLabel}
                              </span>
                            )}
                          </div>
                        </div>

                        {carouselConfig.showIndicators && (
                          <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-1.5">
                            {slides.map((sl, i) => (
                              <button
                                key={sl.id}
                                type="button"
                                onClick={() => setPreviewSlideIdx(i)}
                                className={`h-1 cursor-pointer rounded-full transition-all ${i === previewSlideIdx % slides.length
                                  ? "w-8 bg-[#f25f22]"
                                  : "w-4 bg-white/40 hover:bg-white/70"
                                  }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Detailed Add / Edit Slide Form */}
                <form
                  onSubmit={handleSaveSlide}
                  className="space-y-3 rounded-xl border border-[#e4e7ec] bg-[#f8f9ff] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#141c27]">
                      {editingSlideId
                        ? "Edit Detail Slide Carousel"
                        : "Tambah Slide Carousel Baru"}
                    </span>
                    {editingSlideId && (
                      <button
                        type="button"
                        onClick={resetSlideForm}
                        className="cursor-pointer text-[11px] font-semibold text-[#555d68] hover:text-[#141c27]"
                      >
                        Batal Edit
                      </button>
                    )}
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#555d68]">
                        Badge / Eyebrow Slide
                      </label>
                      <input
                        type="text"
                        value={newSlideBadge}
                        onChange={(e) => setNewSlideBadge(e.target.value)}
                        placeholder="Contoh: OUTDOOR LED P4"
                        className={inputClass}
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        onClick={() => setNewSlideActive((v) => !v)}
                        className={`flex h-9.5 w-full cursor-pointer items-center justify-between rounded-[10px] border px-3 text-xs font-semibold ${newSlideActive
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-[#e4e7ec] bg-white text-slate-500"
                          }`}
                      >
                        <span>Status Slide: {newSlideActive ? "Aktif Tampil" : "Disembunyikan"}</span>
                        {newSlideActive ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#555d68]">
                        Judul Baris Atas *
                      </label>
                      <input
                        required
                        type="text"
                        value={newSlideTop}
                        onChange={(e) => setNewSlideTop(e.target.value)}
                        placeholder="JASA SERVIS VIDEOTRON"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#555d68]">
                        Judul Baris Bawah *
                      </label>
                      <input
                        required
                        type="text"
                        value={newSlideBottom}
                        onChange={(e) => setNewSlideBottom(e.target.value)}
                        placeholder="VIDEOWALL & PROJECTOR"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold text-[#555d68]">
                        Subjudul / Deskripsi Singkat Slide (Opsional)
                      </label>
                      <input
                        type="text"
                        value={newSlideSubtitle}
                        onChange={(e) => setNewSlideSubtitle(e.target.value)}
                        placeholder="Penjelasan singkat di bawah judul utama..."
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#555d68]">
                        Teks Tombol CTA Utama
                      </label>
                      <input
                        type="text"
                        value={newSlideCtaLabel}
                        onChange={(e) => setNewSlideCtaLabel(e.target.value)}
                        placeholder="DISCOVER OUR SERVICES"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#555d68]">
                        Link Tujuan CTA Utama
                      </label>
                      <input
                        type="text"
                        value={newSlideCtaHref}
                        onChange={(e) => setNewSlideCtaHref(e.target.value)}
                        placeholder="/our-services"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#555d68]">
                        Teks Tombol Sekunder (Opsional)
                      </label>
                      <input
                        type="text"
                        value={newSlideSecondaryLabel}
                        onChange={(e) =>
                          setNewSlideSecondaryLabel(e.target.value)
                        }
                        placeholder="Contoh: HUBUNGI KAMI"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-[#555d68]">
                        Link Tombol Sekunder
                      </label>
                      <input
                        type="text"
                        value={newSlideSecondaryHref}
                        onChange={(e) =>
                          setNewSlideSecondaryHref(e.target.value)
                        }
                        placeholder="/contact"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Slide Image Upload + Media Picker */}
                  <div className="space-y-2 rounded-xl border border-[#e4e7ec] bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#141c27]">
                        Gambar Banner Slide *
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowSlideMediaPicker((v) => !v)}
                        className="cursor-pointer text-[11px] font-semibold text-[#f25f22] hover:underline"
                      >
                        {showSlideMediaPicker
                          ? "Tutup Pilihan Galeri"
                          : "Pilih dari Media Assets"}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png"
                        onChange={(e) =>
                          void handleUpload(e.target.files?.[0], setNewSlideImg)
                        }
                        className="h-9 flex-1 text-xs text-[#555d68] file:mr-2 file:rounded-lg file:border-0 file:bg-[#fff4ef] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#f25f22]"
                      />
                      {newSlideImg && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImage({
                              url: newSlideImg,
                              label: newSlideTop || "Preview Gambar Slide",
                            })
                          }
                          className="group relative h-12 w-20 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#e4e7ec]"
                        >
                          <img
                            src={
                              resolveBackendMediaUrl(newSlideImg) ?? newSlideImg
                            }
                            alt="Selected slide"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                            <ZoomIn className="h-3.5 w-3.5 text-white" />
                          </span>
                        </button>
                      )}
                    </div>

                    {showSlideMediaPicker && (
                      <div className="grid grid-cols-3 gap-2 pt-2 sm:grid-cols-6">
                        {[
                          ...DEFAULT_HERO_SLIDES.map((d, i) => ({
                            url: d.image,
                            label: `Banner ${i + 1}`,
                          })),
                          ...portfolios
                            .filter((p) => Boolean(p.imageUrl))
                            .map((p) => ({
                              url: p.imageUrl,
                              label: p.title,
                            })),
                        ]
                          .slice(0, 12)
                          .map((asset) => (
                            <button
                              key={`${asset.url}-${asset.label}`}
                              type="button"
                              onClick={() => {
                                setNewSlideImg(asset.url);
                                setShowSlideMediaPicker(false);
                              }}
                              className={`group overflow-hidden rounded-lg border text-left transition-all ${newSlideImg === asset.url
                                ? "border-[#f25f22] ring-2 ring-[#f25f22]/30"
                                : "border-[#e4e7ec] hover:border-[#f25f22]/60"
                                }`}
                            >
                              <img
                                src={
                                  resolveBackendMediaUrl(asset.url) ?? asset.url
                                }
                                alt={asset.label}
                                className="h-12 w-full object-cover"
                              />
                              <p className="truncate px-1.5 py-0.5 text-[9.5px] font-medium text-[#555d68]">
                                {asset.label}
                              </p>
                            </button>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <VisitigaButton
                      type="submit"
                      size="sm"
                      disabled={saving || uploading}
                    >
                      {editingSlideId ? (
                        <Save className="h-3.5 w-3.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {editingSlideId
                          ? "Simpan Perubahan Slide"
                          : "Tambah Slide Carousel"}
                      </span>
                    </VisitigaButton>
                  </div>
                </form>

                {/* Ordered Slide List */}
                {slides.length > 0 && (
                  <div className="space-y-2.5">
                    {slides.map((s, idx) => (
                      <div
                        key={s.id}
                        className={`flex flex-col gap-3 rounded-xl border p-3 transition-colors sm:flex-row sm:items-center ${s.active === false
                          ? "border-slate-200 bg-slate-50/70 opacity-75"
                          : "border-[#e4e7ec] bg-[#fafbfd]"
                          }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImage({
                              url: s.imageUrl,
                              label: `${s.headlineTop} ${s.headlineBottom}`,
                            })
                          }
                          className="group relative h-20 w-full shrink-0 cursor-pointer overflow-hidden rounded-lg sm:w-32"
                        >
                          <img
                            src={
                              resolveBackendMediaUrl(s.imageUrl) ?? s.imageUrl
                            }
                            alt={s.headlineTop}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute top-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                            #{idx + 1}
                          </span>
                          <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                            <ZoomIn className="h-4 w-4 text-white" />
                          </span>
                        </button>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {s.badge && (
                              <span className="rounded bg-[#fff4ef] px-2 py-0.5 font-mono text-[10px] font-bold text-[#f25f22]">
                                {s.badge}
                              </span>
                            )}
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-semibold ${s.active === false
                                ? "bg-slate-200 text-slate-600"
                                : "bg-emerald-50 text-emerald-700"
                                }`}
                            >
                              {s.active === false ? "Disembunyikan" : "Aktif"}
                            </span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] text-[#555d68]">
                              CTA: {s.ctaLabel || "DISCOVER OUR SERVICES"}
                            </span>
                          </div>
                          <p className="truncate text-xs font-bold text-[#141c27]">
                            {s.headlineTop} — {s.headlineBottom}
                          </p>
                          {s.subtitle && (
                            <p className="truncate text-[11px] text-[#555d68]">
                              {s.subtitle}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleMoveSlide(idx, -1)}
                            disabled={idx === 0 || saving}
                            title="Geser ke atas"
                            className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white p-1.5 text-[#555d68] hover:bg-slate-50 disabled:opacity-40"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleMoveSlide(idx, 1)}
                            disabled={idx === slides.length - 1 || saving}
                            title="Geser ke bawah"
                            className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white p-1.5 text-[#555d68] hover:bg-slate-50 disabled:opacity-40"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleSlideActive(s.id)}
                            title={
                              s.active === false
                                ? "Tampilkan slide"
                                : "Sembunyikan slide"
                            }
                            className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white p-1.5 text-[#555d68] hover:bg-slate-50"
                          >
                            {s.active === false ? (
                              <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                            ) : (
                              <Eye className="h-3.5 w-3.5 text-emerald-600" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditSlide(s)}
                            title="Edit slide"
                            className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white p-1.5 text-[#141c27] hover:bg-[#fff4ef] hover:text-[#f25f22]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDuplicateSlide(s)}
                            title="Duplikasi slide"
                            className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-white p-1.5 text-[#555d68] hover:bg-slate-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = slides.filter((x) => x.id !== s.id);
                              setSlides(next);
                              if (editingSlideId === s.id) resetSlideForm();
                              void saveStructuredSection(
                                "HERO_SLIDES",
                                "Banner & Slider Beranda",
                                next,
                                "Slide carousel dihapus.",
                              );
                            }}
                            title="Hapus slide"
                            className="cursor-pointer rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Visibilitas Bagian Halaman */}
              <div className={`${cardClass} space-y-3`}>
                <h3 className="text-sm font-bold text-[#141c27]">
                  Visibilitas Bagian Halaman Publik
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {VISIBILITY_LABELS.map((item) => {
                    const isVisible = visibility[item.key] !== false;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => void handleToggleVisibility(item.key)}
                        className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-semibold ${isVisible
                          ? "border-emerald-200 bg-emerald-50/50 text-[#141c27]"
                          : "border-[#e4e7ec] bg-slate-50 text-slate-400"
                          }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {isVisible ? (
                          <Eye className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeNav === "about" && (
            <>
              <form
                onSubmit={handleSaveCompany}
                className={`${cardClass} space-y-3.5`}
              >
                <h3 className="text-sm font-bold text-[#141c27]">
                  Identitas, Logo, Visi-Misi & Sejarah Perusahaan
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    required
                    type="text"
                    value={company.companyName}
                    onChange={(e) =>
                      setCompany({ ...company, companyName: e.target.value })
                    }
                    placeholder="Nama Perusahaan *"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={company.tagline}
                    onChange={(e) =>
                      setCompany({ ...company, tagline: e.target.value })
                    }
                    placeholder="Tagline"
                    className={inputClass}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewImage({
                        url: company.logoUrl,
                        label: "Logo Perusahaan",
                      })
                    }
                    className="cursor-pointer rounded-lg border border-[#e4e7ec] bg-slate-50 p-1.5"
                  >
                    <img
                      src={
                        resolveBackendMediaUrl(company.logoUrl) ??
                        company.logoUrl
                      }
                      alt="Logo"
                      className="h-9 w-auto object-contain"
                    />
                  </button>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) =>
                      void handleUpload(e.target.files?.[0], (url) =>
                        setCompany((prev) => ({ ...prev, logoUrl: url })),
                      )
                    }
                    className="text-xs text-[#555d68] file:mr-2 file:rounded-lg file:border-0 file:bg-[#fff4ef] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#f25f22]"
                  />
                </div>
                <textarea
                  rows={2}
                  value={company.vision}
                  onChange={(e) =>
                    setCompany({ ...company, vision: e.target.value })
                  }
                  placeholder="Visi Perusahaan"
                  className={textareaClass}
                />
                <textarea
                  rows={2}
                  value={company.mission}
                  onChange={(e) =>
                    setCompany({ ...company, mission: e.target.value })
                  }
                  placeholder="Misi Perusahaan"
                  className={textareaClass}
                />
                <textarea
                  rows={2}
                  value={company.history}
                  onChange={(e) =>
                    setCompany({ ...company, history: e.target.value })
                  }
                  placeholder="Sejarah Singkat Perusahaan"
                  className={textareaClass}
                />
                <VisitigaButton type="submit" size="sm" disabled={saving}>
                  <Save className="h-3.5 w-3.5" />
                  <span>Simpan Identitas Perusahaan</span>
                </VisitigaButton>
              </form>

              <div className="grid gap-5 sm:grid-cols-2">
                <div className={`${cardClass} space-y-3`}>
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#141c27]">
                    <Users className="h-4 w-4 text-[#f25f22]" />
                    <span>Tim ({team.length})</span>
                  </h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const next = [
                        ...team,
                        {
                          id: uid(),
                          name: teamName.trim(),
                          role: teamRole.trim(),
                          division: teamDiv.trim(),
                          photoUrl: teamPhoto,
                        },
                      ];
                      setTeam(next);
                      setTeamName("");
                      setTeamRole("");
                      setTeamDiv("");
                      setTeamPhoto("");
                      await saveStructuredSection(
                        "TEAM_MEMBERS",
                        "Tim Profesional",
                        next,
                        "Anggota tim ditambahkan.",
                      );
                    }}
                    className="space-y-2"
                  >
                    <input
                      required
                      type="text"
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="Nama lengkap *"
                      className={inputClass}
                    />
                    <input
                      required
                      type="text"
                      value={teamRole}
                      onChange={(e) => setTeamRole(e.target.value)}
                      placeholder="Jabatan *"
                      className={inputClass}
                    />
                    <VisitigaButton type="submit" size="sm" className="w-full">
                      Tambah Anggota
                    </VisitigaButton>
                  </form>
                  <div className="space-y-1.5">
                    {team.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-lg bg-[#f8f9ff] px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-bold">{m.name}</p>
                          <p className="text-[11px] text-[#555d68]">{m.role}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = team.filter((x) => x.id !== m.id);
                            setTeam(next);
                            void saveStructuredSection(
                              "TEAM_MEMBERS",
                              "Tim Profesional",
                              next,
                              "Anggota tim dihapus.",
                            );
                          }}
                          className="cursor-pointer text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`${cardClass} space-y-3`}>
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#141c27]">
                    <MessageSquareQuote className="h-4 w-4 text-[#f25f22]" />
                    <span>Testimoni Klien ({testimonials.length})</span>
                  </h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const next = [
                        ...testimonials,
                        {
                          id: uid(),
                          clientName: testiClient.trim(),
                          company: testiCompany.trim(),
                          project: testiProject.trim(),
                          quote: testiQuote.trim(),
                        },
                      ];
                      setTestimonials(next);
                      setTestiClient("");
                      setTestiCompany("");
                      setTestiProject("");
                      setTestiQuote("");
                      await saveStructuredSection(
                        "TESTIMONIALS",
                        "Testimoni Klien",
                        next,
                        "Testimoni klien ditambahkan.",
                      );
                    }}
                    className="space-y-2"
                  >
                    <input
                      required
                      type="text"
                      value={testiClient}
                      onChange={(e) => setTestiClient(e.target.value)}
                      placeholder="Nama Klien *"
                      className={inputClass}
                    />
                    <input
                      required
                      type="text"
                      value={testiCompany}
                      onChange={(e) => setTestiCompany(e.target.value)}
                      placeholder="Perusahaan *"
                      className={inputClass}
                    />
                    <textarea
                      required
                      rows={2}
                      value={testiQuote}
                      onChange={(e) => setTestiQuote(e.target.value)}
                      placeholder="Kutipan testimoni *"
                      className={textareaClass}
                    />
                    <VisitigaButton type="submit" size="sm" className="w-full">
                      Tambah Testimoni
                    </VisitigaButton>
                  </form>
                  <div className="space-y-1.5">
                    {testimonials.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-start justify-between gap-2 rounded-lg bg-[#f8f9ff] px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-bold">
                            {t.clientName} · {t.company}
                          </p>
                          <p className="italic text-[#555d68]">
                            &ldquo;{t.quote}&rdquo;
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = testimonials.filter(
                              (x) => x.id !== t.id,
                            );
                            setTestimonials(next);
                            void saveStructuredSection(
                              "TESTIMONIALS",
                              "Testimoni Klien",
                              next,
                              "Testimoni dihapus.",
                            );
                          }}
                          className="cursor-pointer text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {activeNav === "services" && (
            <div className="grid gap-5 sm:grid-cols-2">
              {/* Katalog Produk */}
              <div className={`${cardClass} space-y-3`}>
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#141c27]">
                    <Package className="h-4 w-4 text-[#f25f22]" />
                    <span>Katalog Produk ({products.length})</span>
                  </h3>
                  {editingProdId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProdId(null);
                        setProdName("");
                        setProdSpecs("");
                        setProdDesc("");
                        setProdImg("");
                      }}
                      className="cursor-pointer text-[11px] font-semibold text-[#f25f22]"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>
                <form onSubmit={handleAddProduct} className="space-y-2">
                  <input
                    required
                    type="text"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Nama Produk *"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={prodSpecs}
                    onChange={(e) => setProdSpecs(e.target.value)}
                    placeholder="Spesifikasi (contoh: P4 · 6500 Nits)"
                    className={inputClass}
                  />
                  <textarea
                    required
                    rows={2}
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    placeholder="Deskripsi produk *"
                    className={textareaClass}
                  />
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(e) =>
                      void handleUpload(e.target.files?.[0], setProdImg)
                    }
                    className="w-full text-xs text-[#555d68] file:mr-2 file:rounded-lg file:border-0 file:bg-[#fff4ef] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[#f25f22]"
                  />
                  <VisitigaButton type="submit" size="sm" className="w-full">
                    {editingProdId ? "Simpan Perubahan" : "Tambah Produk"}
                  </VisitigaButton>
                </form>

                <div className="space-y-2">
                  {products.map((pr) => (
                    <div
                      key={pr.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#f8f9ff] p-2.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({ url: pr.imageUrl, label: pr.name })
                        }
                        className="flex min-w-0 cursor-pointer items-center gap-2.5 text-left"
                      >
                        <img
                          src={
                            resolveBackendMediaUrl(pr.imageUrl) ?? pr.imageUrl
                          }
                          alt={pr.name}
                          className="h-10 w-12 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#141c27]">
                            {pr.name}
                          </p>
                          <p className="truncate font-mono text-[10px] text-[#555d68]">
                            {pr.specs}
                          </p>
                        </div>
                      </button>
                      <KebabMenu
                        ariaLabel="Aksi produk"
                        items={[
                          {
                            label: "Preview Gambar",
                            icon: ZoomIn,
                            onClick: () =>
                              setPreviewImage({
                                url: pr.imageUrl,
                                label: pr.name,
                              }),
                          },
                          {
                            label: "Edit Produk",
                            icon: Pencil,
                            onClick: () => {
                              setEditingProdId(pr.id);
                              setProdName(pr.name);
                              setProdCat(pr.category);
                              setProdSpecs(pr.specs);
                              setProdDesc(pr.description);
                              setProdImg(pr.imageUrl);
                            },
                          },
                          {
                            label: "Hapus",
                            icon: Trash2,
                            danger: true,
                            onClick: () => {
                              const next = products.filter(
                                (x) => x.id !== pr.id,
                              );
                              setProducts(next);
                              void saveStructuredSection(
                                "PRODUCTS_CATALOG",
                                "Katalog Produk Videotron",
                                next,
                                "Produk dihapus.",
                              );
                            },
                          },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Daftar Layanan */}
              <div className={`${cardClass} space-y-3`}>
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#141c27]">
                    <Wrench className="h-4 w-4 text-[#f25f22]" />
                    <span>Daftar Layanan ({servicesList.length})</span>
                  </h3>
                  {editingSrvId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSrvId(null);
                        setSrvName("");
                        setSrvSla("");
                        setSrvDesc("");
                        setSrvImg("");
                      }}
                      className="cursor-pointer text-[11px] font-semibold text-[#f25f22]"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>
                <form onSubmit={handleAddService} className="space-y-2">
                  <input
                    required
                    type="text"
                    value={srvName}
                    onChange={(e) => setSrvName(e.target.value)}
                    placeholder="Nama Layanan *"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={srvSla}
                    onChange={(e) => setSrvSla(e.target.value)}
                    placeholder="Highlight SLA (contoh: Respon < 2 Jam)"
                    className={inputClass}
                  />
                  <textarea
                    required
                    rows={2}
                    value={srvDesc}
                    onChange={(e) => setSrvDesc(e.target.value)}
                    placeholder="Deskripsi layanan *"
                    className={textareaClass}
                  />
                  <VisitigaButton type="submit" size="sm" className="w-full">
                    {editingSrvId ? "Simpan Perubahan" : "Tambah Layanan"}
                  </VisitigaButton>
                </form>

                <div className="space-y-2">
                  {servicesList.map((sv) => (
                    <div
                      key={sv.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#f8f9ff] p-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#141c27]">
                          {sv.name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-[#f25f22]">
                          {sv.slaHighlight}
                        </p>
                      </div>
                      <KebabMenu
                        ariaLabel="Aksi layanan"
                        items={[
                          {
                            label: "Edit Layanan",
                            icon: Pencil,
                            onClick: () => {
                              setEditingSrvId(sv.id);
                              setSrvName(sv.name);
                              setSrvSla(sv.slaHighlight);
                              setSrvDesc(sv.description);
                              setSrvImg(sv.imageUrl);
                            },
                          },
                          {
                            label: "Hapus",
                            icon: Trash2,
                            danger: true,
                            onClick: () => {
                              const next = servicesList.filter(
                                (x) => x.id !== sv.id,
                              );
                              setServicesList(next);
                              void saveStructuredSection(
                                "SERVICES_LIST",
                                "Daftar Layanan Perusahaan",
                                next,
                                "Layanan dihapus.",
                              );
                            },
                          },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeNav === "portfolio" && (
            <div className="space-y-5">
              {/* FORM PORTOFOLIO PROJECT (Full Width Right Panel) */}
              <form
                onSubmit={handleCreatePortfolio}
                className={`${cardClass} space-y-4`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <span className="font-mono text-[10px] font-bold text-[#f25f22]">
                      PORTFOLIO PROJECTS
                    </span>
                    <h2 className="text-base font-extrabold text-[#141c27]">
                      {editingPortId
                        ? "Edit Proyek Portofolio"
                        : "Tambah Proyek Portofolio"}
                    </h2>
                  </div>
                  {editingPortId && (
                    <button
                      type="button"
                      onClick={resetPortfolioForm}
                      className="cursor-pointer rounded-lg border border-[#e4e7ec] px-3 py-1.5 text-xs font-semibold text-[#555d68] hover:bg-slate-50 hover:text-[#141c27]"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                      Judul Proyek *
                    </label>
                    <input
                      required
                      type="text"
                      value={portTitle}
                      onChange={(e) => setPortTitle(e.target.value)}
                      placeholder="Contoh: The Edge Bali – LED Lighting Indoor & Outdoor"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                      Kategori Proyek *
                    </label>
                    <select
                      value={portCategory}
                      onChange={(e) => setPortCategory(e.target.value)}
                      className={inputClass}
                    >
                      {PORTFOLIO_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                      Label Sektor
                    </label>
                    <input
                      type="text"
                      value={portSectorLabel}
                      onChange={(e) => setPortSectorLabel(e.target.value)}
                      placeholder="Contoh: HOSPITALITY & RESORT"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                      Nama Klien
                    </label>
                    <input
                      type="text"
                      value={portClient}
                      onChange={(e) => setPortClient(e.target.value)}
                      placeholder="Contoh: The Edge Bali"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                      Lokasi Proyek
                    </label>
                    <input
                      type="text"
                      value={portLocation}
                      onChange={(e) => setPortLocation(e.target.value)}
                      placeholder="Contoh: Uluwatu, Bali"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                      Badge Spesifikasi
                    </label>
                    <input
                      type="text"
                      value={portSpecBadge}
                      onChange={(e) => setPortSpecBadge(e.target.value)}
                      placeholder="Contoh: LED P3.9 / Ambient IP65"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                        Urutan Tampil
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={portDisplayOrder}
                        onChange={(e) => setPortDisplayOrder(e.target.value)}
                        placeholder="0"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                        Tanggal Selesai
                      </label>
                      <input
                        type="date"
                        value={portCompletedAt}
                        onChange={(e) => setPortCompletedAt(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#141c27]">
                    Deskripsi Implementasi *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={portDesc}
                    onChange={(e) => setPortDesc(e.target.value)}
                    placeholder="Jelaskan spesifikasi, lingkup instalasi, atau hasil proyek..."
                    className={textareaClass}
                  />
                </div>

                <div className="grid gap-3 rounded-xl border border-[#e4e7ec] bg-[#fafbfd] p-3.5 sm:grid-cols-12 sm:items-center">
                  <div className="space-y-2 sm:col-span-8">
                    <label className="block text-xs font-semibold text-[#141c27]">
                      Gambar Proyek *
                    </label>
                    <input
                      type="text"
                      value={portImageUrl}
                      onChange={(e) => setPortImageUrl(e.target.value)}
                      placeholder="URL gambar (/uploads/... atau /figma/...)"
                      className={inputClass}
                    />
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={(e) =>
                        void handleUpload(e.target.files?.[0], setPortImageUrl)
                      }
                      className="w-full text-xs text-[#555d68] file:mr-2 file:rounded-lg file:border-0 file:bg-[#fff4ef] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#f25f22]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    {portImageUrl ? (
                      <img
                        src={resolveBackendMediaUrl(portImageUrl) ?? portImageUrl}
                        alt="Pratinjau gambar portofolio"
                        className="h-24 w-full rounded-lg object-cover ring-1 ring-slate-200"
                      />
                    ) : (
                      <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-slate-300 text-[11px] text-slate-400">
                        Pratinjau Foto
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#141c27]">
                    <input
                      type="checkbox"
                      checked={portIsFeatured}
                      onChange={(e) => setPortIsFeatured(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#f25f22] focus:ring-[#f25f22]"
                    />
                    <span>Tampilkan di Seksi Unggulan Beranda (Featured)</span>
                  </label>

                  <VisitigaButton
                    type="submit"
                    size="sm"
                    disabled={saving || uploading}
                  >
                    {editingPortId ? (
                      <Save className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {editingPortId ? "Simpan Perubahan" : "Simpan Portofolio"}
                    </span>
                  </VisitigaButton>
                </div>
              </form>

              {/* PREVIEW KONTEN PORTOFOLIO (Di Bawah Form) */}
              <div className={`${cardClass} space-y-4`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#141c27]">
                      Daftar &amp; Preview Konten Portofolio ({portfolios.length})
                    </h3>
                    <p className="text-[11px] text-[#555d68]">
                      Klik gambar untuk preview ukuran penuh atau pilih Edit / Featured / Hapus.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#f8f9ff] p-1.5 ring-1 ring-slate-900/[0.05]">
                    {["ALL", ...PORTFOLIO_CATEGORIES].map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPortFilterCat(cat)}
                        className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          portFilterCat === cat
                            ? "bg-[#f25f22] text-white"
                            : "text-[#555d68] hover:bg-white"
                        }`}
                      >
                        {cat === "ALL"
                          ? `Semua (${portfolios.length})`
                          : `${cat} (${portfolios.filter((p) => (p.category || "Outdoor Media") === cat).length})`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {portfolios
                    .filter(
                      (p) =>
                        portFilterCat === "ALL" ||
                        (p.category || "Outdoor Media") === portFilterCat,
                    )
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-col justify-between overflow-hidden rounded-2xl border border-[#e4e7ec] bg-[#fafbfd]"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url: p.imageUrl,
                                label: p.title,
                              })
                            }
                            className="group relative block w-full cursor-pointer"
                          >
                            <img
                              src={
                                resolveBackendMediaUrl(p.imageUrl) ?? p.imageUrl
                              }
                              alt={p.title}
                              className="h-40 w-full object-cover"
                            />
                            <span className="absolute top-2.5 left-2.5 rounded-full bg-white/90 px-2 py-0.5 font-mono text-[10px] font-bold text-[#141c27]">
                              {p.category || "Outdoor Media"}
                            </span>
                            {p.isFeatured && (
                              <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-amber-100/95 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-600" />
                                Unggulan
                              </span>
                            )}
                            <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity group-hover:opacity-100">
                              <ZoomIn className="h-5 w-5 text-white" />
                            </span>
                          </button>
                          <div className="p-3.5">
                            {p.sectorLabel && (
                              <p className="text-[10px] font-bold tracking-wider uppercase text-[#f25f22]">
                                {p.sectorLabel}
                              </p>
                            )}
                            <p className="mt-0.5 text-xs font-bold text-[#141c27]">
                              {p.title}
                            </p>
                            <p className="mt-1 text-[11px] text-[#555d68]">
                              {p.clientName ?? ""}
                              {p.location ? ` · ${p.location}` : ""}
                            </p>
                            {p.description && (
                              <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#555d68]">
                                {p.description}
                              </p>
                            )}
                            {p.specBadge && (
                              <p className="mt-1.5 font-mono text-[10px] text-[#555d68]">
                                {p.specBadge}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-slate-200/70 bg-white px-3.5 py-2">
                          <span className="font-mono text-[10px] text-slate-400">
                            Urutan #{p.displayOrder ?? 0}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title={
                                p.isFeatured
                                  ? "Hapus dari Beranda"
                                  : "Tampilkan di Beranda"
                              }
                              onClick={async () => {
                                try {
                                  await updateCmsPortfolio(p.id, {
                                    isFeatured: !p.isFeatured,
                                  });
                                  setFeedback(
                                    !p.isFeatured
                                      ? `"${p.title}" ditampilkan di unggulan beranda.`
                                      : `"${p.title}" dilepas dari unggulan beranda.`,
                                  );
                                  await loadData();
                                } catch (err) {
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : "Gagal mengubah status unggulan portofolio.",
                                  );
                                }
                              }}
                              className={`cursor-pointer rounded p-1 transition ${
                                p.isFeatured
                                  ? "text-amber-500 hover:bg-amber-50"
                                  : "text-slate-400 hover:bg-slate-100 hover:text-amber-500"
                              }`}
                            >
                              <Star
                                className={`h-3.5 w-3.5 ${
                                  p.isFeatured ? "fill-amber-400" : ""
                                }`}
                              />
                            </button>
                            <button
                              type="button"
                              title="Edit proyek portofolio"
                              onClick={() => handleStartEditPortfolio(p)}
                              className="cursor-pointer rounded p-1 text-[#555d68] hover:bg-slate-100 hover:text-[#f25f22]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Hapus proyek portofolio"
                              onClick={async () => {
                                if (
                                  !confirm("Hapus proyek portofolio ini?")
                                ) {
                                  return;
                                }
                                try {
                                  await deleteCmsPortfolio(p.id);
                                  if (editingPortId === p.id) {
                                    resetPortfolioForm();
                                  }
                                  setFeedback("Proyek portofolio dihapus.");
                                  await loadData();
                                } catch (err) {
                                  setError(
                                    err instanceof Error
                                      ? err.message
                                      : "Gagal menghapus proyek portofolio.",
                                  );
                                }
                              }}
                              className="cursor-pointer rounded p-1 text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}

          {activeNav === "contact" && (
            <div className="grid gap-5 sm:grid-cols-2">
              <form
                onSubmit={handleSaveCompany}
                className={`${cardClass} space-y-3`}
              >
                <h3 className="text-sm font-bold text-[#141c27]">
                  Alamat, Jam Operasional, WhatsApp & Sosmed
                </h3>
                <input
                  type="text"
                  value={company.operatingHours}
                  onChange={(e) =>
                    setCompany({ ...company, operatingHours: e.target.value })
                  }
                  placeholder="Jam Operasional"
                  className={inputClass}
                />
                <textarea
                  rows={2}
                  value={company.address}
                  onChange={(e) =>
                    setCompany({ ...company, address: e.target.value })
                  }
                  placeholder="Alamat Lengkap"
                  className={textareaClass}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="email"
                    value={company.email}
                    onChange={(e) =>
                      setCompany({ ...company, email: e.target.value })
                    }
                    placeholder="Email"
                    className={inputClass}
                  />
                  <input
                    type="text"
                    value={company.phone}
                    onChange={(e) =>
                      setCompany({ ...company, phone: e.target.value })
                    }
                    placeholder="Telepon"
                    className={inputClass}
                  />
                </div>
                <input
                  type="text"
                  value={company.whatsappNumber}
                  onChange={(e) =>
                    setCompany({ ...company, whatsappNumber: e.target.value })
                  }
                  placeholder="Nomor WhatsApp (628...)"
                  className={inputClass}
                />
                <input
                  type="url"
                  value={company.instagramUrl}
                  onChange={(e) =>
                    setCompany({ ...company, instagramUrl: e.target.value })
                  }
                  placeholder="Instagram URL"
                  className={inputClass}
                />
                <input
                  type="url"
                  value={company.linkedinUrl}
                  onChange={(e) =>
                    setCompany({ ...company, linkedinUrl: e.target.value })
                  }
                  placeholder="LinkedIn URL"
                  className={inputClass}
                />
                <VisitigaButton type="submit" size="sm" className="w-full">
                  Simpan Info Kontak
                </VisitigaButton>
              </form>

              <div className={`${cardClass} space-y-3`}>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#141c27]">
                  <HelpCircle className="h-4 w-4 text-[#f25f22]" />
                  <span>FAQ ({faqs.length})</span>
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const next = [
                      ...faqs,
                      {
                        id: uid(),
                        question: faqQ.trim(),
                        answer: faqA.trim(),
                      },
                    ];
                    setFaqs(next);
                    setFaqQ("");
                    setFaqA("");
                    await saveStructuredSection(
                      "FAQ_ITEMS",
                      "Pertanyaan Umum (FAQ)",
                      next,
                      "Item FAQ ditambahkan.",
                    );
                  }}
                  className="space-y-2"
                >
                  <input
                    required
                    type="text"
                    value={faqQ}
                    onChange={(e) => setFaqQ(e.target.value)}
                    placeholder="Pertanyaan *"
                    className={inputClass}
                  />
                  <textarea
                    required
                    rows={2}
                    value={faqA}
                    onChange={(e) => setFaqA(e.target.value)}
                    placeholder="Jawaban *"
                    className={textareaClass}
                  />
                  <VisitigaButton type="submit" size="sm" className="w-full">
                    Tambah FAQ
                  </VisitigaButton>
                </form>
                <div className="space-y-1.5">
                  {faqs.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-start justify-between gap-2 rounded-lg bg-[#f8f9ff] px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-bold">{f.question}</p>
                        <p className="text-[#555d68]">{f.answer}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = faqs.filter((x) => x.id !== f.id);
                          setFaqs(next);
                          void saveStructuredSection(
                            "FAQ_ITEMS",
                            "Pertanyaan Umum (FAQ)",
                            next,
                            "FAQ dihapus.",
                          );
                        }}
                        className="cursor-pointer text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* IMAGE PREVIEW LIGHTBOX MODAL */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#e4e7ec] px-5 py-3.5">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#141c27]">
                  {previewImage.label}
                </p>
                <p className="truncate font-mono text-[11px] text-[#555d68]">
                  {previewImage.url}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#141c27]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-[70vh] items-center justify-center bg-[#0f172a] p-4">
              <img
                src={
                  resolveBackendMediaUrl(previewImage.url) ?? previewImage.url
                }
                alt={previewImage.label}
                className="max-h-[62vh] w-auto rounded-lg object-contain"
              />
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[#e4e7ec] px-5 py-3">
              {isSectionFormActive && (
                <VisitigaButton
                  type="button"
                  size="sm"
                  onClick={() => {
                    setSecMediaUrl(previewImage.url);
                    setPreviewImage(null);
                  }}
                >
                  Pakai pada {activeMeta?.title}
                </VisitigaButton>
              )}
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="cursor-pointer rounded-lg border border-[#e4e7ec] px-4 py-1.5 text-xs font-semibold text-[#555d68]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CmsPage() {
  return (
    <PortalShell title="Company Profile CMS" allowedRoles={["SUPER_ADMIN", "ADMIN"]}>
      <Suspense
        fallback={
          <div className="py-12 text-center text-xs text-slate-400">
            Memuat CMS...
          </div>
        }
      >
        <CmsWorkspaceContent />
      </Suspense>
    </PortalShell>
  );
}
