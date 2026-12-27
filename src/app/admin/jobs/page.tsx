"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Briefcase,
  TrendingUp,
  Eye,
  ExternalLink,
  ShieldCheck,
  ShieldAlert,
  PlusCircle,
  Check,
  RefreshCw,
  AlertCircle,
  ArrowRight,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Edit,
  Star,
  Users,
  Search,
  ChevronLeft,
  ChevronRight,
  Building2,
  Send,
  Flag,
  Bell,
  Globe,
  UploadCloud,
  Sparkles,
  Info,
  Archive,
  RotateCcw,
  CheckSquare,
  Square,
  MapPin,
  Mail,
} from "lucide-react";
import {
  INDIAN_STATES,
  isValidPostalCode,
} from "@/lib/data/jobPostalAddress";
import {
  JobSectionConfig,
  getDefaultEmptySections,
  syncSectionsToJobData,
} from "@/lib/data/jobSections";
import { JobSectionBuilder } from "@/components/admin/JobSectionBuilder";
import { JobDetailLivePreviewModal } from "@/components/admin/JobDetailLivePreviewModal";
import { CompanyLogo, getCompanyInitials } from "@/components/jobs/CompanyLogo";
import { EditJobModal } from "@/components/admin/EditJobModal";
import { ReferralPassRequestsTab } from "@/components/admin/ReferralPassRequestsTab";
import { JobIndexingTab } from "@/components/admin/JobIndexingTab";
import { FoundersLaunchOfferAdminTab } from "@/components/admin/FoundersLaunchOfferAdminTab";
import { SmartPasteJobModal } from "@/components/admin/SmartPasteJobModal";
import { LoadingButton, useToast } from "@/components/ui/loading";

interface JobItem {
  id: string;
  title: string;
  slug: string;
  location: string;
  workMode: string;
  streetAddress?: string | null;
  addressLocality?: string | null;
  addressRegion?: string | null;
  postalCode?: string | null;
  addressCountry?: string | null;
  applicantLocationRequirements?: string | null;
  employmentType: string;
  experienceLevel: string;
  salaryRange?: string | null;
  status: string;
  featured: boolean;
  hasReferral?: boolean;
  referralNote?: string | null;
  viewCount: number;
  applyClickCount: number;
  applicationUrl?: string | null;
  createdAt: string;
  company: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
  };
  category: {
    id: string;
    name: string;
    slug: string;
  };
  _count?: {
    applications: number;
    savedBy: number;
    views: number;
    reports: number;
  };
}

interface SubmissionItem {
  id: string;
  submitterName: string;
  submitterEmail: string;
  submitterRole: string;
  companyName: string;
  jobTitle: string;
  jobCategory: string;
  location: string;
  workMode: string;
  streetAddress?: string | null;
  addressLocality?: string | null;
  addressRegion?: string | null;
  postalCode?: string | null;
  addressCountry?: string | null;
  applicantLocationRequirements?: string | null;
  employmentType: string;
  experience: string;
  salary?: string | null;
  applicationUrl: string;
  jobDescription: string;
  skills: string;
  status: string;
  createdAt: string;
}

interface ReportItem {
  id: string;
  jobId: string;
  reason: string;
  details?: string | null;
  reporterEmail?: string | null;
  status: string;
  createdAt: string;
  job?: {
    id: string;
    title: string;
    slug: string;
    status: string;
    applicationUrl?: string | null;
    company: { name: string; logoUrl?: string | null };
  };
}

interface AnalyticsData {
  totalJobs: number;
  activeJobs: number;
  expiredJobs: number;
  totalViews: number;
  totalApplyClicks: number;
  totalSaved: number;
  totalApplications: number;
  pendingSubmissions: number;
  pendingReports: number;
  topJobs: Array<{
    id: string;
    title: string;
    slug: string;
    viewCount: number;
    applyClickCount: number;
    company: { name: string };
  }>;
  categories: Array<{
    name: string;
    slug: string;
    jobCount: number;
  }>;
}

interface CompanyMetaItem {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  logoSourceType?: string | null;
  logoStatus?: string | null;
  logoIsManuallyManaged?: boolean;
  websiteUrl?: string | null;
  domain?: string | null;
  description?: string | null;
  industry?: string | null;
  headquarters?: string | null;
  linkedinUrl?: string | null;
}

