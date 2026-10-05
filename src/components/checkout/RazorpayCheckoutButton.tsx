"use client";

import React, { useState } from "react";
import { Loader2, ShieldCheck, AlertCircle, CheckCircle2 } from "lucide-react";

export interface RazorpayCheckoutButtonProps {
  amount: number; // in paise (e.g. 100 = 1 INR)
  currency?: string;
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

      // 2. Call backend endpoint to create order: POST /api/create-order
      const orderRes = await fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Math.max(100, Math.round(amount)),
          currency,
          receipt: `rcpt_${Date.now()}`,
          notes: {
            plan: planName,
          },
        }),
      });

      const orderData = await orderRes.json();

      if (!orderRes.ok || !orderData.order_id) {
        const errorMsg = orderData.error || "Failed to create payment order.";
        setStatusMessage({ type: "error", text: errorMsg });
        onError?.(errorMsg);
        setLoading(false);
        return;
      }

      // 3. Configure Razorpay modal options
      const keyId =
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        orderData.key_id ||
        "rzp_test_Tk2xTo5xAuGiZx";

      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: "Veyra AI",
        description: `${planName} Subscription`,
        image: "/logo.png",
        order_id: orderData.order_id,
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          setVerifying(true);
          try {
            // 4. Verify signature via backend endpoint: POST /api/verify-payment
            const verifyRes = await fetch("/api/verify-payment", {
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
              const successText = `Payment successful! Payment ID: ${response.razorpay_payment_id}`;
              setStatusMessage({ type: "success", text: successText });
              onSuccess?.({
                order_id: response.razorpay_order_id,
                payment_id: response.razorpay_payment_id,
              });
            } else {
              const errorText =
                verifyData.error || "Payment signature verification failed.";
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
