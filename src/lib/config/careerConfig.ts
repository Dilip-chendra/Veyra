export interface EvaluationCriteria {
  category: string;
  weight: number;
  description: string;
  focusAreas: string[];
}

export const EVALUATION_MATRIX: EvaluationCriteria[] = [
  {
    category: "Product Observation",
    weight: 20,
    description: "Can the candidate discover meaningful, high-impact issues across the platform?",
    focusAreas: ["Edge cases", "Subtle UX friction", "State desyncs", "Platform gaps"],
  },
  {
    category: "Problem Analysis",
    weight: 20,
    description: "Can they explain the root problem rather than merely describe superficial symptoms?",
    focusAreas: ["Root cause analysis", "Systemic understanding", "User impact"],
  },
  {
    category: "Technical Understanding",
    weight: 15,
    description: "Do they understand basic software architecture, APIs, and client-server flow?",
    focusAreas: ["REST/WebSockets", "Data models", "Latency & performance", "Debugging mindset"],
  },
  {
    category: "AI Understanding",
    weight: 15,
    description: "Do they understand fundamental concepts around LLMs, agents, context, tools, and evaluation?",
    focusAreas: ["Context windows", "RAG & embeddings", "Tool execution", "Hallucination mitigation"],
  },
  {
    category: "Problem Solving",
    weight: 15,
    description: "Can they propose realistic, technically feasible solutions rather than wishful thinking?",
    focusAreas: ["Pragmatic engineering", "Agentic patterns", "UX remediation"],
  },
  {
    category: "Communication",
    weight: 10,
    description: "Can they clearly communicate technical findings in structured, precise language?",
    focusAreas: ["Clarity of thought", "Precise terminology", "Constructive tone"],
  },
  {
    category: "Aptitude & Logical Reasoning",
    weight: 5,
    description: "Basic reasoning, deductive ability, and systematic inquiry.",
    focusAreas: ["Deductive logic", "Pattern recognition", "Prioritization rationale"],
  },
];

export const CAREER_CONFIG = {
  roleTitle: "Agentic AI Engineer Intern",
  specialization: "Product Intelligence & AI Evaluation",
  department: "AI Engineering / Product Intelligence",
  experienceRequirement: "0–1 years (No professional experience required)",
  employmentType: "Internship",
  location: "Remote / Hybrid — Based on team requirements",
  stipendDescription:
    "Performance-based stipend — determined after the evaluation and interview process based on demonstrated technical understanding, problem-solving ability, AI knowledge, communication, and interview performance.",
  minimumRequiredInterviews: 2,
  maxProjects: 5,
  maxResumeSizeBytes: 5 * 1024 * 1024, // 5MB
  allowedResumeMimeTypes: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/msword",
  ],
  rateLimitPerWindow: 5,
  rateLimitWindowMs: 60 * 60 * 1000, // 1 hour
};

export const OBSERVATION_COMPARISONS = [
  {
    title: "Response Latency & Turn-Taking Feedback",
    weak: "The interview page is slow.",
    strong:
      "After the candidate finishes speaking, there is a noticeable delay before the next response begins. This can make the candidate think the microphone or connection has failed. The system should expose clearer processing state feedback and reduce the latency between final STT and TTS generation.",
    whyItMatters:
      "Weak observations describe superficial frustration without context. Strong observations pinpoint the lifecycle stage (STT → TTS), user psychology (perceived failure), and a concrete architectural fix (intermediate state feedback).",
  },
  {
    title: "Conversational Progression & Follow-ups",
    weak: "The AI asks repetitive questions.",
    strong:
      "The interviewer appears to rely too heavily on predefined question progression instead of using the candidate's previous answer as the basis for follow-up questions. This reduces the perception of an adaptive interview and could be improved using conversation memory plus a follow-up decision policy.",
    whyItMatters:
      "The strong observation identifies the divergence between rigid script progression and dynamic conversation memory, demonstrating an understanding of how autonomous agents maintain context.",
  },
];

export const SELECTION_STAGES = [
  {
    stage: 1,
    name: "Application & Investigation",
    summary: "Submit your candidate profile along with your comprehensive Veyra product analysis and defect log.",
  },
  {
    stage: 2,
    name: "Product & Technical Evaluation",
    summary: "Our engineering team reviews your product findings, problem-solving depth, and AI understanding.",
  },
  {
    stage: 3,
    name: "Veyra AI Interview Verification",
    summary: "Shortlisted candidates attend an adaptive technical interview conducted directly by Veyra.",
  },
  {
    stage: 4,
    name: "Technical & Agentic AI Discussion",
    summary: "Discuss your findings, proposed solutions, AI agent concepts, and engineering fundamentals with the team.",
  },
  {
    stage: 5,
    name: "Holistic Review & Final Decision",
    summary: "Candidates are evaluated holistically across observations, interviews, and analytical reasoning.",
  },
  {
    stage: 6,
    name: "Stipend Determination & Offer",
    summary: "Selected candidates receive an internship offer with a performance-based stipend tailored to capability.",
  },
];
