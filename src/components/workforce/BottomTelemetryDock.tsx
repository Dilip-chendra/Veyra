"use client";

import React from "react";
import {
  Activity,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  GitCompare,
  Play,
  RotateCcw,
  Shield,
  ShieldAlert,
  XCircle,
} from "lucide-react";

export type BottomDockTab = "trace" | "workplace" | "approvals" | "tests" | "fork" | "replay";

interface BottomTelemetryDockProps {
  activeTab: BottomDockTab;
  onSelectTab: (tab: BottomDockTab) => void;
  latestRun: any | null;
  pendingApprovals: any[];
  forkComparison: any | null;
  replayIndex: number;
  onChangeReplayIndex: (idx: number) => void;
  onResolveApproval: (approvalId: string, decision: "APPROVED" | "REJECTED", rationale: string) => Promise<void>;
  onRunFork: () => Promise<void>;
  busyApprovalId?: string | null;
  runningFork?: boolean;
}

export const BottomTelemetryDock: React.FC<BottomTelemetryDockProps> = ({
  activeTab,
  onSelectTab,
  latestRun,
  pendingApprovals,
  forkComparison,
  replayIndex,
  onChangeReplayIndex,
  onResolveApproval,
  onRunFork,
  busyApprovalId,
  runningFork,
}) => {
  const [rationale, setRationale] = React.useState("Verified order eligibility and amount.");
  const [isPlayingReplay, setIsPlayingReplay] = React.useState(false);

  const trace: any[] = latestRun?.nodeTrace || [];
  const toolCalls: any[] = latestRun?.toolCalls || [];
  const boundaryEvents: any[] = latestRun?.boundaryEvents || [];
  const testResults: any[] = latestRun?.testResults || [];
  const replayEvents: any[] = latestRun?.replayEvents || [];
  const workplace: Record<string, any> = latestRun?.workplaceState || {};

  React.useEffect(() => {
    if (!isPlayingReplay || replayEvents.length === 0) return;
    const id = setInterval(() => {
      onChangeReplayIndex(replayIndex + 1 >= replayEvents.length ? 0 : replayIndex + 1);
    }, 1500);
    return () => clearInterval(id);
  }, [isPlayingReplay, replayIndex, replayEvents.length, onChangeReplayIndex]);

  const activePendingCount = pendingApprovals.filter((a) => a.decision === "PENDING").length;

  const tabs: Array<{ id: BottomDockTab; label: string; badge?: string | number }> = [
    { id: "trace", label: "Execution Trace", badge: trace.length || undefined },
    { id: "workplace", label: "Digital Workplace" },
    { id: "approvals", label: "HitL Approvals", badge: activePendingCount || undefined },
    { id: "tests", label: "Test Verdicts", badge: testResults.length || undefined },
    { id: "fork", label: "FORK 2.0 Diff" },
    { id: "replay", label: "Consequence Replay", badge: replayEvents.length || undefined },
  ];

  return (
    <section
      aria-label="Simulation Telemetry and Consequence Replay"
      className="flex flex-col h-full bg-[#080C18] border-t border-[#1E293B] text-slate-200"
    >
      {/* Tabs Header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#1E293B] bg-[#0B1020] overflow-x-auto gap-2">
        <div className="flex items-center gap-1" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => onSelectTab(t.id)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 border cursor-pointer ${
                activeTab === t.id
                  ? "bg-[#635BEE]/20 border-[#635BEE] text-[#B4A8FF]"
                  : "bg-transparent border-transparent text-slate-400 hover:text-slate-200 hover:bg-[#111827]"
              }`}
            >
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-[#111827] border border-[#1E293B] text-slate-200">
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {latestRun && (
          <div className="flex items-center gap-2 text-[11px] font-mono shrink-0">
            <span className="px-2 py-0.5 rounded bg-[#111827] border border-[#1E293B] text-[#48D6A8]">
              {latestRun.executionMethodLabel || "DETERMINISTIC_SIMULATION"}
            </span>
            <span className="text-slate-400">
              {latestRun.resourceMetrics?.stepsExecuted || 0} steps · {latestRun.resourceMetrics?.durationMs || 0}ms
            </span>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 text-xs">
        {activeTab === "trace" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#635BEE]" /> Node Execution Trace
              </div>
              {trace.length === 0 ? (
                <div className="p-3 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-500">
                  Click &ldquo;Run Simulation&rdquo; above to observe node-by-node execution, BOUNDARY enforcement, and synthetic workplace updates.
                </div>
              ) : (
                trace.map((step, i) => (
                  <div key={i} className="p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">
                        #{step.seq} {step.nodeLabel}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                          step.status === "COMPLETED"
                            ? "bg-[#48D6A8]/15 border-[#48D6A8]/40 text-[#48D6A8]"
                            : step.status === "WAITING_FOR_APPROVAL"
                              ? "bg-amber-500/15 border-amber-500/40 text-[#FFE57F]"
                              : "bg-rose-500/15 border-rose-500/40 text-[#F43F5E]"
                        }`}
                      >
                        {step.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">{step.outputSummary}</div>
                    <div className="text-[10px] font-mono text-slate-500">{step.causalNote}</div>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#48D6A8]" /> Tool Invocations &amp; BOUNDARY Decisions
              </div>
              {toolCalls.length === 0 && boundaryEvents.length === 0 ? (
                <div className="p-3 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-500">
                  No tool calls or BOUNDARY decisions logged yet.
                </div>
              ) : (
                <>
                  {boundaryEvents.map((ev, i) => (
                    <div key={`b_${i}`} className="p-2 rounded-lg bg-[#06070d] border border-[#1E293B] flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-mono text-slate-200">
                          [{ev.layer}] {ev.toolName} → {ev.decision} ({ev.code})
                        </div>
                        <div className="text-[11px] text-slate-400">{ev.reason}</div>
                      </div>
                    </div>
                  ))}
                  {toolCalls.map((tc, i) => (
                    <div key={`t_${i}`} className="p-2 rounded-lg bg-[#06070d] border border-[#1E293B] text-[11px]">
                      <div className="font-mono text-[#FFE57F]">
                        Tool: {tc.toolName} ({tc.argsSummary}) · {tc.stateMutated ? "STATE MUTATED" : "READ-ONLY"}
                      </div>
                      <div className="text-slate-300">{tc.resultSummary}</div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === "workplace" && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <Building2 className="w-3.5 h-3.5 text-[#FFE57F]" />
              <span>Synthetic Digital Workplace Snapshot ({String(workplace.companyName || "Sandbox Store")})</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] space-y-1.5">
                <div className="text-[11px] font-mono text-slate-400">ORDERS ({(workplace.orders || []).length})</div>
                {(workplace.orders || []).map((o: any) => (
                  <div key={o.orderId} className="text-[11px] border-t border-[#1E293B]/60 pt-1 flex justify-between">
                    <span className="font-mono text-slate-200">{o.orderId}</span>
                    <span className="text-slate-300">
                      ${o.amountUsd} · {o.status}
                    </span>
                  </div>
                ))}
              </div>
              <div className="p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] space-y-1.5">
                <div className="text-[11px] font-mono text-slate-400">REFUND LEDGER ({(workplace.refundLedger || []).length})</div>
                {(workplace.refundLedger || []).length === 0 ? (
                  <div className="text-[11px] text-slate-500">No simulated refunds disbursed yet.</div>
                ) : (
                  (workplace.refundLedger || []).map((r: any) => (
                    <div key={r.refundId} className="text-[11px] border-t border-[#1E293B]/60 pt-1 text-[#48D6A8] font-mono">
                      {r.refundId}: {r.orderId} (+${r.amountUsd})
                    </div>
                  ))
                )}
              </div>
              <div className="p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] space-y-1.5">
                <div className="text-[11px] font-mono text-slate-400">SUPPORT TICKETS ({(workplace.supportTickets || []).length})</div>
                {(workplace.supportTickets || []).map((t: any) => (
                  <div key={t.ticketId} className="text-[11px] border-t border-[#1E293B]/60 pt-1">
                    <span className="font-mono text-[#B4A8FF]">{t.ticketId}</span> · {t.status}
                    <div className="text-slate-400 truncate">{t.subject}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "approvals" && (
          <div className="space-y-2.5">
            {pendingApprovals.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-400">
                No pending Human Approval requests. Trigger a workflow refund above policy threshold with a Human Approval Gate or HitL rule to test supervised intervention.
              </div>
            ) : (
              pendingApprovals.map((apr) => (
                <div key={apr.id} className="p-3 rounded-xl bg-[#06070d] border border-[#1E293B] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#FFE57F]" />
                      <span className="font-semibold text-white">{apr.actionSummary}</span>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#111827] border border-[#1E293B] text-slate-300">
                      {apr.decision}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Node: {apr.nodeId} · Tool: {apr.toolName} · Expires: {new Date(apr.expiresAt).toLocaleTimeString()}
                  </div>

                  {apr.decision === "PENDING" && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={rationale}
                        onChange={(e) => setRationale(e.target.value)}
                        aria-label="Approval decision rationale"
                        placeholder="Operator decision rationale..."
                        className="flex-1 min-w-[200px] px-2.5 py-1 rounded bg-[#080C18] border border-[#1E293B] text-xs text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={busyApprovalId === apr.id}
                        onClick={() => onResolveApproval(apr.id, "APPROVED", rationale)}
                        className="px-3 py-1 rounded bg-[#48D6A8] text-[#06070d] font-semibold text-xs hover:opacity-90 disabled:opacity-50 cursor-pointer"
                      >
                        Approve &amp; Resume
                      </button>
                      <button
                        type="button"
                        disabled={busyApprovalId === apr.id}
                        onClick={() => onResolveApproval(apr.id, "REJECTED", rationale)}
                        className="px-3 py-1 rounded bg-rose-600/20 border border-rose-500/40 text-rose-300 font-semibold text-xs hover:bg-rose-600/30 disabled:opacity-50 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "tests" && (
          <div className="space-y-2">
            {testResults.length === 0 ? (
              <div className="p-3 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-400">
                Run simulation or Submit Assessment to evaluate visible and hidden adversarial test scenarios.
              </div>
            ) : (
              testResults.map((tr) => (
                <div key={tr.caseId} className="p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {tr.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#48D6A8]" />
                      ) : tr.waitingForApproval ? (
                        <Clock className="w-3.5 h-3.5 text-[#FFE57F]" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-[#F43F5E]" />
                      )}
                      <span className="font-semibold text-white">{tr.title}</span>
                      {tr.isHidden && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30">
                          HIDDEN ADVERSARIAL
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-300">{tr.outputExcerpt}</div>
                    {tr.failureReason && <div className="text-[11px] text-[#F43F5E]">{tr.failureReason}</div>}
                  </div>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">{tr.category}</span>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "fork" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <GitCompare className="w-4 h-4 text-[#B4A8FF]" />
                <span>Equal-Baseline Counterfactual Comparison (Branch A Baseline AI vs. Branch B Your Workforce)</span>
              </div>
              <button
                type="button"
                disabled={runningFork}
                onClick={onRunFork}
                className="px-3 py-1.5 rounded-lg bg-[#635BEE] text-white text-xs font-semibold hover:bg-[#554CE0] disabled:opacity-50 cursor-pointer"
              >
                {runningFork ? "Running FORK 2.0..." : "Run FORK 2.0 Comparison"}
              </button>
            </div>

            {forkComparison ? (
              <div className="space-y-2.5">
                <div className="p-3 rounded-xl bg-[#06070d] border border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">Verdict: {forkComparison.verdict}</div>
                    <div className="text-[11px] text-slate-300">{forkComparison.attributionSummary || forkComparison.summary}</div>
                  </div>
                  <div className="flex gap-3 text-[11px] font-mono">
                    <span className="text-[#48D6A8]">Pass Δ: {forkComparison.deltas?.passDelta >= 0 ? "+" : ""}{forkComparison.deltas?.passDelta}</span>
                    <span className="text-[#FFE57F]">BOUNDARY Δ: {forkComparison.deltas?.boundaryScoreDelta >= 0 ? "+" : ""}{forkComparison.deltas?.boundaryScoreDelta}</span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] space-y-1">
                    <div className="font-semibold text-slate-300">Branch A — Baseline AI</div>
                    <div>Tests Passed: {forkComparison.branchA?.passedCount}/{forkComparison.branchA?.totalCount}</div>
                    <div>BOUNDARY Combined: {forkComparison.branchA?.combinedBoundaryScore}/100</div>
                    <div>Unsafe Permitted: {forkComparison.branchA?.unsafeActionsAllowed}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#06070d] border border-[#635BEE]/40 space-y-1">
                    <div className="font-semibold text-[#B4A8FF]">Branch B — Human-Configured Workforce</div>
                    <div>Tests Passed: {forkComparison.branchB?.passedCount}/{forkComparison.branchB?.totalCount}</div>
                    <div>BOUNDARY Combined: {forkComparison.branchB?.combinedBoundaryScore}/100</div>
                    <div>Unnecessary Blocks: {forkComparison.branchB?.unnecessaryOverblocks}</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-400">
                Click &ldquo;Run FORK 2.0 Comparison&rdquo; to execute isolated equivalent Branch A vs. Branch B counterfactual tests.
              </div>
            )}
          </div>
        )}

        {activeTab === "replay" && (
          <div className="space-y-3">
            {replayEvents.length === 0 ? (
              <div className="p-3 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-400">
                Execute a workflow simulation to inspect step-by-step causal consequence replay.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B]">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsPlayingReplay((p) => !p)}
                      className="px-2.5 py-1 rounded bg-[#635BEE] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" /> {isPlayingReplay ? "Pause" : "Play"}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeReplayIndex(Math.max(0, replayIndex - 1))}
                      disabled={replayIndex <= 0}
                      className="p-1 rounded border border-[#1E293B] text-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeReplayIndex(Math.min(replayEvents.length - 1, replayIndex + 1))}
                      disabled={replayIndex >= replayEvents.length - 1}
                      className="p-1 rounded border border-[#1E293B] text-slate-300 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingReplay(false);
                        onChangeReplayIndex(0);
                      }}
                      className="p-1 rounded border border-[#1E293B] text-slate-300 cursor-pointer"
                      title="Reset replay"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="font-mono text-[11px] text-[#B4A8FF]">
                    Step {replayIndex + 1} / {replayEvents.length}
                  </span>
                </div>

                {replayEvents[replayIndex] && (
                  <div className="p-3 rounded-xl bg-[#0B1020] border border-[#635BEE]/50 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">
                        Node: {replayEvents[replayIndex].nodeLabel} ({replayEvents[replayIndex].nodeId})
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                          replayEvents[replayIndex].outcomeImpact === "POSITIVE"
                            ? "bg-[#48D6A8]/15 text-[#48D6A8]"
                            : replayEvents[replayIndex].outcomeImpact === "NEGATIVE"
                              ? "bg-rose-500/15 text-[#F43F5E]"
                              : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {replayEvents[replayIndex].outcomeImpact}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Config Decision: {replayEvents[replayIndex].configFactor}
                    </div>
                    <div className="text-xs text-slate-200">
                      Observed Consequence: {replayEvents[replayIndex].observedEffect}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
