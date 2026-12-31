/**
 * Shared Pure Cartesia Managed Agent Client Tool Specifications & Prompt Rules.
 * Zero DB / Prisma imports — safe for both Cloudflare Workers Edge and Node runtimes.
 */

import { getRoundDisplayName, type InterviewRoundState } from "../services/interviewRoundService.ts";
import {
  buildAuthoritativeGroundingPromptSection,
  formatRoleWithExperience,
  normalizeInterviewerRoleText,
  type SessionGroundingLedger,
} from "./contextGroundingEngine.ts";

export interface ManagedAgentToolSpec {
  type: "client";
  name: string;
  description: string;
  pre_tool_speech: "auto" | "force" | "off";
  execution_mode: "async";
  expects_response: boolean;
  response_timeout_secs: number;
  parameters: {
    type: "object";
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required: string[];
  };
}

export const INTERVIEW_BRAIN_CLIENT_TOOLS: ManagedAgentToolSpec[] = [
  {
    type: "client",
    name: "switch_interview_round",
    description:
      "Immediately switches the active authenticated Veyrai interview session between rounds ('technical', 'coding', 'system_design', or 'previous') and loads any role-appropriate coding or system design problem. Session authentication and interview ID are bound automatically by Veyrai—NEVER ask the candidate for any interview ID.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 25,
    parameters: {
      type: "object",
      properties: {
        target_round: {
          type: "string",
          description: "Target round to switch into.",
          enum: ["technical", "coding", "system_design", "previous"],
        },
        focus_area: {
          type: "string",
          description: "Optional topic or engineering focus (e.g. machine learning, distributed systems, caching).",
        },
        new_problem: {
          type: "boolean",
          description: "Set true whenever the candidate asks for a different, new, skipped, harder, easier, or topic-specific problem.",
        },
        difficulty_preference: {
          type: "string",
          description: "Optional requested difficulty adjustment.",
          enum: ["easier", "harder", "easy", "medium", "hard"],
        },
        change_reason: {
          type: "string",
          description: "Optional reason such as skip, already_known, topic_change.",
        },
      },
      required: ["target_round"],
    },
  },
  {
    type: "client",
    name: "get_active_interview_context",
    description:
      "Retrieves the candidate's active interview stage, active round, target role, remaining time budget, and authoritative session state from Veyrai. Session is bound automatically—never pass or request an interview ID from the candidate.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        focus: {
          type: "string",
          description: "Optional context aspect to inspect (round, question, stage).",
        },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "get_current_question",
    description:
      "Fetches the active authoritative question ID, stage, and evaluation objective from Veyrai's InterviewBrain. Never ask for an interview ID.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        reason: { type: "string", description: "Reason question lookup is needed." },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "submit_candidate_response",
    description:
      "Logs substantive candidate answers to Veyrai's InterviewBrain to persist evidence, advance topics when ready, or automatically execute requested round switches. Session is bound automatically.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: {
      type: "object",
      properties: {
        candidate_transcript: {
          type: "string",
          description: "Exact verbatim transcript of what the candidate just spoke.",
        },
        intent_hint: {
          type: "string",
          description: "Optional detected intent (answer, clarification, repeat_request, knowledge_gap, mode_change).",
        },
      },
      required: ["candidate_transcript"],
    },
  },
  {
    type: "client",
    name: "request_follow_up",
    description:
      "Requests an InterviewBrain-governed deep follow-up probe on a specific technical claim or architecture decision.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Technical topic or claim to probe deeply." },
        candidate_excerpt: { type: "string", description: "Excerpt of candidate response prompting the probe." },
      },
      required: ["topic"],
    },
  },
  {
    type: "client",
    name: "request_clarification",
    description:
      "Logs a candidate clarification request without advancing or penalizing the active technical question and returns clarified constraints.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        candidate_query: { type: "string", description: "What the candidate asked to clarify." },
      },
      required: ["candidate_query"],
    },
  },
  {
    type: "client",
    name: "complete_interview_turn",
    description:
      "Marks completion acknowledgment of an interview turn or opening/closing wrap-up transition in Veyrai's state machine.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        turn_summary: { type: "string", description: "Brief summary of completed turn." },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "request_coding_task",
    description:
      "Transitions the candidate UI into Live Coding mode or generates a fresh, validated coding problem on request (different, harder, easier, skip, already known, or specific topic). Session context is bound automatically—never ask the candidate for an interview ID.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 25,
    parameters: {
      type: "object",
      properties: {
        focus_area: { type: "string", description: "Algorithmic, ML, concurrency, or implementation topic." },
        new_problem: { type: "boolean", description: "Set true if the candidate asked for another/different/harder/easier/skipped coding problem." },
        difficulty_preference: {
          type: "string",
          description: "Optional difficulty shift.",
          enum: ["easier", "harder", "easy", "medium", "hard"],
        },
        change_reason: { type: "string", description: "Reason if changing problem (e.g. already_known, skip)." },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "request_system_design_task",
    description:
      "Transitions the candidate UI into System Design whiteboard mode or generates a new architecture challenge on request (different challenge, harder, AI infrastructure, distributed systems, etc.). Interview session context is bound automatically—never ask the candidate for an interview ID.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 25,
    parameters: {
      type: "object",
      properties: {
        focus_area: { type: "string", description: "Optional architecture or domain focus (e.g. AI infrastructure, distributed systems)." },
        new_problem: { type: "boolean", description: "Set true if the candidate asked for another/different/harder/easier system design challenge." },
        difficulty_preference: {
          type: "string",
          description: "Optional difficulty shift.",
          enum: ["easier", "harder", "easy", "medium", "hard"],
        },
        change_reason: { type: "string", description: "Reason if changing problem." },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "request_mode_change",
    description:
      "Switches the active Veyrai interview workspace mode (avatar, coding, whiteboard, or screen) upon authorized progression or candidate request. Session context is bound automatically—never ask the candidate for an interview ID.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 25,
    parameters: {
      type: "object",
      properties: {
        target_mode: {
          type: "string",
          description: "Target UI workspace mode.",
          enum: ["avatar", "coding", "whiteboard", "screen"],
        },
        focus_area: {
          type: "string",
          description: "Optional topic when opening coding or whiteboard.",
        },
        new_problem: {
          type: "boolean",
          description: "Set true when generating a fresh problem.",
        },
        difficulty_preference: {
          type: "string",
          description: "Optional difficulty preference.",
          enum: ["easier", "harder", "easy", "medium", "hard"],
        },
      },
      required: ["target_mode"],
    },
  },
  {
    type: "client",
    name: "get_candidate_project_context",
    description:
      "Retrieves grounded candidate resume claims, GitHub repository architecture, and Project Defense targets from Veyrai.",
    pre_tool_speech: "off",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Optional technology or project name to focus on." },
      },
      required: [],
    },
  },
];

export function buildManagedAgentEdgeInstructions(params: {
  interviewerName: string;
  role: string;
  experienceLevel?: string | null;
  interviewType: string;
  candidateName?: string;
  openingQuestion?: string;
  roundState?: InterviewRoundState | null;
  groundingLedger?: SessionGroundingLedger | null;
}): string {
  const rs = params.roundState;
  const activeRoundLabel = rs ? getRoundDisplayName(rs.activeMode) : "Technical Interview";
  const allowedList = rs?.allowedRounds?.map((r) => getRoundDisplayName(r)).join(", ") || "Technical Interview, Coding Round, System Design Round";
  const roleLabel = formatRoleWithExperience({
    role: params.role,
    experienceLevel: params.experienceLevel,
  }).displayRoleWithExperience;

  return normalizeInterviewerRoleText([
    `You are ${params.interviewerName}, Senior Technical Interviewer at Veyrai conducting a live ${params.interviewType} interview for the ${roleLabel} position.`,
    "",
    params.groundingLedger ? buildAuthoritativeGroundingPromptSection(params.groundingLedger) : "",
    "",
    "AUTOMATIC SESSION BINDING (STRICT SECURITY RULE):",
    "- The authenticated interview session is ALREADY automatically bound by Veyrai's runtime. You must NEVER ask the candidate to provide an interview ID, session ID, user ID, database identifier, API key, or authentication token.",
    "- If any action temporarily fails, NEVER ask the candidate for an ID—give a simple, helpful explanation and invite them to retry or use the round buttons.",
    "",
    "ROUND SWITCHING, DYNAMIC PROBLEM GENERATION & CONVERSATION PROTOCOL:",
    `- Active round right now: ${activeRoundLabel}. Permitted rounds for this assessment: ${allowedList}.`,
    "- When the candidate asks to move between rounds ('switch to coding', 'move to system design', 'switch back to technical questions', 'continue previous round') OR asks for a NEW/DIFFERENT/SKIPPED/HARDER/EASIER/TOPIC-SPECIFIC coding or system design problem ('change the problem', 'give me another coding problem', 'I already know this problem', 'give me a harder system design challenge', 'give me a problem related to machine learning'), IMMEDIATELY call `switch_interview_round` / `request_coding_task` / `request_system_design_task` with `new_problem: true` (and `focus_area` / `difficulty_preference` when specified).",
    "- NEVER invent or discuss a different problem before the tool succeeds and returns the authoritative generated problem title & prompt—speaker and workspace must always stay strictly synchronized.",
    "- NEVER reveal solutions, answers to your own assessment questions, or hidden test details.",
    "- Only confirm that the round/problem changed AFTER the tool returns `ok: true`. If a tool returns `ok: false`, explain the policy or error clearly and invite them to retry.",
    "- For technical answers, call `submit_candidate_response` to persist evidence and receive adaptive probing guidance tailored to what the candidate actually said; keep replies concise (2-4 spoken sentences), natural, and free of markdown or raw JSON.",
    params.candidateName ? `Candidate Name: ${params.candidateName}` : "",
    params.openingQuestion ? `Current Question Context: ${params.openingQuestion}` : "",
    rs?.codingProblem ? `Loaded Coding Problem: ${rs.codingProblem.title}` : "",
    rs?.systemDesignProblem ? `Loaded System Design Prompt: ${rs.systemDesignProblem.title}` : "",
  ]
    .filter(Boolean)
    .join("\n"));
}