export default function FounderJobsDashboard() {
  const [tab, setTab] = useState<"jobs" | "referral-passes" | "launch-offer" | "submissions" | "reports" | "analytics" | "indexing">("jobs");
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<{ status: number; message: string } | null>(null);

  // Data states
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [companies, setCompanies] = useState<CompanyMetaItem[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string; slug: string }>>([]);

  // Filter & Search states
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalJobsCount, setTotalJobsCount] = useState(0);

  // Modals
  const [showSmartPasteModal, setShowSmartPasteModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingJob, setEditingJob] = useState<JobItem | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState<JobItem | null>(null);
  const [confirmDeleteInput, setConfirmDeleteInput] = useState("");

  // Company Branding & Discovery State
  const [brandingState, setBrandingState] = useState<{
    websiteUrl: string;
    logoUrl: string | null;
    logoSourceType: string | null;
    logoStatus: "IDLE" | "LOADING" | "FOUND" | "NOT_FOUND" | "VERIFIED";
    lastFetchedAt: string | null;
    message: string | null;
    isManuallyManaged: boolean;
  }>({
    websiteUrl: "",
    logoUrl: null,
    logoSourceType: null,
    logoStatus: "IDLE",
    lastFetchedAt: null,
    message: null,
    isManuallyManaged: false,
  });

  // Company Information Import Preview State
  const [companyInfoPreview, setCompanyInfoPreview] = useState<{
    isOpen: boolean;
    loading: boolean;
    data: {
      name?: string;
      websiteUrl?: string;
      logoUrl?: string;
      description?: string;
      industry?: string;
      headquarters?: string;
      linkedinUrl?: string;
    } | null;
  }>({
    isOpen: false,
    loading: false,
    data: null,
  });

  const logoFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [logoImgError, setLogoImgError] = useState(false);

  // Create Job Form
  const [createSections, setCreateSections] = useState<JobSectionConfig[]>(() =>
    getDefaultEmptySections()
  );
  const [showCreatePreview, setShowCreatePreview] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: "",
    companyId: "",
    newCompanyName: "",
    categoryId: "",
    location: "",
    workMode: "NOT_SPECIFIED",
    streetAddress: "",
    addressLocality: "",
    addressRegion: "",
    postalCode: "",
    addressCountry: "IN",
    applicantLocationRequirements: "India",
    employmentType: "FULL_TIME",
    experienceLevel: "NOT_SPECIFIED",
    salaryRange: "",
    applicationType: "EXTERNAL", // EXTERNAL, EMAIL, REFERRAL_ONLY
    applicationUrl: "",
    applicationEmail: "",
    aboutRole: "",
    featured: false,
    hasReferral: false,
    referralNote: "",
    status: "PUBLISHED",
    logoBackground: "LIGHT" as "LIGHT" | "DARK" | "TRANSPARENT",
  });
  const [createCategoryIds, setCreateCategoryIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Load jobs list (with automatic retry on transient 5xx/network hiccups; only 401/403 triggers auth gate)
  const loadJobs = useCallback(async () => {
    const q = new URLSearchParams({
      page: page.toString(),
      limit: "20",
      status: statusFilter,
      ...(search.trim() ? { search: search.trim() } : {}),
    });

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`/api/admin/jobs?${q.toString()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setJobs(data.jobs || []);
          setTotalPages(data.totalPages || 1);
          setTotalJobsCount(data.total || 0);
          setAuthError(null);
          return;
        }

        const body = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) {
          setAuthError({
            status: res.status,
            message: body.error || (res.status === 401 ? "Please sign in with the Founder account to continue." : "Access Denied"),
          });
          return;
        }

        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        setAuthError({
          status: res.status,
          message: body.error || `Temporary server error loading Jobs Console (HTTP ${res.status}).`,
        });
        return;
      } catch (err: any) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        setAuthError({
          status: 503,
          message: err?.message || "Temporary network error while loading Jobs Console.",
        });
      }
    }
  }, [page, statusFilter, search]);

  // Load analytics & metadata
  const loadOverviewAndMeta = useCallback(async () => {
    try {
      const [analyticsRes, metaRes] = await Promise.all([
        fetch("/api/admin/jobs/analytics"),
        fetch("/api/admin/jobs/metadata"),
      ]);

      if (analyticsRes.ok) {
        const anData = await analyticsRes.json();
        setAnalytics(anData);
      }
      if (metaRes.ok) {
        const metaData = await metaRes.json();
        setCompanies(metaData.companies || []);
        setCategories(metaData.categories || []);
        if (metaData.categories?.length > 0) {
          setCreateCategoryIds((prev) => (prev.length > 0 ? prev : [metaData.categories[0].id]));
          if (!createForm.categoryId) {
            setCreateForm((prev) => ({ ...prev, categoryId: metaData.categories[0].id }));
          }
        }
      }
    } catch (e) {}
  }, [createForm.categoryId]);

  // Load submissions
  const loadSubmissions = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/jobs/submissions");
      if (res.ok) {
        const data = await res.json();
        setSubmissions(data.submissions || []);
      }
    } catch (e) {}
  }, []);

  // Load reports
  const loadReports = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/jobs/reports");
      if (res.ok) {
        const data = await res.json();
        setReports(data.reports || []);
      }
    } catch (e) {}
  }, []);

  // Initial load
  useEffect(() => {
    setLoading(true);
    Promise.all([loadJobs(), loadOverviewAndMeta(), loadSubmissions(), loadReports()]).finally(() => {
      setLoading(false);
    });
  }, [loadJobs, loadOverviewAndMeta, loadSubmissions, loadReports]);

  const selectedCompany = companies.find((c) => c.id === createForm.companyId);

  // Handle Company Selection
  const handleSelectCompany = (companyId: string) => {
    if (!companyId) {
      setCreateForm((prev) => ({ ...prev, companyId: "", newCompanyName: "" }));
      setBrandingState({
        websiteUrl: "",
        logoUrl: null,
        logoSourceType: null,
        logoStatus: "IDLE",
        lastFetchedAt: null,
        message: null,
        isManuallyManaged: false,
      });
      return;
    }

    const comp = companies.find((c) => c.id === companyId);
    setCreateForm((prev) => ({ ...prev, companyId, newCompanyName: "" }));

    if (comp) {
      setBrandingState({
        websiteUrl: comp.websiteUrl || "",
        logoUrl: comp.logoUrl || null,
        logoSourceType: comp.logoSourceType || null,
        logoStatus: comp.logoUrl ? "FOUND" : "NOT_FOUND",
        lastFetchedAt: null,
        message: comp.logoUrl
          ? `Saved verified logo for ${comp.name}.`
          : `Company logo not found for ${comp.name}. Please upload or fetch logo.`,
        isManuallyManaged: Boolean(comp.logoIsManuallyManaged),
      });

      if (!comp.logoUrl && comp.websiteUrl?.trim()) {
        triggerLogoDiscovery(undefined, comp.websiteUrl.trim(), comp.name, comp.id);
      }
    }
  };

  // Handle New Company Name
  const handleNewCompanyNameChange = (val: string) => {
    setCreateForm((prev) => ({ ...prev, newCompanyName: val, companyId: "" }));
    setBrandingState((prev) => ({
      ...prev,
      logoUrl: null,
      logoStatus: "IDLE",
      message: val.trim() ? `New company "${val}". Enter company website URL to discover branding.` : null,
      isManuallyManaged: false,
    }));

    if (val.trim() && brandingState.websiteUrl.trim()) {
      triggerLogoDiscovery(undefined, brandingState.websiteUrl.trim(), val);
    }
  };

  // Trigger Logo Discovery from backend (prioritizing company website URL)
  const triggerLogoDiscovery = async (
    targetJobUrl?: string,
    targetWebsiteUrl?: string,
    targetCompanyName?: string,
    targetCompanyId?: string
  ) => {
    const websiteToUse = targetWebsiteUrl || brandingState.websiteUrl;
    const currentComp = companies.find((c) => c.id === (targetCompanyId || createForm.companyId));
    const compNameToUse = targetCompanyName || currentComp?.name || createForm.newCompanyName;
    const compIdToUse = targetCompanyId || createForm.companyId;

    if (!websiteToUse && !compNameToUse) {
      return;
    }

    setBrandingState((prev) => ({ ...prev, logoStatus: "LOADING", message: "Discovering company logo from website..." }));

    try {
      const res = await fetch("/api/admin/jobs/discover-company-branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          websiteUrl: websiteToUse || undefined,
          companyName: compNameToUse || undefined,
          companyId: compIdToUse || undefined,
          jobUrl: targetJobUrl || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to discover logo");

      if (data.company) {
        setLogoImgError(false);
        setBrandingState((prev) => ({
          ...prev,
          websiteUrl: prev.websiteUrl || data.company.websiteUrl || "",
          logoUrl: data.company.logoUrl || null,
          logoSourceType: data.company.logoSourceType || null,
          logoStatus: data.company.logoStatus || (data.company.logoUrl ? "FOUND" : "NOT_FOUND"),
          lastFetchedAt: new Date().toLocaleTimeString(),
          message: data.message || "Discovery complete.",
          isManuallyManaged: Boolean(data.company.logoIsManuallyManaged),
        }));

        if (data.company.name && !createForm.companyId && !createForm.newCompanyName) {
          setCreateForm((prev) => ({ ...prev, newCompanyName: data.company.name }));
        }
      }
    } catch (err: any) {
      setLogoImgError(false);
      setBrandingState((prev) => ({
        ...prev,
        logoStatus: "NOT_FOUND",
        message: err.message || "Logo discovery failed. Please upload logo manually.",
      }));
    }
  };

  // Debounced auto-discovery when Company Website URL changes or is pasted
  useEffect(() => {
    const trimmed = (brandingState.websiteUrl || "").trim();
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) return;
    if (brandingState.logoStatus === "LOADING") return;

    const timer = setTimeout(() => {
      triggerLogoDiscovery(undefined, trimmed);
    }, 600);

    return () => clearTimeout(timer);
  }, [brandingState.websiteUrl]);

  // Manual Fetch Logo Button
  const handleManualFetchLogo = () => {
    triggerLogoDiscovery(undefined, brandingState.websiteUrl?.trim() || undefined);
  };

  // Manual Logo File Upload with instant client-side preview
  const handleManualLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setBrandingState((prev) => ({
        ...prev,
        message: "File size exceeds 5MB limit. Please choose a smaller image.",
      }));
      return;
    }

    const currentComp = companies.find((c) => c.id === createForm.companyId);
    const compName = currentComp?.name || createForm.newCompanyName || "company";

    // Instant client-side preview via FileReader (0ms latency)
    const reader = new FileReader();
    reader.onload = (loadEvt) => {
      const dataUrl = loadEvt.target?.result as string;
      if (dataUrl) {
        setLogoImgError(false);
        setBrandingState((prev) => ({
          ...prev,
          logoUrl: dataUrl,
          logoSourceType: "manual",
          logoStatus: "VERIFIED",
          isManuallyManaged: true,
          lastFetchedAt: new Date().toLocaleTimeString(),
          message: "Official company logo preview ready.",
        }));
      }
    };
    reader.readAsDataURL(file);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("companyName", compName);
      if (createForm.companyId) fd.append("companyId", createForm.companyId);

      const res = await fetch("/api/admin/jobs/upload-company-logo", {
        method: "POST",
        body: fd,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to persist logo");

      setLogoImgError(false);
      setBrandingState((prev) => ({
        ...prev,
        logoUrl: data.logoUrl,
        logoSourceType: "manual",
        logoStatus: "VERIFIED",
        isManuallyManaged: true,
        lastFetchedAt: new Date().toLocaleTimeString(),
        message: "Official company logo uploaded and saved.",
      }));

      if (createForm.companyId) {
        setCompanies((prev) =>
          prev.map((c) => (c.id === createForm.companyId ? { ...c, logoUrl: data.logoUrl, logoIsManuallyManaged: true } : c))
        );
      }
    } catch (err: any) {
      console.warn("Logo persistence notice:", err.message);
    } finally {
      if (logoFileInputRef.current) logoFileInputRef.current.value = "";
    }
  };

  // Fetch Company Information (for Preview)
  const handleFetchCompanyInfo = async () => {
    const currentComp = companies.find((c) => c.id === createForm.companyId);
    const compName = currentComp?.name || createForm.newCompanyName;
    const website = brandingState.websiteUrl || currentComp?.websiteUrl;

    setCompanyInfoPreview({ isOpen: true, loading: true, data: null });

    try {
      const res = await fetch("/api/admin/jobs/discover-company-branding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobUrl: createForm.applicationUrl || undefined,
          companyName: compName || undefined,
          companyId: createForm.companyId || undefined,
          websiteUrl: website || undefined,
          mode: "info",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch company info");

      setCompanyInfoPreview({
        isOpen: true,
        loading: false,
        data: data.company || null,
      });
    } catch (err: any) {
      setCompanyInfoPreview({
        isOpen: true,
        loading: false,
        data: null,
      });
    }
  };

  // Apply Confirmed Company Info
  const handleApplyCompanyInfo = async (info: any) => {
    if (!info) return;

    if (info.logoUrl) {
      setLogoImgError(false);
      setBrandingState((prev) => ({
        ...prev,
        logoUrl: info.logoUrl,
        logoSourceType: info.logoSourceType || "official_website",
        logoStatus: "FOUND",
        websiteUrl: info.websiteUrl || prev.websiteUrl,
        lastFetchedAt: new Date().toLocaleTimeString(),
        message: "Imported company information and verified logo.",
      }));
    }

    if (info.name && !createForm.companyId && !createForm.newCompanyName) {
      setCreateForm((prev) => ({ ...prev, newCompanyName: info.name }));
    }

    if (createForm.companyId) {
      try {
        await fetch("/api/admin/jobs/metadata", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyId: createForm.companyId,
            description: info.description || undefined,
            websiteUrl: info.websiteUrl || undefined,
            logoUrl: info.logoUrl || undefined,
            logoSourceType: info.logoSourceType || undefined,
            domain: info.domain || undefined,
            industry: info.industry || undefined,
            headquarters: info.headquarters || undefined,
            linkedinUrl: info.linkedinUrl || undefined,
          }),
        });

        setCompanies((prev) =>
          prev.map((c) =>
            c.id === createForm.companyId
              ? {
                  ...c,
                  description: info.description || c.description,
                  websiteUrl: info.websiteUrl || c.websiteUrl,
                  logoUrl: info.logoUrl || c.logoUrl,
                }
              : c
          )
        );
      } catch (e) {}
    }

    setCompanyInfoPreview({ isOpen: false, loading: false, data: null });
    setActionSuccess("Company information imported into company profile successfully!");
  };

  // Handle Create Job Submission
  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);

    try {
      let finalCompanyId = createForm.companyId;

      // Create new company on the fly if typed
      if (createForm.newCompanyName.trim()) {
        const compRes = await fetch("/api/admin/jobs/metadata", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: createForm.newCompanyName.trim(),
            websiteUrl: brandingState.websiteUrl || undefined,
            logoUrl: brandingState.logoUrl || undefined,
            logoSourceType: brandingState.logoSourceType || undefined,
            logoStatus: brandingState.logoStatus,
          }),
        });
        const compData = await compRes.json();
        if (!compRes.ok) throw new Error(compData.error || "Failed to create company");
        finalCompanyId = compData.company.id;
        setCompanies((prev) => [...prev, compData.company]);
      } else if (createForm.companyId && brandingState.logoUrl) {
        // Sync any updated branding to company
        await fetch("/api/admin/jobs/metadata", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyId: createForm.companyId,
            websiteUrl: brandingState.websiteUrl || undefined,
            logoUrl: brandingState.logoUrl || undefined,
            logoSourceType: brandingState.logoSourceType || undefined,
            logoStatus: brandingState.logoStatus,
          }),
        }).catch(() => {});
      }

      if (!finalCompanyId) {
        throw new Error("Please select or enter a company");
      }

      const finalCategoryIds = createCategoryIds.length > 0
        ? createCategoryIds
        : (createForm.categoryId ? [createForm.categoryId] : []);

      if (finalCategoryIds.length === 0) {
        throw new Error("Please select at least one category for this job listing");
      }

      if (createForm.applicationType === "EXTERNAL" && !createForm.applicationUrl.trim()) {
        throw new Error("Please provide the official application URL for external career portal flow");
      }

      if (createForm.applicationType === "EMAIL" && !createForm.applicationEmail.trim()) {
        throw new Error("Please provide the hiring or careers email address");
      }

      const synced = syncSectionsToJobData(createSections);

      const res = await fetch("/api/admin/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: createForm.title.trim(),
          companyId: finalCompanyId,
          categoryId: finalCategoryIds[0],
          categoryIds: finalCategoryIds,
          location: createForm.location.trim(),
          workMode: createForm.workMode,
          streetAddress: createForm.streetAddress.trim() || undefined,
          addressLocality: createForm.addressLocality.trim() || undefined,
          addressRegion: createForm.addressRegion.trim() || undefined,
          postalCode: createForm.postalCode.trim() || undefined,
          addressCountry: createForm.addressCountry.trim() || "IN",
          applicantLocationRequirements: createForm.applicantLocationRequirements.trim() || "India",
          employmentType: createForm.employmentType,
          experienceLevel: createForm.experienceLevel,
          salaryRange: createForm.salaryRange.trim() || undefined,
          applicationType: createForm.applicationType,
          applicationUrl: createForm.applicationType === "EXTERNAL" ? (createForm.applicationUrl.trim() || undefined) : undefined,
          applicationEmail: createForm.applicationType === "EMAIL" ? (createForm.applicationEmail.trim() || undefined) : undefined,
          aboutRole: createForm.aboutRole.trim(),
          customSections: createSections,
          responsibilities: JSON.parse(synced.responsibilities),
          requiredQualifications: JSON.parse(synced.requiredQualifications),
          preferredQualifications: JSON.parse(synced.preferredQualifications),
          requiredSkills: JSON.parse(synced.requiredSkills),
          benefits: JSON.parse(synced.benefits),
          featured: createForm.featured,
          hasReferral: createForm.applicationType === "REFERRAL_ONLY" ? true : createForm.hasReferral,
          referralNote: createForm.referralNote?.trim() || null,
          status: createForm.status,
          logoBackground: createForm.logoBackground,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create job posting");

      setActionSuccess(`Job "${createForm.title}" published successfully!`);
      setShowCreateModal(false);
      setCreateSections(getDefaultEmptySections());
      setCreateCategoryIds(categories.length > 0 ? [categories[0].id] : []);
      setCreateForm((prev) => ({
        ...prev,
        title: "",
        companyId: "",
        newCompanyName: "",
        aboutRole: "",
        applicationType: "EXTERNAL",
        applicationUrl: "",
        applicationEmail: "",
        hasReferral: false,
        referralNote: "",
      }));
      setBrandingState({
        websiteUrl: "",
        logoUrl: null,
        logoSourceType: null,
        logoStatus: "IDLE",
        lastFetchedAt: null,
        message: null,
        isManuallyManaged: false,
      });
      loadJobs();
      loadOverviewAndMeta();
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle Publish / Unpublish
  const handleToggleStatus = async (job: JobItem) => {
    const newStatus = job.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    try {
      const res = await fetch(`/api/admin/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setActionSuccess(`Job status updated to ${newStatus}`);
        loadJobs();
        loadOverviewAndMeta();
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (e) {}
  };

  // Toggle Featured
  const handleToggleFeatured = async (job: JobItem) => {
    try {
      const res = await fetch(`/api/admin/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ featured: !job.featured }),
      });
      if (res.ok) {
        loadJobs();
      }
    } catch (e) {}
  };

  // Toggle Referral
  const handleToggleReferral = async (job: JobItem) => {
    try {
      const res = await fetch(`/api/admin/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hasReferral: !job.hasReferral }),
      });
      if (res.ok) {
        loadJobs();
      }
    } catch (e) {}
  };

  // Delete Job (Soft Delete -> DELETED state & HTTP 404 on public URLs)
  const handleDeleteJob = async (job: JobItem) => {
    try {
      const res = await fetch(`/api/admin/jobs/${job.id}`, { method: "DELETE" });
      if (res.ok) {
        setActionSuccess(`Job "${job.title}" deleted. Its public URL and API endpoints now return HTTP 404.`);
        loadJobs();
        loadOverviewAndMeta();
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (e) {}
  };

  // Archive / Restore Job
  const handleArchiveJob = async (job: JobItem) => {
    const newStatus = job.status === "ARCHIVED" ? "DRAFT" : "ARCHIVED";
    try {
      const res = await fetch(`/api/admin/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setActionSuccess(`Job "${job.title}" marked as ${newStatus}.`);
        loadJobs();
        loadOverviewAndMeta();
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (e) {}
  };

  // Restore Deleted/Trash Job to Draft
  const handleRestoreFromTrash = async (job: JobItem) => {
    try {
      const res = await fetch(`/api/admin/jobs/${job.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restore: true, status: "DRAFT" }),
      });
      if (res.ok) {
        setActionSuccess(`Job "${job.title}" restored to Drafts.`);
        loadJobs();
        loadOverviewAndMeta();
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (e) {}
  };

  // Permanent Delete (Recorded as HTTP 410 Gone)
  const handleConfirmPermanentDelete = async () => {
    if (!permanentDeleteTarget) return;
    try {
      const res = await fetch(`/api/admin/jobs/${permanentDeleteTarget.id}?mode=permanent`, {
        method: "DELETE",
      });
      if (res.ok) {
        setActionSuccess(`Job permanently deleted. 410 tombstone recorded and Google de-indexing notified.`);
        setPermanentDeleteTarget(null);
        setConfirmDeleteInput("");
        loadJobs();
        loadOverviewAndMeta();
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (e) {}
  };

  // Bulk Actions
  const handleBulkAction = async (action: "PUBLISH" | "UNPUBLISH" | "ARCHIVE" | "TRASH" | "RESTORE" | "DELETE") => {
    if (selectedJobIds.length === 0) return;
    if (action === "DELETE") {
      if (!confirm(`Are you sure you want to permanently delete ${selectedJobIds.length} jobs? This action records HTTP 410 tombstones and cannot be undone.`)) {
        return;
      }
    }
    setBulkLoading(true);
    try {
      const res = await fetch("/api/admin/jobs/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, jobIds: selectedJobIds }),
      });
      const data = await res.json();
      if (res.ok) {
        setActionSuccess(data.message || `Bulk ${action} executed successfully.`);
        setSelectedJobIds([]);
        loadJobs();
        loadOverviewAndMeta();
        setTimeout(() => setActionSuccess(null), 3500);
      } else {
        alert(data.error || "Bulk action failed.");
      }
    } catch (err: any) {
      alert(err.message || "Bulk action failed.");
    } finally {
      setBulkLoading(false);
    }
  };

  const handleToggleSelectAll = () => {
    if (selectedJobIds.length === jobs.length) {
      setSelectedJobIds([]);
    } else {
      setSelectedJobIds(jobs.map((j) => j.id));
    }
  };

  const handleToggleSelectJob = (id: string) => {
    setSelectedJobIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Moderate Submission (Approve / Reject)
  const handleModerateSubmission = async (id: string, action: "APPROVE" | "REJECT") => {
    try {
      const res = await fetch(`/api/admin/jobs/submissions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setActionSuccess(`Submission ${action === "APPROVE" ? "Approved & Published" : "Rejected"}`);
        loadSubmissions();
        loadJobs();
        loadOverviewAndMeta();
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (e) {}
  };

  // Resolve Report
  const handleResolveReport = async (id: string, action: "RESOLVE" | "EXPIRE_JOB" | "DISMISS") => {
    try {
      const res = await fetch(`/api/admin/jobs/reports/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setActionSuccess(`Report processed: ${action.replace("_", " ")}`);
        loadReports();
        loadJobs();
        loadOverviewAndMeta();
        setTimeout(() => setActionSuccess(null), 3000);
      }
    } catch (e) {}
  };

  // Unauthorized or transient connection recovery screen
  if (authError) {
    const isPermissionError = authError.status === 401 || authError.status === 403;
    return (
      <div className="flex-1 flex items-center justify-center p-6 min-h-[70vh]">
        <div className="max-w-md w-full p-8 rounded-3xl bg-slate-900 border border-rose-900/60 text-center space-y-4 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-950/80 border border-rose-800 flex items-center justify-center">
            {isPermissionError ? (
              <ShieldAlert className="w-7 h-7 text-rose-400" />
            ) : (
              <RefreshCw className="w-7 h-7 text-amber-400" />
            )}
          </div>
          <h1 className="text-xl font-bold text-white">
            {isPermissionError ? "Leadership Authentication Required" : "Unable to Load Jobs Console"}
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isPermissionError
              ? `${authError.message} Access to Veyrai Jobs moderation and publishing is restricted to the platform Founder account.`
              : `${authError.message} Your permissions were not revoked — click Retry to reconnect cleanly.`}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setLoading(true);
                Promise.all([loadJobs(), loadOverviewAndMeta(), loadSubmissions(), loadReports()]).finally(() => {
                  setLoading(false);
                });
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Console</span>
            </button>
            {authError.status === 401 && (
              <Link
                href="/login?returnUrl=/admin/jobs"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-xs font-semibold text-white transition"
              >
                <span>Sign In Again</span>
              </Link>
            )}
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
            >
              <ArrowRight className="w-4 h-4 rotate-180" />
              <span>Return to Workspace</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-16 space-y-8">
      {/* Top Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950 border border-emerald-800/80 text-[11px] font-mono text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Leadership Job Management Center</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <span>Veyrai Jobs Command Console</span>
          </h1>
          <p className="text-xs text-slate-400">
            Publish verified opportunities, moderate employer submissions, inspect application CTR, and resolve expired listings.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              loadJobs();
              loadOverviewAndMeta();
              loadSubmissions();
              loadReports();
            }}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
            title="Refresh All Data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <Link
            href="/jobs"
            target="_blank"
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
          >
            <span>Live Portal</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </Link>

          <button
            onClick={() => setShowSmartPasteModal(true)}
            className="flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-black shadow-lg shadow-indigo-600/30 hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>+ Smart Paste Job</span>
          </button>

          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 text-xs font-bold transition cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 text-slate-400" />
            <span>+ Create Job Manually</span>
          </button>
        </div>
      </div>

      {/* Action Notification */}
      {actionSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{actionSuccess}</span>
          </div>
          <button onClick={() => setActionSuccess(null)} className="text-emerald-400 hover:text-white">
            &times;
          </button>
        </div>
      )}

      {/* Analytics KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] uppercase font-semibold text-slate-400">Published Jobs</div>
          <div className="text-xl font-bold font-mono text-white">{analytics?.activeJobs ?? "..."}</div>
          <div className="text-[10px] text-emerald-400 font-medium">Live on portal</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] uppercase font-semibold text-slate-400">Total Views</div>
          <div className="text-xl font-bold font-mono text-indigo-400">
            {analytics?.totalViews ? analytics.totalViews.toLocaleString() : 0}
          </div>
          <div className="text-[10px] text-slate-500">Qualified human views (30m dedupe)</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] uppercase font-semibold text-slate-400">Apply Clicks</div>
          <div className="text-xl font-bold font-mono text-white">
            {analytics?.totalApplyClicks ? analytics.totalApplyClicks.toLocaleString() : 0}
          </div>
          <div className="text-[10px] text-indigo-400 font-medium">Outbound ATS redirects</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] uppercase font-semibold text-slate-400">Tracked Applications</div>
          <div className="text-xl font-bold font-mono text-white">{analytics?.totalApplications ?? 0}</div>
          <div className="text-[10px] text-purple-400 font-medium">Veyrai student tracker</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] uppercase font-semibold text-slate-400">Submissions Queue</div>
          <div className="text-xl font-bold font-mono text-amber-400">{analytics?.pendingSubmissions ?? 0}</div>
          <div className="text-[10px] text-amber-400/80 font-medium">Awaiting approval</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[10px] uppercase font-semibold text-slate-400">Flagged Reports</div>
          <div className="text-xl font-bold font-mono text-rose-400">{analytics?.pendingReports ?? 0}</div>
          <div className="text-[10px] text-rose-400/80 font-medium">Requires review</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
        <button
          onClick={() => setTab("jobs")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "jobs"
              ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>Job Listings ({totalJobsCount})</span>
        </button>

        <button
          onClick={() => setTab("referral-passes")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "referral-passes"
              ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          <span>Referral Passes</span>
        </button>

        <button
          onClick={() => setTab("launch-offer")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "launch-offer"
              ? "bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-bold shadow-md shadow-amber-500/25"
              : "text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 border border-amber-500/20"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Launch Offer</span>
        </button>

        <button
          onClick={() => setTab("submissions")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "submissions"
              ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Submissions Queue</span>
          {submissions.filter((s) => s.status === "PENDING").length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px]">
              {submissions.filter((s) => s.status === "PENDING").length}
            </span>
          )}
        </button>

        <button
          onClick={() => setTab("reports")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "reports"
              ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <Flag className="w-3.5 h-3.5" />
          <span>Reported Listings</span>
          {reports.filter((r) => r.status === "PENDING").length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-bold text-[10px]">
              {reports.filter((r) => r.status === "PENDING").length}
            </span>
          )}
        </button>

        <button
          onClick={() => setTab("analytics")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "analytics"
              ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Analytics & Top Roles</span>
        </button>

        <button
          onClick={() => setTab("indexing")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "indexing"
              ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20"
              : "text-slate-400 hover:text-white hover:bg-slate-900"
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          <span>Search Indexing &amp; SEO</span>
        </button>
      </div>

      {/* TAB 1: ALL JOBS */}
      {tab === "jobs" && (
        <div className="space-y-4">
          {/* Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: "All Active", value: "ALL" },
              { label: "Published", value: "PUBLISHED" },
              { label: "Paused", value: "PAUSED" },
              { label: "Closed", value: "CLOSED" },
              { label: "Drafts", value: "DRAFT" },
              { label: "Archived", value: "ARCHIVED" },
              { label: "Deleted / Trash", value: "DELETED" },
            ].map((pill) => (
              <button
                key={pill.value}
                onClick={() => {
                  setStatusFilter(pill.value);
                  setPage(1);
                  setSelectedJobIds([]);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  statusFilter === pill.value
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                    : "bg-slate-900 text-slate-400 hover:text-white border border-slate-800"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Sticky Bulk Actions Bar */}
          {selectedJobIds.length > 0 && (
            <div className="sticky top-20 z-40 p-3.5 rounded-2xl bg-indigo-950/95 border border-indigo-700/80 shadow-2xl backdrop-blur-xl flex flex-wrap items-center justify-between gap-3 animate-in slide-in-from-top-2 duration-150">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{selectedJobIds.length} Job(s) Selected</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {statusFilter === "TRASH" || statusFilter === "DELETED" ? (
                  <>
                    <button
                      onClick={() => handleBulkAction("RESTORE")}
                      disabled={bulkLoading}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore to Draft</span>
                    </button>
                    <button
                      onClick={() => handleBulkAction("DELETE")}
                      disabled={bulkLoading}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Permanently Delete</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => handleBulkAction("PUBLISH")}
                      disabled={bulkLoading}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      Publish ({selectedJobIds.length})
                    </button>
                    <button
                      onClick={() => handleBulkAction("UNPUBLISH")}
                      disabled={bulkLoading}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                    >
                      Unpublish
                    </button>
                    <button
                      onClick={() => handleBulkAction("ARCHIVE")}
                      disabled={bulkLoading}
                      className="px-3 py-1.5 rounded-xl bg-purple-900/80 hover:bg-purple-800 text-purple-200 text-xs font-semibold"
                    >
                      Archive
                    </button>
                    <button
                      onClick={() => handleBulkAction("TRASH")}
                      disabled={bulkLoading}
                      className="px-3 py-1.5 rounded-xl bg-rose-950/80 hover:bg-rose-900 text-rose-300 text-xs font-semibold border border-rose-800"
                    >
                      Move to Trash
                    </button>
                  </>
                )}
                <button
                  onClick={() => setSelectedJobIds([])}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white text-xs"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by role or company..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && loadJobs()}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={loadJobs}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition"
              >
                Search
              </button>
            </div>
          </div>

          {/* Jobs Table */}
          <div className="rounded-2xl bg-slate-900 border border-slate-800 overflow-hidden shadow-xl">
            <div className="overflow-x-auto w-full min-w-0 max-w-full">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/70 border-b border-slate-800 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="p-4 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={jobs.length > 0 && selectedJobIds.length === jobs.length}
                        onChange={handleToggleSelectAll}
                        className="rounded text-indigo-600 focus:ring-0"
                      />
                    </th>
                    <th className="p-4">Role & Company</th>
                    <th className="p-4">Category & Mode</th>
                    <th className="p-4">Salary</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-center">Stats</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {jobs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        No jobs found in this view.
                      </td>
                    </tr>
                  ) : (
                    jobs.map((job) => (
                      <tr key={job.id} className="hover:bg-slate-850/50 transition">
                        <td className="p-4 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={selectedJobIds.includes(job.id)}
                            onChange={() => handleToggleSelectJob(job.id)}
                            className="rounded text-indigo-600 focus:ring-0"
                          />
                        </td>
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <CompanyLogo company={job.company} size="sm" />
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleToggleFeatured(job)}
                                title={job.featured ? "Featured Job (Click to unfeature)" : "Make Featured"}
                                className={`p-1.5 rounded-lg transition ${
                                  job.featured
                                    ? "text-amber-400 bg-amber-950/60"
                                    : "text-slate-600 hover:text-slate-400"
                                }`}
                              >
                                <Star className={`w-3.5 h-3.5 ${job.featured ? "fill-amber-400" : ""}`} />
                              </button>
                              <button
                                onClick={() => handleToggleReferral(job)}
                                title={job.hasReferral ? "Referral Active (Click to disable)" : "Enable Referral Pass"}
                                className={`p-1.5 rounded-lg transition ${
                                  job.hasReferral
                                    ? "text-emerald-400 bg-emerald-950/60 shadow-[0_0_10px_rgba(16,185,129,0.3)]"
                                    : "text-slate-600 hover:text-slate-400"
                                }`}
                              >
                                <Bell className={`w-3.5 h-3.5 ${job.hasReferral ? "fill-emerald-400 animate-pulse" : ""}`} />
                              </button>
                            </div>
                            <div>
                              <div className="font-semibold text-white hover:text-indigo-300 transition flex items-center gap-2">
                                <Link href={`/jobs/${job.slug}`} target="_blank" className="flex items-center gap-1">
                                  <span>{job.title}</span>
                                  <ExternalLink className="w-3 h-3 text-slate-500" />
                                </Link>
                                {job.hasReferral && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-mono font-bold tracking-wider">
                                    REFERRAL
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                                <span className="text-slate-300 font-medium">{job.company.name}</span>
                                <span>•</span>
                                <span>{job.location}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="p-4">
                          <div className="text-slate-300 font-medium">{job.category?.name || "General"}</div>
                          <div className="text-[10px] text-slate-500">
                            {job.workMode} • {job.experienceLevel}
                          </div>
                        </td>

                        <td className="p-4">
                          <div className="text-slate-300 font-mono text-[11px]">
                            {job.salaryRange || "Not Disclosed"}
                          </div>
                        </td>

                        <td className="p-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              job.status === "PUBLISHED"
                                ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                                : job.status === "DRAFT"
                                ? "bg-slate-800 text-slate-400 border border-slate-700"
                                : job.status === "ARCHIVED"
                                ? "bg-purple-950 text-purple-400 border border-purple-800"
                                : "bg-rose-950 text-rose-400 border border-rose-800"
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                job.status === "PUBLISHED"
                                  ? "bg-emerald-400"
                                  : job.status === "DRAFT"
                                  ? "bg-slate-500"
                                  : job.status === "ARCHIVED"
                                  ? "bg-purple-400"
                                  : "bg-rose-400"
                              }`}
                            />
                            <span>{job.status}</span>
                          </span>
                        </td>

                        <td className="p-4 text-center">
                          <div className="flex items-center justify-center gap-3 text-[11px]">
                            <span title="Views" className="flex items-center gap-1 text-slate-400">
                              <Eye className="w-3 h-3 text-slate-500" />
                              <span>{job.viewCount}</span>
                            </span>
                            <span title="Apply Clicks" className="flex items-center gap-1 text-indigo-300">
                              <ExternalLink className="w-3 h-3 text-indigo-400" />
                              <span>{job.applyClickCount}</span>
                            </span>
                          </div>
                        </td>

                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* View Public Page */}
                            <Link
                              href={`/jobs/${job.slug}`}
                              target="_blank"
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition"
                              title="View Public Job Listing"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>

                            {/* Edit Job Modal */}
                            <button
                              onClick={() => setEditingJob(job)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-900/60 text-slate-300 hover:text-indigo-300 transition"
                              title="Edit Job Opportunity"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>

                            {/* Status Toggle (Publish / Unpublish) */}
                            {job.status !== "TRASH" && job.status !== "DELETED" && (
                              <button
                                onClick={() => handleToggleStatus(job)}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
                                  job.status === "PUBLISHED"
                                    ? "bg-slate-800 hover:bg-slate-700 text-slate-300"
                                    : "bg-emerald-950 hover:bg-emerald-900 text-emerald-300 border border-emerald-800"
                                }`}
                                title={job.status === "PUBLISHED" ? "Unpublish to Draft" : "Publish Listing"}
                              >
                                {job.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                              </button>
                            )}

                            {/* Archive Toggle */}
                            {job.status !== "TRASH" && job.status !== "DELETED" && (
                              <button
                                onClick={() => handleArchiveJob(job)}
                                className={`p-1.5 rounded-lg transition ${
                                  job.status === "ARCHIVED"
                                    ? "bg-purple-950 text-purple-300 border border-purple-800"
                                    : "bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200"
                                }`}
                                title={job.status === "ARCHIVED" ? "Unarchive to Draft" : "Archive Opportunity"}
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {/* Trash/Deleted or Restore / Permanent Delete */}
                            {job.status === "TRASH" || job.status === "DELETED" ? (
                              <>
                                <button
                                  onClick={() => handleRestoreFromTrash(job)}
                                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-emerald-950 text-emerald-300 border border-emerald-900 text-[11px] font-semibold flex items-center gap-1 transition"
                                  title="Restore job to Drafts"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Restore</span>
                                </button>
                                <button
                                  onClick={() => setPermanentDeleteTarget(job)}
                                  className="p-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-300 border border-rose-800 transition"
                                  title="Permanently Delete (HTTP 410 Gone)"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                onClick={() => handleDeleteJob(job)}
                                className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-950/80 text-slate-400 hover:text-rose-300 transition"
                                title="Move to Trash"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                <span>
                  Showing page {page} of {totalPages} ({totalJobsCount} total jobs)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-30"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-30"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SUBMISSIONS MODERATION QUEUE */}
      {tab === "submissions" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Community & Recruiter Submissions</h2>
              <p className="text-xs text-slate-400">
                Review job submissions from community recruiters. 1-click Approve creates an active published listing.
              </p>
            </div>
            <button
              onClick={loadSubmissions}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
            >
              Refresh
            </button>
          </div>

          {submissions.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-slate-900 border border-slate-800 text-slate-400 text-xs">
              No submissions currently in the queue.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 flex flex-col justify-between shadow-xl"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm text-white">{sub.jobTitle}</div>
                        <div className="text-xs font-semibold text-indigo-400">{sub.companyName}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          sub.status === "PENDING"
                            ? "bg-amber-950 text-amber-300 border border-amber-800"
                            : sub.status === "APPROVED"
                            ? "bg-emerald-950 text-emerald-300"
                            : "bg-rose-950 text-rose-300"
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-400 space-y-1">
                      <div>
                        <strong className="text-slate-300">Location:</strong> {sub.location} ({sub.workMode})
                      </div>
                      <div>
                        <strong className="text-slate-300">Experience:</strong> {sub.experience} •{" "}
                        <strong className="text-slate-300">Salary:</strong> {sub.salary || "Not specified"}
                      </div>
                      <div>
                        <strong className="text-slate-300">Submitter:</strong> {sub.submitterName} (
                        <a href={`mailto:${sub.submitterEmail}`} className="text-indigo-400 hover:underline">
                          {sub.submitterEmail}
                        </a>
                        ) — {sub.submitterRole}
                      </div>
                      <div>
                        <strong className="text-slate-300">Apply Link:</strong>{" "}
                        <a
                          href={sub.applicationUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-indigo-400 hover:underline truncate inline-block max-w-[280px] align-bottom"
                        >
                          {sub.applicationUrl}
                        </a>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-[11px] text-slate-300 max-h-32 overflow-y-auto leading-relaxed whitespace-pre-wrap">
                      {sub.jobDescription}
                    </div>
                  </div>

                  {sub.status === "PENDING" && (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                      <button
                        onClick={() => handleModerateSubmission(sub.id, "APPROVE")}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve & Publish</span>
                      </button>
                      <button
                        onClick={() => handleModerateSubmission(sub.id, "REJECT")}
                        className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 text-xs font-bold transition flex items-center justify-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REPORTED LISTINGS */}
      {tab === "reports" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Flagged Job Reports</h2>
              <p className="text-xs text-slate-400">
                User reports for expired openings, broken apply links, or inaccurate salary ranges.
              </p>
            </div>
            <button
              onClick={loadReports}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
            >
              Refresh
            </button>
          </div>

          {reports.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-slate-900 border border-slate-800 text-slate-400 text-xs">
              No reported listings currently pending resolution.
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-rose-950 border border-rose-800 text-rose-300 text-[10px] font-bold uppercase">
                        {rep.reason}
                      </span>
                      <span className="text-xs text-slate-400">
                        Reported {new Date(rep.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-white">
                      {rep.job?.title || "Unknown Job"} —{" "}
                      <span className="text-indigo-400">{rep.job?.company?.name}</span>
                    </div>
                    {rep.details && <p className="text-xs text-slate-300 italic">{rep.details}</p>}
                    {rep.reporterEmail && (
                      <div className="text-[11px] text-slate-500">Reporter: {rep.reporterEmail}</div>
                    )}
                  </div>

                  {rep.status === "PENDING" ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleResolveReport(rep.id, "EXPIRE_JOB")}
                        className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition"
                      >
                        Mark Job Expired
                      </button>
                      <button
                        onClick={() => handleResolveReport(rep.id, "DISMISS")}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                      >
                        Dismiss
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-500 font-semibold">{rep.status}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: ANALYTICS */}
      {tab === "analytics" && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Viewed Jobs */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Eye className="w-4 h-4 text-indigo-400" />
                <span>Top Performing Jobs by Views</span>
              </h3>
              <div className="space-y-3">
                {analytics.topJobs.map((tj, idx) => (
                  <div
                    key={tj.id}
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-850 flex items-center justify-between"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-white flex items-center gap-2">
                        <span className="text-slate-500 font-mono">#{idx + 1}</span>
                        <span>{tj.title}</span>
                      </div>
                      <div className="text-[11px] text-indigo-400">{tj.company.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-bold font-mono text-white">{tj.viewCount} views</div>
                      <div className="text-[10px] text-emerald-400 font-mono">{tj.applyClickCount} apply clicks</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Category Distribution */}
            <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-emerald-400" />
                <span>Category Distribution</span>
              </h3>
              <div className="space-y-2.5">
                {analytics.categories.map((cat) => (
                  <div
                    key={cat.slug}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-850 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-300 font-medium">{cat.name}</span>
                    <span className="font-mono font-bold text-indigo-300">{cat.jobCount} jobs</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: REFERRAL PASS REQUESTS */}
      {tab === "referral-passes" && (
        <ReferralPassRequestsTab />
      )}

      {/* TAB: FOUNDER'S LAUNCH OFFER */}
      {tab === "launch-offer" && (
        <FoundersLaunchOfferAdminTab />
      )}

      {/* TAB: SEARCH INDEXING & SEO */}
      {tab === "indexing" && (
        <JobIndexingTab />
      )}

      {/* CREATE JOB MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-black/90 backdrop-blur-md flex justify-center p-3 sm:p-6 pt-16 sm:pt-20 pb-12">
          <div className="max-w-3xl w-full my-auto max-h-[calc(100vh-6rem)] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Sticky Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900 shrink-0">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-white">Post a Verified Opportunity</h3>
                <p className="text-xs text-slate-400">Published directly to Veyrai Jobs &amp; Internships with AI mock preparation.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition text-lg font-bold"
              >
                &times;
              </button>
            </div>

            {formError && (
              <div className="mx-6 mt-4 p-3 rounded-xl bg-rose-950/80 border border-rose-800 text-rose-300 text-xs shrink-0">
                {formError}
              </div>
            )}

            {/* Scrollable Form Body */}
            <form
              id="create-job-form"
              onSubmit={handleCreateJob}
              className="p-6 overflow-y-auto space-y-5 flex-1 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Job Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Software Engineer - University Graduate"
                    value={createForm.title}
                    onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Company *</label>
                  <select
                    value={createForm.companyId}
                    onChange={(e) => handleSelectCompany(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white"
                  >
                    <option value="">-- Select an Existing Company or Type New Below --</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Or enter new company name..."
                    value={createForm.newCompanyName}
                    onChange={(e) => handleNewCompanyNameChange(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-1.5 text-xs text-slate-300 placeholder-slate-600 mt-1"
                  />
                </div>
              </div>

              {/* Dedicated Company Branding & Logo Discovery Section */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900/90 via-slate-900/60 to-slate-950 border border-indigo-500/20 space-y-4 shadow-inner">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white tracking-tight">Company Branding & Logo</h4>
                      <p className="text-[11px] text-slate-400">
                        Automatic logo discovery from official website or JobPosting structured data.
                      </p>
                    </div>
                  </div>

                  {brandingState.logoStatus === "LOADING" && (
                    <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 text-[10px] font-medium animate-pulse">
                      <RefreshCw className="w-3 h-3 animate-spin text-indigo-400" />
                      <span>Discovering...</span>
                    </span>
                  )}
                </div>

                {/* Company Website URL Input */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      <span>Company Website URL (Optional)</span>
                    </span>
                    <span className="text-[10px] text-indigo-400 font-normal">
                      ⚡ Auto-detects company logo on paste
                    </span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      placeholder="https://company.com"
                      value={brandingState.websiteUrl}
                      onChange={(e) => setBrandingState((prev) => ({ ...prev, websiteUrl: e.target.value }))}
                      onBlur={() => {
                        const trimmed = (brandingState.websiteUrl || "").trim();
                        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                          triggerLogoDiscovery(undefined, trimmed);
                        }
                      }}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData("text")?.trim();
                        if (pasted && (pasted.startsWith("http://") || pasted.startsWith("https://"))) {
                          triggerLogoDiscovery(undefined, pasted);
                        }
                      }}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleManualFetchLogo}
                      disabled={brandingState.logoStatus === "LOADING"}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${brandingState.logoStatus === "LOADING" ? "animate-spin text-indigo-400" : ""}`} />
                      <span>Fetch Logo</span>
                    </button>
                  </div>
                </div>

                {/* Logo Preview & Status Panel */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center p-3.5 rounded-xl bg-black/40 border border-white/5">
                  {/* Logo Preview Box */}
                  <div className="sm:col-span-5 flex items-center gap-3">
                    <div className={`relative w-16 h-16 rounded-2xl ${
                      brandingState.logoUrl && !logoImgError
                        ? createForm.logoBackground === "DARK"
                          ? "bg-[#090d16] border-white/10"
                          : createForm.logoBackground === "TRANSPARENT"
                          ? "bg-slate-900/40 border-white/5"
                          : "bg-white border-slate-200 shadow-sm"
                        : "bg-slate-950 border-white/10"
                    } border flex items-center justify-center p-2 shrink-0 overflow-hidden shadow-md transition-all duration-200`}>
                      {brandingState.logoUrl && !logoImgError ? (
                        <img
                          src={brandingState.logoUrl}
                          alt="Discovered company logo"
                          onError={() => setLogoImgError(true)}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className={`font-mono font-black text-sm ${createForm.logoBackground === "LIGHT" ? "text-slate-800" : "text-slate-400"}`}>
                          {getCompanyInitials(selectedCompany?.name || createForm.newCompanyName || "CO")}
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        {!logoImgError && (brandingState.logoStatus === "FOUND" || brandingState.logoStatus === "VERIFIED") ? (
                          <span className="flex items-center gap-1 text-emerald-400 text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Logo Ready</span>
                          </span>
                        ) : brandingState.logoStatus === "LOADING" ? (
                          <span className="text-indigo-400 text-[11px]">Searching web...</span>
                        ) : logoImgError ? (
                          <span className="text-amber-400 text-[11px]">Initials Fallback</span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Neutral Initials</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 line-clamp-1">
                        {brandingState.logoSourceType ? `Source: ${brandingState.logoSourceType.replace(/_/g, " ")}` : "Initials fallback"}
                      </div>
                      {brandingState.lastFetchedAt && (
                        <div className="text-[9px] text-slate-500 font-mono">
                          Last fetched: {brandingState.lastFetchedAt}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions: Upload & Fetch Info */}
                  <div className="sm:col-span-7 flex flex-wrap items-center justify-start sm:justify-end gap-2">
                    <input
                      type="file"
                      ref={logoFileInputRef}
                      onChange={handleManualLogoUpload}
                      accept="image/png,image/jpeg,image/svg+xml,image/webp"
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => logoFileInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <UploadCloud className="w-3.5 h-3.5 text-slate-400" />
                      <span>Upload Logo</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleFetchCompanyInfo}
                      disabled={companyInfoPreview.loading}
                      className="px-3 py-1.5 rounded-xl bg-indigo-950/40 hover:bg-indigo-900/50 text-indigo-300 border border-indigo-500/30 text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Fetch Company Info</span>
                    </button>
                  </div>
                </div>

                {/* Logo Background Contrast Toggle */}
                <div className="pt-2.5 border-t border-white/5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-slate-300">
                      Logo Card Background Contrast:
                    </label>
                    <span className="text-[10px] text-slate-400">
                      White for dark logos, dark for white/bright logos
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setCreateForm((prev) => ({ ...prev, logoBackground: "LIGHT" }))}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                        createForm.logoBackground === "LIGHT"
                          ? "bg-white text-slate-900 border-white shadow-md ring-2 ring-indigo-500/50"
                          : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-400" />
                      <span>White (Default)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateForm((prev) => ({ ...prev, logoBackground: "DARK" }))}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                        createForm.logoBackground === "DARK"
                          ? "bg-slate-950 text-white border-indigo-500 shadow-md ring-2 ring-indigo-500/50"
                          : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-black border border-slate-600" />
                      <span>Dark / Black</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateForm((prev) => ({ ...prev, logoBackground: "TRANSPARENT" }))}
                      className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                        createForm.logoBackground === "TRANSPARENT"
                          ? "bg-indigo-950/60 text-indigo-300 border-indigo-500 shadow-md ring-2 ring-indigo-500/50"
                          : "bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-transparent border border-dashed border-slate-400" />
                      <span>Transparent</span>
                    </button>
                  </div>
                </div>

                {/* Status / Guidance Message */}
                {brandingState.message && (
                  <div className={`p-2.5 rounded-xl text-[11px] leading-relaxed flex items-center gap-2 ${
                    brandingState.logoStatus === "FOUND" || brandingState.logoStatus === "VERIFIED"
                      ? "bg-emerald-950/40 border border-emerald-500/20 text-emerald-300"
                      : brandingState.logoStatus === "NOT_FOUND"
                      ? "bg-amber-950/40 border border-amber-500/20 text-amber-300"
                      : "bg-slate-950 border border-white/5 text-slate-400"
                  }`}>
                    <Info className="w-3.5 h-3.5 shrink-0" />
                    <span>{brandingState.message}</span>
                  </div>
                )}
              </div>

              {/* Multi-Category Selection */}
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="text-slate-200 font-bold text-xs flex items-center gap-1.5">
                      <span>Assigned Categories *</span>
                      <span className="text-slate-400 font-normal text-[11px]">(Click tags to select multiple)</span>
                    </label>
                    <p className="text-[11px] text-slate-400">
                      Job postings can belong to multiple categories (e.g. Internships + Software Engineering). The first tag is marked Primary.
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-mono text-[10px]">
                    {createCategoryIds.length} Selected
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  {categories.map((c) => {
                    const isSelected = createCategoryIds.includes(c.id);
                    const isPrimary = createCategoryIds[0] === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setCreateCategoryIds((prev) => {
                            if (prev.includes(c.id)) {
                              if (prev.length === 1) return prev; // keep at least 1
                              const updated = prev.filter((id) => id !== c.id);
                              setCreateForm((f) => ({ ...f, categoryId: updated[0] || "" }));
                              return updated;
                            } else {
                              const updated = [...prev, c.id];
                              setCreateForm((f) => ({ ...f, categoryId: updated[0] || c.id }));
                              return updated;
                            }
                          });
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                          isSelected
                            ? isPrimary
                              ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
                              : "bg-indigo-600/30 text-indigo-200 border border-indigo-500/40"
                            : "bg-slate-950 text-slate-400 border border-slate-800 hover:text-white hover:border-slate-700"
                        }`}
                      >
                        {isSelected && (
                          <span className={`w-1.5 h-1.5 rounded-full ${isPrimary ? "bg-amber-400" : "bg-indigo-400"}`} />
                        )}
                        <span>{c.name}</span>
                        {isPrimary && (
                          <span className="text-[9px] uppercase tracking-wider px-1 py-0.2 rounded bg-amber-500/30 text-amber-200 ml-0.5 font-bold">
                            Primary
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Role Core Attributes (3 columns) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Employment Type</label>
                  <select
                    value={createForm.employmentType}
                    onChange={(e) => setCreateForm({ ...createForm, employmentType: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white"
                  >
                    <option value="FULL_TIME">Full-Time</option>
                    <option value="INTERNSHIP">Internship</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="PART_TIME">Part-Time</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Work Mode</label>
                  <select
                    value={createForm.workMode}
                    onChange={(e) => setCreateForm({ ...createForm, workMode: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white"
                  >
                    <option value="NOT_SPECIFIED">Work Mode Not Specified</option>
                    <option value="ONSITE">On-Site</option>
                    <option value="HYBRID">Hybrid</option>
                    <option value="REMOTE">Remote</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-slate-300 font-semibold">Experience Level</label>
                  <select
                    value={createForm.experienceLevel}
                    onChange={(e) => setCreateForm({ ...createForm, experienceLevel: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white"
                  >
                    <option value="NOT_SPECIFIED">Experience Not Specified</option>
                    <option value="INTERNSHIP">Internship / Students</option>
                    <option value="FRESHER">Students / Freshers</option>
                    <option value="ZERO_TO_ONE">0 – 1 Years</option>
                    <option value="ONE_TO_THREE">1 – 3 Years</option>
                    <option value="THREE_TO_FIVE">3 – 5 Years</option>
                    <option value="FIVE_PLUS">5+ Years</option>
                  </select>
                </div>
              </div>

              {/* Location & Structured Address Card (Google JobPosting Compliance) */}
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-indigo-400" />
                    <span className="text-xs font-bold text-white uppercase tracking-wider">
                      Location & Structured Address
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-medium">
                      Google JobPosting
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {createForm.workMode === "REMOTE" ? "100% Remote / Telecommute" : "Onsite / Hybrid Workplace"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-slate-300 text-[11px] font-semibold">Display Location *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Bengaluru, India or Remote, India"
                      value={createForm.location}
                      onChange={(e) => setCreateForm({ ...createForm, location: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                    />
                    <p className="text-[10px] text-slate-500">Summary location shown on cards and page header.</p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-slate-300 text-[11px] font-semibold">Salary / Stipend</label>
                    <input
                      type="text"
                      placeholder="e.g. ₹10,00,000 - ₹18,00,000 / year"
                      value={createForm.salaryRange}
                      onChange={(e) => setCreateForm({ ...createForm, salaryRange: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>

                {createForm.workMode === "REMOTE" ? (
                  <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/20 space-y-2">
                    <div className="flex items-center gap-2 text-indigo-300 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Google Remote JobPosting Schema (TELECOMMUTE)</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Per Google Search Central guidelines, 100% remote listings omit physical street addresses and emit <code className="text-indigo-300 bg-indigo-950/60 px-1 py-0.5 rounded">jobLocationType: "TELECOMMUTE"</code> with applicant country requirements.
                    </p>
                    <div className="pt-1">
                      <label className="text-slate-300 text-[11px] font-medium block mb-1">
                        Applicant Country / Region Requirement
                      </label>
                      <input
                        type="text"
                        placeholder="India"
                        value={createForm.applicantLocationRequirements}
                        onChange={(e) => setCreateForm({ ...createForm, applicantLocationRequirements: e.target.value })}
                        className="w-full max-w-xs bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1 border-t border-slate-800/80">
                    <div className="text-[11px] text-slate-400">
                      PostalAddress properties for Google Search Console (resolves missing streetAddress, addressRegion, postalCode):
                    </div>

                    <div className="space-y-1">
                      <label className="text-slate-300 text-[11px] font-medium flex items-center justify-between">
                        <span>Street Address (Optional — only if official building/campus is known)</span>
                        <span className="text-slate-500 text-[10px]">Leave blank if unverified</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. John F. Welch Technology Centre, EPIP Phase II, Whitefield"
                        value={createForm.streetAddress}
                        onChange={(e) => setCreateForm({ ...createForm, streetAddress: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-600"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-slate-300 text-[11px] font-medium">City / Locality</label>
                        <input
                          type="text"
                          placeholder="e.g. Bengaluru"
                          value={createForm.addressLocality}
                          onChange={(e) => setCreateForm({ ...createForm, addressLocality: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-slate-300 text-[11px] font-medium">State / Region</label>
                        <input
                          type="text"
                          placeholder="e.g. Karnataka"
                          list="indian-states-list-create"
                          value={createForm.addressRegion}
                          onChange={(e) => setCreateForm({ ...createForm, addressRegion: e.target.value })}
                          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                        <datalist id="indian-states-list-create">
                          {INDIAN_STATES.map((s) => (
                            <option key={s} value={s} />
                          ))}
                        </datalist>
                      </div>

                      <div className="space-y-1">
                        <label className="text-slate-300 text-[11px] font-medium flex items-center justify-between">
                          <span>Postal / PIN Code</span>
                          {createForm.postalCode && !isValidPostalCode(createForm.postalCode, createForm.addressCountry) && (
                            <span className="text-amber-400 text-[10px]">Must be 6 digits</span>
                          )}
                        </label>
                        <input
                          type="text"
                          maxLength={10}
                          placeholder="e.g. 560066"
                          value={createForm.postalCode}
                          onChange={(e) => setCreateForm({ ...createForm, postalCode: e.target.value })}
                          className={`w-full bg-slate-950 border rounded-xl px-3 py-1.5 text-xs text-white ${
                            createForm.postalCode && !isValidPostalCode(createForm.postalCode, createForm.addressCountry)
                              ? "border-amber-500"
                              : "border-slate-700"
                          }`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span>Country: <strong className="text-slate-300">{createForm.addressCountry || "IN"}</strong></span>
                      <span className="text-emerald-400/90 font-mono text-[10px]">
                        Structured: {[createForm.streetAddress, createForm.addressLocality, createForm.addressRegion, createForm.postalCode, createForm.addressCountry || "IN"].filter(Boolean).join(", ") || "City & Region"}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Application Method & Flow Configuration */}
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3.5">
                <div>
                  <label className="text-slate-200 font-bold text-xs flex items-center gap-1.5">
                    <span>Application Mode & Flow *</span>
                  </label>
                  <p className="text-[11px] text-slate-400">
                    Choose candidate application method. Direct external portal, email submissions, or exclusive Veyrai referral passes.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setCreateForm({ ...createForm, applicationType: "EXTERNAL" })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      createForm.applicationType === "EXTERNAL"
                        ? "bg-indigo-600/20 border-indigo-500 text-white shadow-sm"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-indigo-300 mb-1">
                      <Globe className="w-4 h-4" />
                      <span>Career Portal URL</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      Candidate redirects to company ATS, Lever, Greenhouse, or Workday.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCreateForm({ ...createForm, applicationType: "EMAIL" })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      createForm.applicationType === "EMAIL"
                        ? "bg-emerald-600/20 border-emerald-500 text-white shadow-sm"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-emerald-300 mb-1">
                      <Mail className="w-4 h-4" />
                      <span>Direct Email Apply</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      Company accepts resumes via email without career URL (e.g. careers@company.com).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCreateForm({ ...createForm, applicationType: "REFERRAL_ONLY", hasReferral: true })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      createForm.applicationType === "REFERRAL_ONLY"
                        ? "bg-amber-600/20 border-amber-500 text-white shadow-sm"
                        : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-amber-300 mb-1">
                      <Bell className="w-4 h-4" />
                      <span>Exclusive Referral Only</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      Disables external redirect button. Candidates apply via Veyrai Referral Pass.
                    </p>
                  </button>
                </div>

                {createForm.applicationType === "EXTERNAL" && (
                  <div className="space-y-1.5 pt-1">
                    <label className="text-slate-300 font-semibold text-xs flex items-center justify-between">
                      <span>Official Application URL *</span>
                      <span className="text-[11px] text-slate-400 font-normal">Candidate redirects to this URL</span>
                    </label>
                    <input
                      type="url"
                      required
                      placeholder="https://company.com/careers/job/..."
                      value={createForm.applicationUrl}
                      onChange={(e) => setCreateForm({ ...createForm, applicationUrl: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                )}

                {createForm.applicationType === "EMAIL" && (
                  <div className="space-y-1.5 pt-1">
                    <label className="text-slate-300 font-semibold text-xs flex items-center justify-between">
                      <span>Official Careers / Hiring Email *</span>
                      <span className="text-[11px] text-slate-400 font-normal">Recipients will send CVs here</span>
                    </label>
                    <input
                      type="email"
                      required
                      placeholder="careers@company.com or hiring@company.com"
                      value={createForm.applicationEmail}
                      onChange={(e) => setCreateForm({ ...createForm, applicationEmail: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-white placeholder-slate-600 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                )}

                {createForm.applicationType === "REFERRAL_ONLY" && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block font-semibold mb-0.5">Top-tier Platform Referral Flow Active:</strong>
                      <span>The external redirect link is disabled. Candidates will review requirements and apply directly through Veyrai&apos;s verified Referral Pass flow.</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-300 font-semibold">About the Role *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Summarize the primary scope of this role..."
                  value={createForm.aboutRole}
                  onChange={(e) => setCreateForm({ ...createForm, aboutRole: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-white"
                />
              </div>

              {/* Dynamic Job Description Builder & Custom Sections */}
              <div className="pt-4 border-t border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-white flex items-center gap-2">
                      <span>Job Description Sections &amp; Custom Icons</span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-[10px] font-mono">
                        {createSections.length} Sections
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Author responsibilities, qualifications, custom sections, and icons specifically for this opportunity.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowCreatePreview(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Live Preview</span>
                  </button>
                </div>

                <JobSectionBuilder
                  sections={createSections}
                  onChange={setCreateSections}
                />
              </div>

              {createForm.applicationType === "REFERRAL_ONLY" ? (
                <div className="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/20 space-y-3">
                  <div className="flex items-center gap-2">
                    <Bell className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-amber-300 font-semibold text-xs">
                      Exclusive Referral Opportunity Enabled (Direct Veyrai Referral Pass)
                    </span>
                  </div>
                  <div>
                    <label className="text-slate-400 font-medium block mb-1 text-[11px]">
                      Referral Instructions or Screening Criteria (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Direct team referral available. Must have completed 1 mock interview."
                      value={createForm.referralNote}
                      onChange={(e) => setCreateForm({ ...createForm, referralNote: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-500/20 space-y-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={createForm.hasReferral}
                      onChange={(e) => setCreateForm({ ...createForm, hasReferral: e.target.checked })}
                      className="rounded text-emerald-500 focus:ring-emerald-500"
                    />
                    <span className="text-emerald-300 font-semibold flex items-center gap-1.5 text-xs">
                      <Bell className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Employee / Alumni Referral Open for this opening</span>
                    </span>
                  </label>

                  {createForm.hasReferral && (
                    <div>
                      <label className="text-slate-400 font-medium block mb-1 text-[11px]">
                        Referral Instructions or Screen Notes (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Direct senior engineer referral available"
                        value={createForm.referralNote}
                        onChange={(e) => setCreateForm({ ...createForm, referralNote: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white"
                      />
                    </div>
                  )}
                </div>
              )}

            </form>

            {/* Sticky Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-800 bg-slate-950/90 flex items-center justify-between shrink-0">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  form="create-job-form"
                  checked={createForm.featured}
                  onChange={(e) => setCreateForm({ ...createForm, featured: e.target.checked })}
                  className="rounded text-indigo-600 focus:ring-0"
                />
                <span className="text-slate-300 font-semibold text-xs">Feature this job on homepage</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreatePreview(true)}
                  className="px-4 py-2 rounded-xl bg-indigo-950 hover:bg-indigo-900 text-indigo-300 border border-indigo-700/50 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Preview</span>
                </button>
                <LoadingButton
                  type="submit"
                  form="create-job-form"
                  isLoading={submitting}
                  loadingText="Publishing Listing..."
                  variant="primary"
                  size="sm"
                  className="px-5 py-2 font-bold text-xs shadow-md shadow-indigo-600/30"
                >
                  Publish Job Listing
                </LoadingButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Job Live Preview Modal */}
      {showCreatePreview && (
        <JobDetailLivePreviewModal
          isOpen={true}
          onClose={() => setShowCreatePreview(false)}
          jobData={{
            title: createForm.title || "Job Title",
            companyName:
              createForm.newCompanyName ||
              companies.find((c) => c.id === createForm.companyId)?.name ||
              "Company",
            location: createForm.location,
            workMode: createForm.workMode,
            streetAddress: createForm.streetAddress,
            addressLocality: createForm.addressLocality,
            addressRegion: createForm.addressRegion,
            postalCode: createForm.postalCode,
            addressCountry: createForm.addressCountry,
            applicantLocationRequirements: createForm.applicantLocationRequirements,
            employmentType: createForm.employmentType,
            experienceLevel: createForm.experienceLevel,
            salaryRange: createForm.salaryRange,
            aboutRole: createForm.aboutRole,
            hasReferral: createForm.applicationType === "REFERRAL_ONLY" ? true : createForm.hasReferral,
            referralNote: createForm.referralNote,
            applicationType: createForm.applicationType,
            applicationUrl: createForm.applicationType === "EXTERNAL" ? createForm.applicationUrl : undefined,
            applicationEmail: createForm.applicationType === "EMAIL" ? createForm.applicationEmail : undefined,
            sections: createSections,
          }}
        />
      )}

      {/* Company Information Confirmation Modal */}
      {companyInfoPreview.isOpen && (
        <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl relative">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Import Company Information</h3>
                  <p className="text-xs text-slate-400">Review publicly extracted information from official metadata.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompanyInfoPreview({ isOpen: false, loading: false, data: null })}
                className="text-slate-400 hover:text-white p-1"
              >
                ✕
              </button>
            </div>

            {companyInfoPreview.loading ? (
              <div className="py-12 text-center space-y-3">
                <RefreshCw className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
                <p className="text-xs text-slate-300">Scanning official website and structured metadata...</p>
              </div>
            ) : companyInfoPreview.data ? (
              <div className="space-y-4 text-xs">
                {/* Logo & Name Header */}
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-950 border border-white/5">
                  <div className={`w-14 h-14 rounded-xl ${
                    companyInfoPreview.data.logoUrl
                      ? "bg-white border-slate-200 shadow-sm"
                      : "bg-slate-900 border-white/10"
                  } border flex items-center justify-center p-2 shrink-0 overflow-hidden`}>
                    {companyInfoPreview.data.logoUrl ? (
                      <img
                        src={companyInfoPreview.data.logoUrl}
                        alt="Discovered logo"
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="font-mono font-bold text-slate-400">
                        {getCompanyInitials(companyInfoPreview.data.name || "Company")}
                      </span>
                    )}
                  </div>
                  <div>
                    <h4 className="font-bold text-white text-sm">{companyInfoPreview.data.name || "Unknown Company"}</h4>
                    <p className="text-[11px] text-slate-400">{companyInfoPreview.data.websiteUrl || "No website detected"}</p>
                  </div>
                </div>

                {/* Details list */}
                <div className="space-y-2 p-3 rounded-2xl bg-slate-950/60 border border-white/5 text-slate-300">
                  {companyInfoPreview.data.description && (
                    <div>
                      <span className="font-semibold text-slate-400 block mb-0.5">Description:</span>
                      <p className="text-slate-300 text-[11px] leading-relaxed line-clamp-3">
                        {companyInfoPreview.data.description}
                      </p>
                    </div>
                  )}
                  {companyInfoPreview.data.industry && (
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Industry:</span>
                      <span className="text-slate-200 font-medium">{companyInfoPreview.data.industry}</span>
                    </div>
                  )}
                  {companyInfoPreview.data.headquarters && (
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">Headquarters:</span>
                      <span className="text-slate-200 font-medium">{companyInfoPreview.data.headquarters}</span>
                    </div>
                  )}
                  {companyInfoPreview.data.linkedinUrl && (
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-400">LinkedIn:</span>
                      <span className="text-indigo-400 truncate max-w-xs">{companyInfoPreview.data.linkedinUrl}</span>
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-indigo-950/20 border border-indigo-500/20 text-[11px] text-indigo-300 flex items-start gap-2">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Note: Applying this information only updates the company profile. It will never modify your job description, role requirements, or salary.
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setCompanyInfoPreview({ isOpen: false, loading: false, data: null })}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApplyCompanyInfo(companyInfoPreview.data)}
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30"
                  >
                    Apply to Company Record
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center space-y-2">
                <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                <p className="text-xs text-slate-300">No public company profile metadata could be discovered.</p>
                <button
                  type="button"
                  onClick={() => setCompanyInfoPreview({ isOpen: false, loading: false, data: null })}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SMART PASTE JOB MODAL */}
      {showSmartPasteModal && (
        <SmartPasteJobModal
          isOpen={showSmartPasteModal}
          onClose={() => setShowSmartPasteModal(false)}
          onSuccess={(newJob, message) => {
            setShowSmartPasteModal(false);
            setActionSuccess(message);
            loadJobs();
            loadOverviewAndMeta();
            setTimeout(() => setActionSuccess(null), 4000);
          }}
          companies={companies}
          categories={categories}
          existingJobs={jobs}
        />
      )}

      {/* EDIT JOB MODAL */}
      {editingJob && (
        <EditJobModal
          job={editingJob}
          isOpen={Boolean(editingJob)}
          onClose={() => setEditingJob(null)}
          onSuccess={(updatedJob, message) => {
            setEditingJob(null);
            setActionSuccess(message);
            loadJobs();
            loadOverviewAndMeta();
            setTimeout(() => setActionSuccess(null), 3500);
          }}
          companies={companies}
          categories={categories}
        />
      )}

      {/* PERMANENT DELETE CONFIRMATION MODAL */}
      {permanentDeleteTarget && (
        <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-rose-900/80 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-rose-950 border border-rose-800 text-rose-400 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-bold text-white">Permanently Delete Opportunity</h3>
              <p className="text-xs text-rose-300">
                This action is IRREVERSIBLE.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 space-y-1.5 leading-relaxed">
              <p>
                Deleting <strong className="text-white">&ldquo;{permanentDeleteTarget.title}&rdquo;</strong> will:
              </p>
              <ul className="list-disc list-inside space-y-0.5 text-slate-300">
                <li>Permanently remove the listing and relations from database</li>
                <li>Invalidate public URLs and return <strong className="text-amber-300">HTTP 404 Not Found</strong></li>
                <li>Submit <strong className="text-indigo-300">URL_DELETED</strong> to Google Indexing API</li>
              </ul>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] text-slate-400 block">
                Type the job title to confirm: <span className="text-white font-mono">{permanentDeleteTarget.title}</span>
              </label>
              <input
                type="text"
                placeholder={permanentDeleteTarget.title}
                value={confirmDeleteInput}
                onChange={(e) => setConfirmDeleteInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setPermanentDeleteTarget(null);
                  setConfirmDeleteInput("");
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmDeleteInput.trim().toLowerCase() !== permanentDeleteTarget.title.trim().toLowerCase()}
                onClick={handleConfirmPermanentDelete}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-lg shadow-rose-600/30 disabled:opacity-40 transition"
              >
                Permanently Delete (410)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
