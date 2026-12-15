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
  const [scrolled, setScrolled] = useState(false);

  const lastSessionCheckRef = React.useRef<number>(initialSession ? Date.now() : 0);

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
    setPracticeOpen(false);
    setAdminMenuOpen(false);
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
      "/company",
      "/interviews",
      "/profile",
      "/settings",
      "/onboarding",
      "/sessions",
      "/projects",
      "/progress",
      "/resumes",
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

  // Do not render standard navbar inside the full-screen live interview room or its Edge shell
  if (pathname.includes("/live") || pathname === "/edge-shell/interview-live") return null;

  const primaryLinks = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/jobs", label: "Jobs & Internships", icon: Briefcase, isNew: true },
    { href: "/refer-and-earn", label: "Refer & Earn", icon: Gift },
  ];

  const prepLinks = [
    { href: "/sessions", label: "Mock Sessions", desc: "Past & active interview sessions", icon: History },
    { href: "/coding", label: "Live Coding IDE", desc: "Algorithms & data structures", icon: Code },
    { href: "/tools", label: "Online Compilers", desc: "Fast browser sandbox (Java, C, Python, JS, C++)", icon: Terminal },
    { href: "/system-design", label: "System Design", desc: "Interactive architectural whiteboard", icon: Layers },
    { href: "/panel", label: "Interview Panel", desc: "Behavioral & HR rounds", icon: Users },
    { href: "/progress", label: "Readiness Tracker", desc: "Skill benchmark radar", icon: TrendingUp },
  ];

  const isPrepActive = ["/sessions", "/coding", "/system-design", "/panel", "/progress"].some((p) =>
    pathname.startsWith(p)
  );

  const emailNorm = typeof session?.email === "string" ? session.email.trim().toLowerCase() : "";
  const isAuthorizedFounder = emailNorm === "dilip.madagari@gmail.com";
  const isAuthorizedCoFounder =
    !isAuthorizedFounder &&
    (session?.role === "COFOUNDER" || emailNorm === "sudhavalli.ommurali@gmail.com");
  const hasLeadershipAccess = isAuthorizedFounder || isAuthorizedCoFounder;

  const showAnnouncement =
    !session && (pathname === "/" || pathname === "/pricing" || pathname === "/about");

  return (
    <div className="fixed top-0 left-0 right-0 z-50">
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

              {/* Employer Link */}
              <Link
                href="/company"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  pathname.startsWith("/company")
                    ? "bg-slate-800 text-white border border-slate-700/80 shadow-sm"
                    : "text-slate-400 hover:text-white hover:bg-slate-900"
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Employer</span>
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
            <div className="flex items-center gap-3 lg:gap-4 xl:gap-6 text-xs lg:text-[13px] font-medium text-slate-300">
              <Link
                href="/jobs"
                className="hover:text-white transition-colors flex items-center gap-1.5 text-emerald-400 font-semibold whitespace-nowrap"
              >
                <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
                <span>Jobs & Internships</span>
                <span className="px-1.5 py-0.5 text-[9px] bg-emerald-500/20 text-emerald-300 rounded font-mono font-bold tracking-wider">
                  NEW
                </span>
              </Link>
              <Link
                href="/refer-and-earn"
                className="hover:text-white transition-colors flex items-center gap-1.5 text-indigo-300 font-medium whitespace-nowrap"
              >
                <Gift className="w-3.5 h-3.5 text-indigo-400" />
                <span>Refer & Earn</span>
              </Link>
              <Link href="/ai-mock-interview" className="hover:text-white transition-colors whitespace-nowrap hidden sm:inline-block">
                AI Interviews
              </Link>
              <Link href="/technical-ai-interview" className="hover:text-white transition-colors whitespace-nowrap hidden xl:inline-block">
                Technical
              </Link>
              <Link href="/coding-interview" className="hover:text-white transition-colors whitespace-nowrap hidden xl:inline-block">
                Coding
              </Link>
              <Link href="/tools" className="hover:text-white transition-colors whitespace-nowrap hidden lg:inline-block">
                Compilers
              </Link>
              <Link href="/system-design-interview" className="hover:text-white transition-colors whitespace-nowrap hidden 2xl:inline-block">
                System Design
              </Link>
              <Link href="/pricing" className="hover:text-white transition-colors whitespace-nowrap">
                Pricing
              </Link>
              <Link href="/blog" className="hover:text-white text-slate-400 transition-colors whitespace-nowrap hidden lg:inline-block">
                Blog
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
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="px-3.5 py-1.5 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-900 rounded-lg transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-md shadow-indigo-600/20 transition-colors"
              >
                Get Started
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
        <div className="lg:hidden bg-slate-900 border-b border-slate-800 px-4 py-3 space-y-2 max-h-[85vh] overflow-y-auto">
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
                  href="/company"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 rounded-lg"
                >
                  <Building2 className="w-4 h-4 text-indigo-400" />
                  <span>Employer</span>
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
            <div className="flex flex-col gap-2 pt-2">
              <Link href="/jobs" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-emerald-300 font-bold hover:bg-slate-800 rounded-lg flex items-center justify-between">
                <span>Jobs & Internships</span>
                <span className="px-1.5 py-0.2 text-[9px] bg-emerald-500/20 text-emerald-300 rounded font-mono">NEW</span>
              </Link>
              <Link href="/refer-and-earn" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-indigo-300 font-semibold hover:bg-slate-800 rounded-lg">
                Refer & Earn (Free Interviews)
              </Link>
              <Link href="/ai-mock-interview" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-200 font-semibold hover:bg-slate-800 rounded-lg">AI Mock Interview</Link>
              <Link href="/ai-interview-practice" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Interview Practice</Link>
              <Link href="/technical-ai-interview" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Technical Interview</Link>
              <Link href="/coding-interview" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Coding Interview</Link>
              <Link href="/tools" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-cyan-300 font-medium hover:bg-slate-800 rounded-lg flex items-center justify-between">
                <span>Online Compilers</span>
                <span className="px-1.5 py-0.5 text-[9px] bg-cyan-500/20 text-cyan-300 rounded font-mono font-bold tracking-wider">NEW</span>
              </Link>
              <Link href="/system-design-interview" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">System Design Interview</Link>
              <Link href="/pricing" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 rounded-lg">Pricing</Link>
              <Link href="/blog" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 rounded-lg">Blog</Link>
              <Link href="/faq" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-400 hover:bg-slate-800 rounded-lg">FAQ</Link>
              <Link href="/about" onClick={() => setMobileMenuOpen(false)} className="px-3 py-2 text-sm text-slate-400 hover:bg-slate-800 rounded-lg">About</Link>
              <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2 text-sm text-slate-300 bg-slate-800 rounded-lg"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full text-center py-2 text-sm text-white bg-indigo-600 rounded-lg font-semibold"
                >
                  Get Started
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </nav>
    </div>
  );
};
