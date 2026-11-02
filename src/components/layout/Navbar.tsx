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
} from "lucide-react";
import { UserSession } from "@/types";
import { BrandLogo } from "@/components/ui/BrandLogo";

export interface NavbarProps {
  initialSession?: UserSession | null;
}

export const Navbar: React.FC<NavbarProps> = ({ initialSession = null }) => {
  const pathname = usePathname();
  const router = useRouter();
  const [session, setSession] = useState<UserSession | null>(() => {
    if (initialSession) return initialSession;
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("veyra_user");
        if (saved) return JSON.parse(saved);
      } catch (e) {}
    }
    return null;
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (initialSession) {
      setSession(initialSession);
      try {
        localStorage.setItem("veyra_user", JSON.stringify(initialSession));
      } catch (e) {}
    }
  }, [initialSession]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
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
  }, [pathname]);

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

  // Do not render standard navbar inside the full-screen live interview room
  if (pathname.includes("/live")) return null;

  const navLinks = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/jobs", label: "Jobs & Internships", icon: Briefcase },
    { href: "/refer-and-earn", label: "Refer & Earn", icon: Gift },
    { href: "/sessions", label: "Sessions", icon: History },
    { href: "/coding", label: "Coding", icon: Code },
    { href: "/system-design", label: "Whiteboard", icon: Layers },
    { href: "/panel", label: "Panel", icon: Users },
    { href: "/progress", label: "Progress", icon: TrendingUp },
    { href: "/company", label: "Employer", icon: Building2 },
  ];

  const isFounderOrAdmin =
    session?.role === "ADMIN" ||
    (typeof session?.email === "string" && session.email.toLowerCase() === "dilip.madagari@gmail.com");

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled || (pathname && pathname !== "/")
          ? "bg-[#06070d]/95 backdrop-blur-xl border-b border-white/10 shadow-lg shadow-black/40"
          : "bg-transparent"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <Link href={session ? "/dashboard" : "/"} className="flex items-center group">
          <BrandLogo size={32} />
        </Link>

        {/* Desktop Nav Links */}
        <div className="hidden md:flex items-center gap-1">
          {session ? (
            <>
              {navLinks.map((link) => {
                const Icon = link.icon;
                const isActive = pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      isActive
                        ? "bg-slate-800 text-indigo-300 border border-slate-700/80"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{link.label}</span>
                  </Link>
                );
              })}

              {isFounderOrAdmin && (
                <div className="flex items-center gap-1 ml-1.5 pl-2 border-l border-slate-800">
                  <Link
                    href="/admin/jobs"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      pathname.startsWith("/admin/jobs")
                        ? "bg-emerald-950 text-emerald-300 border border-emerald-750 shadow-sm shadow-emerald-500/20"
                        : "text-emerald-400 hover:text-emerald-200 hover:bg-emerald-950/40"
                    }`}
                    title="Veyrai Jobs Command Console"
                  >
                    <Briefcase className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Jobs</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  </Link>
                  <Link
                    href="/admin/referrals"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      pathname.startsWith("/admin/referrals")
                        ? "bg-indigo-950 text-indigo-300 border border-indigo-700 shadow-sm shadow-indigo-500/20"
                        : "text-indigo-400 hover:text-indigo-200 hover:bg-indigo-950/40"
                    }`}
                    title="Referral & Affiliate Tracking Dashboard"
                  >
                    <Share2 className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Referrals</span>
                  </Link>
                  <Link
                    href="/admin"
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      pathname === "/admin"
                        ? "bg-purple-950/80 text-purple-300 border border-purple-800/80"
                        : "text-purple-400 hover:text-purple-200 hover:bg-purple-950/40"
                    }`}
                    title="Platform Health & Security Console"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-purple-400" />
                    <span>Admin</span>
                  </Link>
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

        {/* Mobile menu button */}
        <div className="md:hidden flex items-center">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 text-slate-400 hover:text-slate-200 rounded-lg"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-slate-900 border-b border-slate-800 px-4 py-3 space-y-2">
          {session ? (
            <>
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 rounded-lg"
                >
                  {link.label}
                </Link>
              ))}

              {isFounderOrAdmin && (
                <div className="pt-2 border-t border-slate-800 space-y-1">
                  <div className="text-[10px] uppercase font-bold text-slate-500 px-3 tracking-wider">
                    Founder & Admin
                  </div>
                  <Link
                    href="/admin/jobs"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-emerald-300 hover:bg-emerald-950/40 rounded-lg font-medium"
                  >
                    <Briefcase className="w-4 h-4 text-emerald-400" />
                    <span>Jobs Command Center</span>
                  </Link>
                  <Link
                    href="/admin/referrals"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-indigo-300 hover:bg-indigo-950/40 rounded-lg font-medium"
                  >
                    <Share2 className="w-4 h-4 text-indigo-400" />
                    <span>Referrals & Affiliates</span>
                  </Link>
                  <Link
                    href="/admin"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 text-sm text-purple-300 hover:bg-purple-950/40 rounded-lg"
                  >
                    <ShieldAlert className="w-4 h-4 text-purple-400" />
                    <span>Admin Observability</span>
                  </Link>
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
  );
};
