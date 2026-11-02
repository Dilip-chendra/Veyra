"use client";

import React, { useState } from "react";
import { AlertCircle, X, CheckCircle2 } from "lucide-react";

export interface ReportJobModalProps {
  slug: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ReportJobModal({ slug, isOpen, onClose }: ReportJobModalProps) {
  const [reason, setReason] = useState("EXPIRED");
  const [details, setDetails] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await fetch(`/api/jobs/${slug}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, details, reporterEmail: email }),
      });
      setSubmitted(true);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md rounded-3xl bg-[#090b14] border border-white/10 p-6 shadow-2xl z-10 text-xs">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>

        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
            <h4 className="text-base font-bold text-white">Report Received</h4>
            <p className="text-slate-400">
              Thank you for keeping Veyrai Jobs accurate. Our moderation team will verify and update this listing.
            </p>
            <button
              onClick={onClose}
              className="px-5 py-2 rounded-xl bg-indigo-600 text-white font-semibold"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
              <AlertCircle className="w-4 h-4" />
              <span>Report Job Listing</span>
            </div>
            <p className="text-slate-400">
              Help us maintain data integrity. Let us know if this listing is expired, broken, or inaccurate.
            </p>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Issue Type</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:outline-none"
              >
                <option value="EXPIRED">Job has expired or is no longer accepting applications</option>
                <option value="LINK_BROKEN">Application link is broken or 404</option>
                <option value="MISLEADING">Job details, eligibility, or role title are incorrect</option>
                <option value="OTHER">Other issue</option>
              </select>
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Details (Optional)</label>
              <textarea
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe what is broken or provide an updated link..."
                className="w-full p-2.5 rounded-xl bg-slate-900 border border-white/10 text-white focus:outline-none"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-300 block mb-1">Your Email (Optional)</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@email.com"
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold disabled:opacity-50"
              >
                {loading ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
