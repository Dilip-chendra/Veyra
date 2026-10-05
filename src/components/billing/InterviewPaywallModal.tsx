"use client";

import React, { useState } from "react";
import { X, Sparkles, Shield, Check, Lock, Loader2, CreditCard, ArrowRight } from "lucide-react";
import { loadRazorpayScript } from "@/components/checkout/RazorpayCheckoutButton";

interface InterviewPaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  subtitle?: string;
}

export function InterviewPaywallModal({
  isOpen,
  onClose,
  onSuccess,
  title = "Unlock Your Next Interview",
  subtitle = "You've completed your 3 free interviews. Unlock another full-length session for just ₹95.",
}: InterviewPaywallModalProps) {
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handlePayment = async () => {
    setError(null);
    setLoading(true);

    try {
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        throw new Error("Unable to load Razorpay checkout SDK. Please check your internet connection.");
      }

      // 1. Create order on server (enforces 9500 paise = ₹95 INR)
      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const orderData = await res.json();
      if (!res.ok || !orderData.order_id) {
        throw new Error(orderData.error || "Failed to initialize payment order.");
      }

      const keyId =
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        orderData.key_id ||
        "rzp_test_Tk2xTo5xAuGiZx";

      // 2. Open Razorpay Checkout modal
      const options = {
        key: keyId,
        amount: orderData.amount, // 9500 paise
        currency: orderData.currency || "INR",
        name: "Veyra AI",
        description: "1 Full-Length AI Interview Credit",
        order_id: orderData.order_id,
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          setVerifying(true);
          try {
            // 3. Verify payment signature on server & grant 1 interview credit
            const verifyRes = await fetch("/api/payments/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (verifyRes.ok && verifyData.success) {
              setLoading(false);
              setVerifying(false);
              onSuccess();
            } else {
              throw new Error(verifyData.error || "Payment signature verification failed.");
            }
          } catch (verifyErr: any) {
            setError(verifyErr.message || "Failed to confirm payment verification.");
            setLoading(false);
            setVerifying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
          },
        },
        theme: {
          color: "#6366f1", // Indigo theme
        },
      };

      const rzpInstance = new (window as any).Razorpay(options);
      rzpInstance.on("payment.failed", (failData: any) => {
        setError(failData?.error?.description || "Payment failed. Please try again.");
        setLoading(false);
      });

      rzpInstance.open();
    } catch (err: any) {
      setError(err.message || "An error occurred during checkout.");
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-zinc-950 border border-zinc-800 rounded-2xl shadow-2xl p-6 md:p-8 text-zinc-100 overflow-hidden">
        {/* Ambient background glow */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-violet-600/20 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          disabled={loading || verifying}
          className="absolute top-5 right-5 p-2 text-zinc-400 hover:text-zinc-200 rounded-lg hover:bg-zinc-800/60 transition disabled:opacity-40"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Badge */}
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 mb-4">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Pay-Per-Interview Access</span>
        </div>

        {/* Title & Subtitle */}
        <h2 className="text-xl md:text-2xl font-bold tracking-tight text-white mb-2">
          {title}
        </h2>
        <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
          {subtitle}
        </p>

        {/* Pricing Card */}
        <div className="bg-zinc-900/80 border border-zinc-800/80 rounded-xl p-5 mb-6">
          <div className="flex items-baseline justify-between mb-4">
            <div>
              <div className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
                Single Session Pass
              </div>
              <div className="text-2xl font-extrabold text-white mt-0.5">
                ₹95 <span className="text-xs font-normal text-zinc-400">INR / interview</span>
              </div>
            </div>
            <div className="px-2.5 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
              No subscription
            </div>
          </div>

          <div className="space-y-2.5 text-xs text-zinc-300">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>1 Full-length adaptive AI technical or behavioral interview</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Live interactive whiteboard & coding environment</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Real-time human-like speech STT/TTS synthesis</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Comprehensive rubric scorecard, analytics & diagnostic feedback</span>
            </div>
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Credit valid indefinitely until consumed</span>
            </div>
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs flex items-start gap-2">
            <X className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Action Button */}
        <button
          onClick={handlePayment}
          disabled={loading || verifying}
          className="w-full py-3.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 disabled:opacity-50 text-white shadow-lg shadow-indigo-600/30 transition duration-150"
        >
          {loading || verifying ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>{verifying ? "Verifying Payment & Unlocking..." : "Connecting to Razorpay..."}</span>
            </>
          ) : (
            <>
              <CreditCard className="w-4 h-4" />
              <span>Pay ₹95 & Unlock Interview</span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </>
          )}
        </button>

        {/* Security & Disclaimer Notice */}
        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <Shield className="w-3.5 h-3.5 text-zinc-400" />
          <span>Secured by Razorpay • UPI, Cards & NetBanking accepted</span>
        </div>
      </div>
    </div>
  );
}
