"use client";

import React from "react";
import { Loader2, CheckCircle2, AlertCircle, LucideIcon } from "lucide-react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "danger"
  | "emerald"
  | "amber"
  | "ghost";

export type ButtonSize = "sm" | "md" | "lg";

export interface LoadingButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingText?: string;
  isSuccess?: boolean;
  successText?: string;
  isError?: boolean;
  errorText?: string;
  icon?: LucideIcon;
  iconPosition?: "left" | "right";
  fullWidth?: boolean;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30 border border-indigo-500/40 focus:ring-indigo-500",
  secondary:
    "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 focus:ring-slate-400",
  outline:
    "bg-transparent hover:bg-slate-800/60 text-slate-300 border border-slate-700/80 focus:ring-slate-500",
  danger:
    "bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/30 border border-rose-500/40 focus:ring-rose-500",
  emerald:
    "bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/30 border border-emerald-500/40 focus:ring-emerald-500",
  amber:
    "bg-amber-600 hover:bg-amber-500 text-white shadow-md shadow-amber-600/30 border border-amber-500/40 focus:ring-amber-500",
  ghost:
    "bg-transparent hover:bg-slate-800/50 text-slate-400 hover:text-white border-transparent focus:ring-slate-500",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs rounded-lg gap-1.5 min-h-[32px]",
  md: "px-4 py-2.5 text-xs sm:text-sm rounded-xl gap-2 min-h-[40px]",
  lg: "px-6 py-3.5 text-sm sm:text-base rounded-2xl gap-2.5 min-h-[48px]",
};

export const LoadingButton = React.forwardRef<HTMLButtonElement, LoadingButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      isLoading = false,
      loadingText = "Processing...",
      isSuccess = false,
      successText = "Completed",
      isError = false,
      errorText,
      icon: Icon,
      iconPosition = "left",
      fullWidth = false,
      disabled,
      className = "",
      children,
      onClick,
      ...props
    },
    ref
  ) => {
    const isInteractiveDisabled = disabled || isLoading;

    return (
      <button
        ref={ref}
        disabled={isInteractiveDisabled}
        aria-busy={isLoading}
        onClick={onClick}
        className={`inline-flex items-center justify-center font-semibold transition-all duration-150 select-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[#06070d] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100 ${
          variantStyles[variant]
        } ${sizeStyles[size]} ${fullWidth ? "w-full" : ""} ${className}`}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-current" />
            <span className="truncate">{loadingText}</span>
          </>
        ) : isSuccess ? (
          <>
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 animate-in zoom-in-75 duration-150" />
            <span className="truncate">{successText}</span>
          </>
        ) : isError ? (
          <>
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 animate-in zoom-in-75 duration-150" />
            <span className="truncate">{errorText || children}</span>
          </>
        ) : (
          <>
            {Icon && iconPosition === "left" && <Icon className="w-4 h-4 shrink-0" />}
            <span>{children}</span>
            {Icon && iconPosition === "right" && <Icon className="w-4 h-4 shrink-0" />}
          </>
        )}
      </button>
    );
  }
);

LoadingButton.displayName = "LoadingButton";
