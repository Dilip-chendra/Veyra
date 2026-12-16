"use client";

import React, { useState } from "react";
import { Loader2, ShieldCheck, AlertCircle, CheckCircle2 } from "lucide-react";
import { trackAnalyticsEvent } from "@/lib/analytics";

export interface RazorpayCheckoutButtonProps {
  amount: number; // in paise (e.g. 100 = 1 INR)
  currency?: string;
  planId?: string; // "starter" | "pro" | "premium"
  productId?: "single" | "pack" | string; // "single" (₹100) or "pack" (₹300)
  interval?: "monthly" | "yearly";
  planName?: string;
  buttonText?: string;
  className?: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  onSuccess?: (data: { order_id: string; payment_id: string }) => void;
  onError?: (errorMessage: string) => void;
  onDismiss?: () => void;
}

/**
 * Dynamically load the Razorpay checkout script if not already present in the DOM
 */
export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      console.error("[RazorpayCheckout] Failed to load checkout.js");
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

export const RazorpayCheckoutButton: React.FC<RazorpayCheckoutButtonProps> = ({
  amount,
  currency = "INR",
  planId,
  productId,
  interval = "monthly",
  planName = "Pro Plan",
  buttonText,
  className,
  prefill,
  onSuccess,
  onError,
  onDismiss,
}) => {
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleCheckout = async () => {
    setStatusMessage(null);
    setLoading(true);

    try {
      // 1. Ensure Razorpay checkout.js script is loaded
      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        const errorMsg = "Unable to load Razorpay Checkout SDK. Please verify your internet connection.";
        setStatusMessage({ type: "error", text: errorMsg });
        onError?.(errorMsg);
        setLoading(false);
        return;
      }

      let orderData: any = null;
      const isSubscription = Boolean(planId) && ["starter", "pro", "premium"].includes(planId!.toLowerCase());
      const effectiveProductId = productId || (isSubscription ? undefined : (planId || "single"));

      // 2. Call backend endpoint to create order
      if (isSubscription) {
        const subRes = await fetch("/api/billing/subscriptions/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            planId,
            interval,
          }),
        });

        if (subRes.status === 401) {
          // Unauthenticated user: direct them to login
          window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
          return;
        }

        orderData = await subRes.json();
      } else {
        const orderRes = await fetch("/api/payments/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: effectiveProductId,
            notes: {
              plan: planName,
            },
          }),
        });

        if (orderRes.status === 401) {
          window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
          return;
        }

        orderData = await orderRes.json();
      }

      if (!orderData || !orderData.order_id) {
        const errorMsg = orderData?.error || "Failed to create payment order.";
        setStatusMessage({ type: "error", text: errorMsg });
        onError?.(errorMsg);
        setLoading(false);
        return;
      }

      // 3. Configure Razorpay modal options
      const keyId =
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        orderData.key_id ||
        orderData.keyId ||
        "";

      if (!keyId) {
        const errorMsg = "Payment gateway key is not configured.";
        setStatusMessage({ type: "error", text: errorMsg });
        onError?.(errorMsg);
        setLoading(false);
        return;
      }

      trackAnalyticsEvent(
        "begin_checkout",
        {
          currency: orderData.currency || "INR",
          value: Number(((orderData.amount || amount) / 100).toFixed(2)),
          plan_tier: planId || effectiveProductId || "pack",
        },
        orderData.order_id
      );

      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "Veyrai",
        description: isSubscription
          ? `${planName} (${interval === "yearly" ? "Annual" : "Monthly"})`
          : `${planName || "Interview Credit Pack"}`,
        image: "/logo.png",
        order_id: orderData.order_id,
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          setVerifying(true);
          try {
            // 4. Verify signature via backend endpoint
            let verifyRes: Response;
            if (isSubscription) {
              verifyRes = await fetch("/api/billing/subscriptions/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  planId,
                  interval,
                }),
              });
            } else {
              verifyRes = await fetch("/api/payments/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                }),
              });
            }

            const verifyData = await verifyRes.json();

            if (verifyRes.ok && (verifyData.success || verifyData.subscription || verifyData.granted)) {
              const creditsGranted = verifyData.creditsGranted || (effectiveProductId === "pack" ? 4 : 1);
              const successText = isSubscription
                ? `Subscription active! Payment ID: ${response.razorpay_payment_id}`
                : `Payment verified! ${creditsGranted} interview credit${creditsGranted > 1 ? "s" : ""} added to your account.`;
              trackAnalyticsEvent(
                "purchase",
                {
                  transaction_id: response.razorpay_order_id,
                  currency: orderData.currency || "INR",
                  value: Number(((orderData.amount || amount) / 100).toFixed(2)),
                  plan_tier: planId || effectiveProductId || "pack",
                },
                response.razorpay_order_id
              );
              setStatusMessage({ type: "success", text: successText });
              onSuccess?.({
                order_id: response.razorpay_order_id,
                payment_id: response.razorpay_payment_id,
              });
              // Refresh or route to dashboard after 1.5 seconds
              setTimeout(() => {
                window.location.href = "/dashboard";
              }, 1500);
            } else {
              const errorText = verifyData.error || "Payment signature verification failed.";
              setStatusMessage({ type: "error", text: errorText });
              onError?.(errorText);
            }
          } catch (err: any) {
            const errorText = err.message || "Network error while verifying payment.";
            setStatusMessage({ type: "error", text: errorText });
            onError?.(errorText);
          } finally {
            setVerifying(false);
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoading(false);
            onDismiss?.();
          },
        },
        prefill: {
          name: prefill?.name || "",
          email: prefill?.email || "",
          contact: prefill?.contact || "",
        },
        theme: {
          color: "#4f46e5", // Indigo theme
        },
      };

      const razorpayInstance = new (window as any).Razorpay(options);

      // Handle payment.failed event
      razorpayInstance.on("payment.failed", (response: any) => {
        const errorDesc =
          response?.error?.description || "Payment failed. Please try again.";
        setStatusMessage({ type: "error", text: errorDesc });
        onError?.(errorDesc);
        setLoading(false);
      });

      razorpayInstance.open();
    } catch (err: any) {
      console.error("[RazorpayCheckout] Checkout error:", err);
      const errorText = err.message || "An unexpected error occurred.";
      setStatusMessage({ type: "error", text: errorText });
      onError?.(errorText);
      setLoading(false);
    }
  };

  return (
    <div className="w-full flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={handleCheckout}
        disabled={loading || verifying}
        className={
          className ||
          "w-full py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-lg shadow-indigo-600/25 transition-all"
        }
      >
        {loading || verifying ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-white" />
            <span>{verifying ? "Verifying Payment..." : "Opening Razorpay..."}</span>
          </>
        ) : (
          <>
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            <span>{buttonText || `Pay with Razorpay (₹${(amount / 100).toFixed(0)})`}</span>
          </>
        )}
      </button>

      {statusMessage && (
        <div
          className={`w-full p-2.5 rounded-lg text-xs flex items-center gap-2 ${
            statusMessage.type === "success"
              ? "bg-emerald-950/60 border border-emerald-800 text-emerald-300"
              : "bg-rose-950/60 border border-rose-800 text-rose-300"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span className="truncate">{statusMessage.text}</span>
        </div>
      )}
    </div>
  );
};
