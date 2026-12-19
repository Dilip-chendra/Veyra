"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { resolveAuthAwareOrgCta } from "@/lib/navigation/navRegistry";

interface AuthAwareOrgLinkProps {
  href: string;
  label: string;
  focus?: "api" | "brand" | "assessments";
  className?: string;
  children?: (resolved: { href: string; label: string }) => React.ReactNode;
}

export const AuthAwareOrgLink: React.FC<AuthAwareOrgLinkProps> = ({
  href,
  label,
  focus,
  className,
  children,
}) => {
  const [resolved, setResolved] = useState<{ href: string; label: string }>({
    href,
    label,
  });

  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem("veyra_user");
        if (!raw) {
          setResolved({ href, label });
          return;
        }
        const parsed = JSON.parse(raw);
        const next = resolveAuthAwareOrgCta({
          baseHref: href,
          defaultLabel: label,
          focus,
          sessionUser: parsed,
        });
        setResolved({ href: next.href, label: next.label });
      } catch {
        setResolved({ href, label });
      }
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("veyra_auth_change", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("veyra_auth_change", sync);
    };
  }, [href, label, focus]);

  return (
    <Link href={resolved.href} className={className}>
      {children ? children(resolved) : resolved.label}
    </Link>
  );
};
