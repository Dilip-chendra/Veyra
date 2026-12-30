"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sparkles,
  LayoutDashboard,
  Video,
  Code,
  Layers,
  Users,
  Building2,
  Settings,
  LogOut,
  User,
  Menu,
  X,
  FileText,
  TrendingUp,
  History,
  ShieldAlert,
  Share2,
  Briefcase,
  Gift,
  ChevronDown,
  Mail,
  Terminal,
} from "lucide-react";
import { UserSession } from "@/types";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { FoundingAccessAnnouncementBar } from "@/components/promotions/FoundingAccessAnnouncementBar";
import {
  AUTH_PREP_ACTIVE_PREFIXES,
  AUTH_PREP_LINKS,
  AUTH_PRIMARY_LINKS,
  type AuthenticatedNavItem,
} from "@/lib/navigation/navRegistry";

export interface NavbarProps {
  initialSession?: UserSession | null;
}

export const Navbar: React.FC<NavbarProps> = ({ initialSession = null }) => {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<UserSession | null>(initialSession || null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [practiceOpen, setPracticeOpen] = useState<boolean>(false);
  const [adminMenuOpen, setAdminMenuOpen] = useState<boolean>(false);
  const [publicMenuOpen, setPublicMenuOpen] = useState<"platform" | "solutions" | "careers" | null>(null);
  const [scrolled, setScrolled] = useState(false);

  const lastSessionCheckRef = React.useRef<number>(initialSession ? Date.now() : 0);
  const navRootRef = React.useRef<HTMLDivElement>(null);

  // Hydration-safe initial session sync
  useEffect(() => {
    if (initialSession) {
      setSession(initialSession);
      lastSessionCheckRef.current = Date.now();
      try {
        localStorage.setItem("veyra_user", JSON.stringify(initialSession));
      } catch (e) {}
    } else if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("veyra_user");
        if (saved) {
          setSession(JSON.parse(saved));
        }
      } catch (e) {}
    }
  }, [initialSession]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPublicMenuOpen(null);
        setPracticeOpen(false);
        setAdminMenuOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (navRootRef.current && !navRootRef.current.contains(e.target as Node)) {
        setPublicMenuOpen(null);
        setPracticeOpen(false);
        setAdminMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  useEffect(() => {
    setPracticeOpen(false);
    setAdminMenuOpen(false);
    setPublicMenuOpen(null);
    setMobileMenuOpen(false);

    // Avoid firing /api/auth/session on every public route change when unauthenticated or freshly verified
    const hasCachedUser = (() => {
      try {
        return Boolean(localStorage.getItem("veyra_user"));
      } catch {
        return false;
      }
    })();

    const isProtectedWorkspaceRoute = [
      "/dashboard",
      "/admin",
      "/org",
      "/company",
      "/interviews",
      "/profile",
      "/settings",
      "/onboarding",
      "/sessions",
      "/projects",
      "/progress",
      "/resumes",
      "/resume-intelligence",
      "/coding",
      "/system-design",
    ].some((prefix) => pathname.startsWith(prefix));

    if (!initialSession && !hasCachedUser && !isProtectedWorkspaceRoute) {
      return;
    }

    // Throttle redundant background session checks to once every 45s on soft navigation
    const nowMs = Date.now();
    if (nowMs - lastSessionCheckRef.current < 45_000) {
      return;
    }
    lastSessionCheckRef.current = nowMs;

    fetch("/api/auth/session")
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data?.user) {
          setSession(data.user);
          try {
            localStorage.setItem("veyra_user", JSON.stringify(data.user));
          } catch (e) {}
        } else {
          setSession(null);
          try {
            localStorage.removeItem("veyra_user");
          } catch (e) {}
        }
      })
      .catch(() => {});
  }, [pathname, initialSession]);

  useEffect(() => {
    const handleAuthChange = () => {
      try {
        const saved = localStorage.getItem("veyra_user");
        setSession(saved ? JSON.parse(saved) : null);
      } catch (e) {}
    };
    window.addEventListener("storage", handleAuthChange);
    window.addEventListener("veyra_auth_change", handleAuthChange);
    return () => {
      window.removeEventListener("storage", handleAuthChange);
      window.removeEventListener("veyra_auth_change", handleAuthChange);
    };
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    try {
      localStorage.removeItem("veyra_user");
      window.dispatchEvent(new Event("veyra_auth_change"));
    } catch (e) {}
    setSession(null);
    window.location.href = "/";
  };

  // Do not render standard navbar inside full-screen live interview rooms, Edge shells, dedicated tenant portals, demo previews, or public verification views
  if (
    pathname.includes("/live") || pathname === "/edge-shell/interview-live" ||
    pathname === "/edge-shell/org-portal" ||
    pathname === "/edge-shell/demo-preview" ||
    pathname === "/edge-shell/verify-report" ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/demo/") ||
    pathname.startsWith("/verify/report/")
  ) {
    return null;
  }

  const iconMap: Record<AuthenticatedNavItem["iconName"], typeof LayoutDashboard> = {
    "layout-dashboard": LayoutDashboard,
    briefcase: Briefcase,
    gift: Gift,
    history: History,
    code: Code,
    terminal: Terminal,
    layers: Layers,
    "file-text": FileText,
    users: Users,
    "trending-up": TrendingUp,
    "building-2": Building2,
  };

  const primaryLinks = AUTH_PRIMARY_LINKS.map((item) => ({
    ...item,
    icon: iconMap[item.iconName],
  }));

  const prepLinks = AUTH_PREP_LINKS.map((item) => ({
    ...item,
    icon: iconMap[item.iconName],
  }));

  const isPrepActive = AUTH_PREP_ACTIVE_PREFIXES.some((p) =>
    pathname.startsWith(p)
  );

  const emailNorm = typeof session?.email === "string" ? session.email.trim().toLowerCase() : "";
  const isAuthorizedFounder = emailNorm === "dilip.madagari@gmail.com";
  const hasLeadershipAccess = isAuthorizedFounder;

  const showAnnouncement =
    !session &&
    (pathname === "/" || pathname === "/pricing" || pathname === "/about" || pathname === "/students");

  return (
    <div ref={navRootRef} className="fixed top-0 left-0 right-0 z-50">
      {showAnnouncement && <FoundingAccessAnnouncementBar />}
      <nav
        className={`w-full transition-all duration-300 ${
          scrolled || (pathname && pathname !== "/")
            ? "bg-[#06070d]/95 backdrop-blur-xl border-b border-white/10 shadow-lg shadow-black/40"
            : "bg-transparent"
        }`}
      >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <Link href={session ? "/dashboard" : "/"} className="flex items-center group shrink-0">
          <BrandLogo size={32} />
        </Link>

        {/* Desktop Nav Links */}
        <div className="hidden lg:flex items-center gap-1.5">
          {session ? (
            <>
              {primaryLinks.map((link) => {
                const Icon = link.icon;
                const isActive = pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                      isActive
                        ? "bg-slate-800 text-white border border-slate-700/80 shadow-sm"
                        : "text-slate-400 hover:text-white hover:bg-slate-900"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{link.label}</span>
                    {link.isNew && (
                      <span className="px-1.5 py-0.2 text-[9px] bg-emerald-500/20 text-emerald-300 rounded font-mono font-bold tracking-wider">
                        NEW
                      </span>
                    )}
                  </Link>
                );
              })}

              {/* Practice Dropdown */}
              <div
                className="relative"
                onMouseEnter={() => setPracticeOpen(true)}
                onMouseLeave={() => setPracticeOpen(false)}
              >
                <button
                  type="button"
                  onClick={() => setPracticeOpen(!practiceOpen)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                    isPrepActive
                      ? "bg-slate-800 text-indigo-300 border border-slate-700/80 shadow-sm"
                      : "text-slate-400 hover:text-white hover:bg-slate-900"
                  }`}
                >
                  <Code className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Interview Prep</span>
                  <ChevronDown
                    className={`w-3 h-3 transition-transform duration-200 ${
                      practiceOpen ? "rotate-180 text-indigo-400" : "text-slate-500"
                    }`}
                  />
                </button>

                {practiceOpen && (
                  <div className="absolute top-full left-0 mt-1 w-64 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-2 space-y-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                    {prepLinks.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = pathname.startsWith(sub.href);
                      return (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setPracticeOpen(false)}
                          className={`flex items-start gap-3 p-2 rounded-xl transition ${
                            isSubActive ? "bg-slate-800 text-white" : "hover:bg-slate-800/60 text-slate-300"
                          }`}
                        >
                          <div className="p-1.5 rounded-lg bg-slate-800 border border-slate-700/60 text-indigo-400 mt-0.5 shrink-0">
                            <SubIcon className="w-3.5 h-3.5" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-white">{sub.label}</div>
                            <div className="text-[10px] text-slate-400 leading-snug">{sub.desc}</div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Employer & Organization Link */}
              <Link
                href={session.orgId ? "/org" : "/company"}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  pathname.startsWith("/company") || pathname.startsWith("/org")
                    ? "bg-slate-800 text-white border border-slate-700/80 shadow-sm"
                    : "text-slate-400 hover:text-white hover:bg-slate-900"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>{session.orgId ? "Organization" : "Employer"}</span>
              </Link>

              {/* Founder & Co-Founder Leadership Hub Dropdown */}
              {hasLeadershipAccess && (
                <div
                  className="relative ml-1 pl-2 border-l border-slate-800"
                  onMouseEnter={() => setAdminMenuOpen(true)}
                  onMouseLeave={() => setAdminMenuOpen(false)}
                >
                  <button
                    type="button"
                    onClick={() => setAdminMenuOpen(!adminMenuOpen)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                      pathname.startsWith("/admin")
                        ? "bg-indigo-950 text-indigo-300 border border-indigo-700 shadow-md shadow-indigo-500/20"
                        : "text-indigo-400 hover:text-indigo-200 hover:bg-indigo-950/40"
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{isAuthorizedFounder ? "Founder Hub" : "Co-Founder Hub"}</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <ChevronDown
                      className={`w-3 h-3 transition-transform duration-200 ${
                        adminMenuOpen ? "rotate-180 text-indigo-400" : "text-slate-500"
                      }`}
                    />
                  </button>

                  {adminMenuOpen && (
                    <div className="absolute top-full right-0 mt-1 w-64 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-800 shadow-2xl p-2 space-y-1 z-50 animate-in fade-in zoom-in-95 duration-150">
                      <Link
                        href="/admin/jobs"
                        onClick={() => setAdminMenuOpen(false)}
                        className="flex items-center gap-2.5 p-2 rounded-xl text-xs text-emerald-300 hover:bg-emerald-950/40 transition"
                      >
                        <div className="p-1.5 rounded-lg bg-emerald-950/80 border border-emerald-800 text-emerald-400 shrink-0">
                          <Briefcase className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="font-bold text-white">Jobs Command Center</div>
                          <div className="text-[10px] text-slate-400">Post &amp; verify opportunities</div>
                        </div>
                      </Link>

                      {/* 3 Restricted Admin Modules: Rendered strictly for platform Founder / Owner */}
                      {isAuthorizedFounder && (
                        <>
                          <Link
                            href="/admin/referrals"
                            onClick={() => setAdminMenuOpen(false)}
                            className="flex items-center gap-2.5 p-2 rounded-xl text-xs text-indigo-300 hover:bg-indigo-950/40 transition"
                          >
                            <div className="p-1.5 rounded-lg bg-indigo-950/80 border border-indigo-800 text-indigo-400 shrink-0">
                              <Share2 className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="font-bold text-white">Referrals &amp; Affiliates</div>
                              <div className="text-[10px] text-slate-400">Manage creator links &amp; rewards</div>
                            </div>
                          </Link>

                          <Link
                            href="/admin/campaigns"
                            onClick={() => setAdminMenuOpen(false)}
                            className="flex items-center gap-2.5 p-2 rounded-xl text-xs text-purple-300 hover:bg-purple-950/40 transition"
                          >
                            <div className="p-1.5 rounded-lg bg-purple-950/80 border border-purple-800 text-purple-400 shrink-0">
                              <Mail className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="font-bold text-white">Member Announcements</div>
                              <div className="text-[10px] text-slate-400">Bulk email campaign console</div>
                            </div>
                          </Link>

                          <Link
                            href="/admin/partner-studio"
                            onClick={() => setAdminMenuOpen(false)}
                            className="flex items-center gap-2.5 p-2 rounded-xl text-xs text-[#FFE57F] hover:bg-amber-950/40 transition"
                          >
                            <div className="p-1.5 rounded-lg bg-amber-950/80 border border-amber-700 text-[#FFE57F] shrink-0">
                              <Sparkles className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="font-bold text-white">Partner Studio</div>
                              <div className="text-[10px] text-slate-400">Free limits, telemetry &amp; partners</div>
                            </div>
                          </Link>

                          <Link
                            href="/admin/organisations"
                            onClick={() => setAdminMenuOpen(false)}
                            className="flex items-center gap-2.5 p-2 rounded-xl text-xs text-amber-300 hover:bg-amber-950/40 transition"
                          >
                            <div className="p-1.5 rounded-lg bg-amber-950/80 border border-amber-800 text-amber-400 shrink-0">
                              <Building2 className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="font-bold text-white">Platform Requests</div>
                              <div className="text-[10px] text-slate-400">Set up platform onboarding queue</div>
                            </div>
                          </Link>

                          <Link
                            href="/admin"
                            onClick={() => setAdminMenuOpen(false)}
                            className="flex items-center gap-2.5 p-2 rounded-xl text-xs text-slate-300 hover:bg-slate-800 transition border-t border-slate-800/80 pt-2"
                          >
                            <div className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 shrink-0">
                              <ShieldAlert className="w-3.5 h-3.5" />
                            </div>
                            <div>
                              <div className="font-bold text-white">Platform Observability</div>
                              <div className="text-[10px] text-slate-400">Health, latency &amp; audit logs</div>
                            </div>
                          </Link>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div
              className="flex items-center gap-1 lg:gap-2 xl:gap-3 text-xs lg:text-[13px] font-medium text-slate-300"
              onMouseLeave={() => setPublicMenuOpen(null)}
            >
              {/* Platform Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPublicMenuOpen(publicMenuOpen === "platform" ? null : "platform")}
                  onMouseEnter={() => setPublicMenuOpen("platform")}
                  aria-expanded={publicMenuOpen === "platform"}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    ["/students", "/ai-mock-interview", "/coding-interview", "/system-design-interview", "/tools"].includes(pathname)
                      ? "text-white bg-slate-800/80"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/40"
                  }`}
                >
                  <span>Platform</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>
                <div
                  aria-hidden={publicMenuOpen !== "platform"}
                  className={`absolute top-full left-0 mt-2 w-[500px] bg-[#070910]/95 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl shadow-black/80 p-6 z-50 grid grid-cols-12 gap-6 transition-all duration-150 ${
                    publicMenuOpen === "platform"
                      ? "opacity-100 visible pointer-events-auto translate-y-0"
                      : "opacity-0 invisible pointer-events-none -translate-y-1"
                  }`}
                >
                    <div className="col-span-5 border-r border-white/10 pr-4 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-indigo-400">
                          CORE ENGINE
                        </div>
                        <div className="text-lg font-black uppercase tracking-tight leading-tight text-white">
                          REAL-TIME VOICE &amp;{" "}
                          <span className="font-serif italic font-normal text-[#FFE57F]">
                            CODE DEPTH.
                          </span>
                        </div>
                      </div>
                      <Link
                        href="/students"
                        onClick={() => setPublicMenuOpen(null)}
                        className="text-[11px] font-mono uppercase tracking-wider text-cyan-300 hover:text-white underline underline-offset-4"
                      >
                        For Candidates →
                      </Link>
                    </div>
                    <div className="col-span-7 grid grid-cols-1 gap-3">
                      <Link href="/students" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">01 · Individual Practice Hub</div>
                        <div className="text-[11px] text-slate-400">Founding access &amp; structured mock loops</div>
                      </Link>
                      <Link href="/ai-mock-interview" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">02 · AI Voice Interviews</div>
                        <div className="text-[11px] text-slate-400">Sub-200ms conversational interrogation</div>
                      </Link>
                      <Link href="/coding-interview" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">03 · Coding &amp; System Design</div>
                        <div className="text-[11px] text-slate-400">Live execution &amp; architecture defense</div>
                      </Link>
                      <Link href="/tools" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">04 · Browser Compilers</div>
                        <div className="text-[11px] text-slate-400">Java 22, Python 3, C, C++20, JavaScript</div>
                      </Link>
                      <Link href="/resume-intelligence" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">05 · Resume Intelligence</div>
                        <div className="text-[11px] text-slate-400">6-dim ATS scoring &amp; Voice Resume Advisor</div>
                      </Link>
                    </div>
                  </div>
              </div>

              {/* Solutions Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPublicMenuOpen(publicMenuOpen === "solutions" ? null : "solutions")}
                  onMouseEnter={() => setPublicMenuOpen("solutions")}
                  aria-expanded={publicMenuOpen === "solutions"}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    pathname.startsWith("/business") || pathname.startsWith("/solutions") || pathname.startsWith("/partners")
                      ? "text-white bg-slate-800/80"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/40"
                  }`}
                >
                  <span>Solutions</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>
                <div
                  aria-hidden={publicMenuOpen !== "solutions"}
                  className={`absolute top-full left-0 mt-2 w-[560px] bg-[#070910]/95 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl shadow-black/80 p-6 z-50 grid grid-cols-12 gap-6 transition-all duration-150 ${
                    publicMenuOpen === "solutions"
                      ? "opacity-100 visible pointer-events-auto translate-y-0"
                      : "opacity-0 invisible pointer-events-none -translate-y-1"
                  }`}
                >
                    <div className="col-span-5 border-r border-white/10 pr-4 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-emerald-300">
                          FOR ORGANIZATIONS
                        </div>
                        <div className="text-lg font-black uppercase tracking-tight leading-tight text-white">
                          SCREENING AT{" "}
                          <span className="font-serif italic font-normal text-[#FFE57F]">
                            ENGINEERING SCALE.
                          </span>
                        </div>
                      </div>
                      <Link
                        href="/business"
                        onClick={() => setPublicMenuOpen(null)}
                        className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 hover:text-white underline underline-offset-4"
                      >
                        Veyrai For Business →
                      </Link>
                    </div>
                    <div className="col-span-7 grid grid-cols-1 gap-2.5">
                      <Link href="/solutions/education" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">01 · Universities &amp; Colleges</div>
                        <div className="text-[11px] text-slate-400">Batch placement prep &amp; scorecards</div>
                      </Link>
                      <Link href="/solutions/training" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">02 · Coaching &amp; Training Academies</div>
                        <div className="text-[11px] text-slate-400">24/7 coding &amp; oral mock readiness</div>
                      </Link>
                      <Link href="/solutions/recruitment" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">03 · Recruitment &amp; Staffing</div>
                        <div className="text-[11px] text-slate-400">Pre-vet applicants with verbatim proof</div>
                      </Link>
                      <Link href="/solutions/enterprise" onClick={() => setPublicMenuOpen(null)} className="group block py-1">
                        <div className="text-xs font-bold text-white group-hover:text-[#FFE57F] transition-colors">04 · Enterprise Engineering</div>
                        <div className="text-[11px] text-slate-400">Custom leveling &amp; dedicated organisation workspaces</div>
                      </Link>
                      <Link href="/partners" onClick={() => setPublicMenuOpen(null)} className="group block pt-2 border-t border-white/10">
                        <div className="text-xs font-bold text-indigo-300 group-hover:text-[#FFE57F] transition-colors">05 · Partners &amp; Resellers →</div>
                      </Link>
                      <Link href="/developers" onClick={() => setPublicMenuOpen(null)} className="group block pt-1">
                        <div className="text-xs font-bold text-cyan-300 group-hover:text-[#FFE57F] transition-colors">06 · Developer API Portal →</div>
                      </Link>
                    </div>
                  </div>
              </div>

              {/* Own Brand / Custom Platform Link */}
              <Link
                href="/white-label"
                className={`px-2.5 py-1.5 rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                  pathname.startsWith("/white-label")
                    ? "text-[#FFE57F] bg-amber-500/15"
                    : "text-amber-200 hover:text-white hover:bg-slate-800/40"
                }`}
              >
                <span>Your Studio</span>
                <span className="px-1.5 py-0.5 text-[9px] bg-amber-500/20 text-amber-200 rounded font-mono font-bold tracking-wider">
                  STUDIO
                </span>
              </Link>

              {/* Careers & Jobs Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPublicMenuOpen(publicMenuOpen === "careers" ? null : "careers")}
                  onMouseEnter={() => setPublicMenuOpen("careers")}
                  aria-expanded={publicMenuOpen === "careers"}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-emerald-300 hover:text-white hover:bg-slate-800/40 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Jobs &amp; Prep</span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </button>
                <div
                  aria-hidden={publicMenuOpen !== "careers"}
                  className={`absolute top-full left-0 mt-1.5 w-64 bg-[#0b101d] border border-white/15 rounded-2xl shadow-2xl p-2 z-50 transition-all duration-150 ${
                    publicMenuOpen === "careers"
                      ? "opacity-100 visible pointer-events-auto translate-y-0"
                      : "opacity-0 invisible pointer-events-none -translate-y-1"
                  }`}
                >
                    <Link href="/jobs" onClick={() => setPublicMenuOpen(null)} className="block px-3 py-2 rounded-xl hover:bg-white/5 transition-colors">
                      <div className="text-xs font-bold text-emerald-300">Jobs &amp; Internships</div>
                      <div className="text-[11px] text-slate-400">Verified hiring opportunities</div>
                    </Link>
                    <Link href="/ai-interview" onClick={() => setPublicMenuOpen(null)} className="block px-3 py-2 rounded-xl hover:bg-white/5 transition-colors">
                      <div className="text-xs font-semibold text-white">AI Interview Guide</div>
                      <div className="text-[11px] text-slate-400">How adaptive evaluations work</div>
                    </Link>
                    <Link href="/refer-and-earn" onClick={() => setPublicMenuOpen(null)} className="block px-3 py-2 rounded-xl hover:bg-white/5 transition-colors">
                      <div className="text-xs font-semibold text-indigo-300">Refer &amp; Earn</div>
                      <div className="text-[11px] text-slate-400">Unlock free interview credits</div>
                    </Link>
                    <Link href="/blog" onClick={() => setPublicMenuOpen(null)} className="block px-3 py-2 rounded-xl hover:bg-white/5 transition-colors">
                      <div className="text-xs font-semibold text-white">Engineering Blog &amp; FAQ</div>
                      <div className="text-[11px] text-slate-400">Guides &amp; readiness checklists</div>
                    </Link>
                  </div>
              </div>

              <Link href="/pricing" className="px-2 py-1.5 hover:text-white transition-colors whitespace-nowrap">
                Pricing
              </Link>
              <Link href="/about" className="px-2 py-1.5 hover:text-white transition-colors whitespace-nowrap hidden xl:inline-block">
                Company
              </Link>
            </div>
          )}
        </div>

        {/* Auth / Action Area */}
        <div className="hidden md:flex items-center gap-3">
          {session ? (
            <div className="flex items-center gap-3">
              <Link
                href="/interviews/new"
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all hover:shadow-indigo-600/30"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Start Interview</span>
              </Link>

              <Link
                href="/profile"
                className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
                title="Profile & Knowledge Model"
              >
                <User className="w-4 h-4" />
              </Link>

              <Link
                href="/settings"
                className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors"
                title="Settings & Privacy"
              >
                <Settings className="w-4 h-4" />
              </Link>

              <button
                onClick={handleLogout}
                className="p-2 text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 rounded-lg transition-colors"
                title="Sign Out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/login"
                className="px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 rounded-lg transition-colors whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-lg transition-colors whitespace-nowrap hidden xl:inline-block"
              >
                Free Practice
              </Link>
              <Link
                href="/book-demo"
                className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-md shadow-indigo-600/20 transition-colors whitespace-nowrap"
              >
                Request Demo
              </Link>
            </div>
          )}
        </div>

        {/* Mobile & Tablet menu button */}
        <div className="lg:hidden flex items-center">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-slate-400 hover:text-slate-200 rounded-lg touch-manipulation cursor-pointer"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-slate-900 border-b border-slate-800 px-4 py-3 space-y-2 max-h-[calc(100dvh-6rem)] overflow-y-auto">
          {session ? (
            <>
              <div className="space-y-1">
                {primaryLinks.map((link) => (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 rounded-lg font-medium"
                  >
                    <span className="flex items-center gap-2">
                      <link.icon className="w-4 h-4 text-indigo-400" />
                      <span>{link.label}</span>
                    </span>
                    {link.isNew && (
                      <span className="px-1.5 py-0.2 text-[9px] bg-emerald-500/20 text-emerald-300 rounded font-mono font-bold">
                        NEW
                      </span>
                    )}
                  </Link>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-1">
                <div className="text-[10px] uppercase font-bold text-slate-500 px-3 tracking-wider">
                  Interview Preparation
                </div>
                {prepLinks.map((sub) => (
                  <Link
                    key={sub.href}
                    href={sub.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 rounded-lg"
                  >
                    <sub.icon className="w-4 h-4 text-indigo-400" />
                    <span>{sub.label}</span>
                  </Link>
                ))}
                <Link
                  href={session.orgId ? "/org" : "/company"}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 rounded-lg"
                >
                  <Building2 className="w-4 h-4 text-indigo-400" />
                  <span>{session.orgId ? "Organization" : "Employer"}</span>
                </Link>
              </div>

              {hasLeadershipAccess && (
                <div className="pt-2 border-t border-slate-800 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-500 px-3 tracking-wider">
                    {isAuthorizedFounder ? "Founder & Admin" : "Co-Founder Admin"}
                  </div>
                  <Link
                    href="/admin/jobs"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-emerald-300 hover:bg-emerald-950/40 rounded-lg font-medium"
                  >
                    <Briefcase className="w-4 h-4 text-emerald-400" />
                    <span>Jobs Command Center</span>
                  </Link>

                  {/* 3 Restricted Admin Modules: Rendered strictly for platform Founder / Owner */}
                  {isAuthorizedFounder && (
                    <>
                      <Link
                        href="/admin/referrals"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-indigo-300 hover:bg-indigo-950/40 rounded-lg font-medium"
                      >
                        <Share2 className="w-4 h-4 text-indigo-400" />
                        <span>Referrals & Affiliates</span>
                      </Link>
                      <Link
                        href="/admin/campaigns"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-purple-300 hover:bg-purple-950/40 rounded-lg font-medium"
                      >
                        <Mail className="w-4 h-4 text-purple-400" />
                        <span>Member Announcements</span>
                      </Link>
                      <Link
                        href="/admin/organisations"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-amber-300 hover:bg-amber-950/40 rounded-lg font-medium"
                      >
                        <Building2 className="w-4 h-4 text-amber-400" />
                        <span>Platform Requests</span>
                      </Link>
                      <Link
                        href="/admin"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 rounded-lg"
                      >
                        <ShieldAlert className="w-4 h-4 text-slate-400" />
                        <span>Admin Observability</span>
                      </Link>
                    </>
                  )}
                </div>
              )}
              <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                <div className="flex items-center gap-4">
                  <Link
                    href="/profile"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Profile
                  </Link>
                  <Link
                    href="/settings"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Settings
                  </Link>
                </div>
                <button
                  onClick={handleLogout}
                  className="text-xs text-rose-400 hover:text-rose-300 font-semibold"
                >
                  Sign Out
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-1 pt-1">
              <div className="pb-2 mb-1 border-b border-slate-800 flex flex-col gap-2">
                <Link
                  href="/book-demo"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2 text-sm text-white bg-indigo-600 rounded-lg font-semibold"
                >
                  Request Demo
                </Link>
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-center py-2 text-sm text-slate-300 bg-slate-800 rounded-lg"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-center py-2 text-sm text-white bg-white/10 rounded-lg font-semibold"
                  >
                    Free Practice
                  </Link>
                </div>
              </div>

              <div className="px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
                Business &amp; Your Brand
              </div>
              <Link href="/white-label" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-amber-200 font-bold hover:bg-slate-800 rounded-lg flex items-center justify-between">
                <span>Your Own Branded Platform</span>
                <span className="px-1.5 py-0.5 text-[9px] bg-amber-500/20 text-amber-200 rounded font-mono">NEW</span>
              </Link>
              <Link href="/white-label/demo" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-indigo-300 font-semibold hover:bg-slate-800 rounded-lg">
                Interactive Brand Studio
              </Link>
              <Link href="/business" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-emerald-300 font-semibold hover:bg-slate-800 rounded-lg">
                Veyrai for Business
              </Link>
              <Link href="/solutions/education" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Universities &amp; Colleges</Link>
              <Link href="/solutions/recruitment" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Recruitment &amp; Enterprise</Link>
              <Link href="/partners" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Partners &amp; Resellers</Link>

              <div className="px-3 pt-2 pb-1 text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400 border-t border-slate-800/80">
                Individuals &amp; Practice
              </div>
              <Link href="/students" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-cyan-300 font-semibold hover:bg-slate-800 rounded-lg">For Students &amp; Engineers</Link>
              <Link href="/jobs" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-emerald-300 font-bold hover:bg-slate-800 rounded-lg flex items-center justify-between">
                <span>Jobs &amp; Internships</span>
                <span className="px-1.5 py-0.5 text-[9px] bg-emerald-500/20 text-emerald-300 rounded font-mono">NEW</span>
              </Link>
              <Link href="/refer-and-earn" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-indigo-300 font-semibold hover:bg-slate-800 rounded-lg">
                Refer &amp; Earn
              </Link>
              <Link href="/ai-mock-interview" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">AI Mock Interview</Link>
              <Link href="/tools" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Online Compilers</Link>
              <Link href="/pricing" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Pricing</Link>
              <Link href="/blog" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800 rounded-lg">Blog</Link>
              <Link href="/about" onClick={() => setMobileMenuOpen(false)} className="px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-800 rounded-lg">About Veyrai</Link>
            </div>
          )}
        </div>
      )}
    </nav>
    </div>
  );
};
