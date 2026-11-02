"use client";

import React, { useState } from "react";
import { PlusCircle, X, CheckCircle2, AlertCircle, Building2, Briefcase, MapPin, Link2, Bell } from "lucide-react";

export interface SubmitJobModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SubmitJobModal({ isOpen, onClose }: SubmitJobModalProps) {
  const [formData, setFormData] = useState({
    submitterName: "",
    submitterEmail: "",
    submitterRole: "Recruiter",
    companyName: "",
    jobTitle: "",
    jobCategory: "Software Engineering Jobs",
    location: "Bengaluru, India",
    workMode: "HYBRID",
    employmentType: "FULL_TIME",
    experience: "Fresher / 0-1 years",
    salary: "",
    applicationUrl: "",
    jobDescription: "",
    skills: "",
    hasReferral: false,
    referralNote: "",
  });

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const skillsArray = formData.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          skills: skillsArray,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit job");

      setSuccess(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/85 backdrop-blur-md"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative w-full max-w-xl max-h-[90vh] flex flex-col rounded-3xl bg-[#090b14] border border-white/10 shadow-2xl shadow-black z-10 overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Post an Opportunity</h3>
              <p className="text-xs text-slate-400">
                Submit an internship or job opening to Veyrai Jobs moderation queue.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto">
          {success ? (
            <div className="py-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h4 className="text-lg font-bold text-white">Opportunity Submitted!</h4>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Thank you! Your submission has been placed in the Veyrai moderation queue. Once verified by our team, it will be published to the public portal.
              </p>
              <button
                onClick={onClose}
                className="px-6 py-2 rounded-xl bg-indigo-600 text-white font-semibold text-xs shadow-md"
              >
                Close
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              {error && (
                <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                  <span>{error}</span>
                </div>
              )}

              {/* Submitter Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Your Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.submitterName}
                    onChange={(e) => setFormData({ ...formData, submitterName: e.target.value })}
                    placeholder="e.g. Priya Sharma"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Your Email *</label>
                  <input
                    type="email"
                    required
                    value={formData.submitterEmail}
                    onChange={(e) => setFormData({ ...formData, submitterEmail: e.target.value })}
                    placeholder="name@company.com"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Your Role *</label>
                  <select
                    value={formData.submitterRole}
                    onChange={(e) => setFormData({ ...formData, submitterRole: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="Recruiter">Recruiter / HR</option>
                    <option value="Hiring Manager">Hiring Manager</option>
                    <option value="Founder">Founder / Executive</option>
                    <option value="Student">Student / Community</option>
                  </select>
                </div>
              </div>

              {/* Company & Job Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Company Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.companyName}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    placeholder="e.g. Swiggy, Razorpay, Google"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Job Title *</label>
                  <input
                    type="text"
                    required
                    value={formData.jobTitle}
                    onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
                    placeholder="e.g. SDE Intern, Backend Engineer"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Location, Work Mode & Type */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Location *</label>
                  <input
                    type="text"
                    required
                    value={formData.location}
                    onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    placeholder="e.g. Bengaluru, India"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Work Mode</label>
                  <select
                    value={formData.workMode}
                    onChange={(e) => setFormData({ ...formData, workMode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="ONSITE">Onsite</option>
                    <option value="HYBRID">Hybrid</option>
                    <option value="REMOTE">Remote</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Employment Type</label>
                  <select
                    value={formData.employmentType}
                    onChange={(e) => setFormData({ ...formData, employmentType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="FULL_TIME">Full-Time</option>
                    <option value="INTERNSHIP">Internship</option>
                    <option value="CONTRACT">Contract</option>
                  </select>
                </div>
              </div>

              {/* Experience, Salary & Application URL */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Experience Requirement</label>
                  <input
                    type="text"
                    value={formData.experience}
                    onChange={(e) => setFormData({ ...formData, experience: e.target.value })}
                    placeholder="e.g. Fresher / 2025 Batch"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Salary / Stipend (Optional)</label>
                  <input
                    type="text"
                    value={formData.salary}
                    onChange={(e) => setFormData({ ...formData, salary: e.target.value })}
                    placeholder="e.g. ₹40,000 / month stipend"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Official Application URL *</label>
                  <input
                    type="url"
                    required
                    value={formData.applicationUrl}
                    onChange={(e) => setFormData({ ...formData, applicationUrl: e.target.value })}
                    placeholder="https://company.com/jobs/..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Skills */}
              <div>
                <label className="font-semibold text-slate-300 block mb-1">Required Skills (Comma-separated)</label>
                <input
                  type="text"
                  value={formData.skills}
                  onChange={(e) => setFormData({ ...formData, skills: e.target.value })}
                  placeholder="e.g. Python, React, PostgreSQL, Docker"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {/* Job Description */}
              <div>
                <label className="font-semibold text-slate-300 block mb-1">Job Description & Responsibilities *</label>
                <textarea
                  required
                  rows={4}
                  value={formData.jobDescription}
                  onChange={(e) => setFormData({ ...formData, jobDescription: e.target.value })}
                  placeholder="Paste the official job description, eligibility criteria, and expectations..."
                  className="w-full p-3 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Employee Referral Available Checkbox */}
              <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-500/20 space-y-3">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.hasReferral}
                    onChange={(e) => setFormData({ ...formData, hasReferral: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-500 focus:ring-emerald-500 bg-slate-900 border-white/20"
                  />
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Bell className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Employee / Alumni Referral Available for this role</span>
                  </div>
                </label>

                {formData.hasReferral && (
                  <div>
                    <label className="font-semibold text-slate-300 block mb-1 text-[11px]">
                      Referral Instructions or Screening Criteria (Optional)
                    </label>
                    <input
                      type="text"
                      value={formData.referralNote}
                      onChange={(e) => setFormData({ ...formData, referralNote: e.target.value })}
                      placeholder="e.g. Willing to refer candidates with 7.5+ CGPA and GitHub portfolio"
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white focus:border-emerald-500 focus:outline-none text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold shadow-lg shadow-indigo-600/30 transition-all disabled:opacity-50"
                >
                  {loading ? "Submitting..." : "Submit for Moderation"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
