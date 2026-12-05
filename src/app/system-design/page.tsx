"use client";

import React, { useState } from "react";
import { SystemDesignCanvas } from "@/components/whiteboard/SystemDesignCanvas";
import { Layers, Sparkles, Info, X, Zap } from "lucide-react";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";
import { WhiteboardGraph } from "@/types";

export default function SystemDesignPage() {
  const [interviewerInsight, setInterviewerInsight] = useState<string | null>(
    "Design an architecture capable of handling 50,000 requests per second with high availability. Add components, connect them, and run stress tests to evaluate resilience."
  );
  const [showChallengeModal, setShowChallengeModal] = useState<boolean>(false);

  const handleArchitectureSubmitted = (graph: WhiteboardGraph) => {
    const hasCache = graph.nodes.some((n) => n.type === "cache");
    const hasQueue = graph.nodes.some((n) => n.type === "queue");
    const hasDB = graph.nodes.some((n) => n.type === "database");

    let review = `Architecture received with ${graph.nodes.length} nodes and ${graph.edges.length} connections. `;
    if (!hasCache) {
      review += "Observation: No caching layer detected. Read throughput will bottleneck directly on primary database IOPS.";
    } else if (!hasQueue) {
      review += "Observation: Direct synchronous coupling between services. Consider an asynchronous message queue (Kafka/RabbitMQ) for write spikes.";
    } else {
      review += "Strong decoupling observed with both caching and event streaming. Walk through how you mitigate cache invalidation race conditions.";
    }
    setInterviewerInsight(review);
  };

  const handleSimulation = (scenario: "10x_traffic" | "regional_outage") => {
    if (scenario === "10x_traffic") {
      setInterviewerInsight("⚠️ 10x Traffic Stress Test: Traffic surged to 500,000 RPS. What horizontal pod autoscaling and connection pool limits protect the database?");
    } else {
      setInterviewerInsight("🚨 Regional Outage Stress Test: Primary database zone offline. How do you handle write availability without risking split-brain inconsistency?");
    }
  };

  return (
    <div className="flex-1 max-w-7xl mx-auto w-full px-2 sm:px-6 lg:px-8 pt-16 sm:pt-20 md:pt-24 pb-3 sm:pb-8 flex flex-col h-[calc(100dvh-4rem)] sm:h-auto sm:min-h-screen">
      {/* Top Header - Compact on mobile, spacious on desktop */}
      <div className="flex items-center justify-between gap-2 pb-2 sm:pb-4 shrink-0">
        <div className="space-y-0.5">
          <div className="hidden sm:inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-purple-950 border border-purple-800/80 text-[11px] font-mono text-purple-300">
            <Layers className="w-3.5 h-3.5 text-purple-400" />
            <span>Interactive Architecture Canvas</span>
          </div>
          <h1 className="text-base sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <span>System Design Whiteboard</span>
            <span className="sm:hidden text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-950 text-purple-400 border border-purple-800">
              Interactive
            </span>
          </h1>
          <p className="text-xs text-slate-400 hidden sm:block">
            Construct distributed systems, configure inter-service protocols, and run real-time scaling and failover simulations.
          </p>
        </div>

        {/* Mobile Challenge Drawer Button */}
        <button
          type="button"
          onClick={() => setShowChallengeModal(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-purple-950/70 border border-purple-700/60 text-purple-300 hover:text-white text-xs font-semibold sm:hidden transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
          <span>Challenge</span>
        </button>
      </div>

      {/* Desktop Interviewer Callout */}
      {interviewerInsight && (
        <div className="hidden sm:flex p-3.5 rounded-2xl bg-purple-950/30 border border-purple-800/40 items-start gap-3 text-xs text-purple-200 mb-3 shrink-0">
          <Sparkles className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-relaxed">
            <span className="font-bold text-purple-300">Interviewer Challenge: </span>
            <span className="text-slate-300">{interviewerInsight}</span>
          </div>
        </div>
      )}

      {/* System Design Reasoning AI Stack */}
      <AIModelToolbar
        context="system_design"
        title="Architecture Reasoning Stack"
        showCaption={false}
        className="mb-3 hidden sm:flex shrink-0"
      />

      {/* Mobile Challenge Modal */}
      {showChallengeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
          <div className="w-full sm:max-w-md bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white">Architecture Challenge</h3>
              </div>
              <button
                onClick={() => setShowChallengeModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-purple-950/40 border border-purple-800/50 text-xs leading-relaxed text-slate-300 space-y-2">
              <div className="font-bold text-purple-300">Design Requirements</div>
              <p className="text-[11px] text-slate-300">{interviewerInsight}</p>
            </div>

            <button
              type="button"
              onClick={() => setShowChallengeModal(false)}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Return to Canvas
            </button>
          </div>
        </div>
      )}

      {/* Canvas fills full height on mobile */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <SystemDesignCanvas
          onArchitectureSubmitted={handleArchitectureSubmitted}
          onSimulationTriggered={handleSimulation}
        />
      </div>
    </div>
  );
}
