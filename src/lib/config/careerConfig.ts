export interface EvaluationCriteria {
  category: string;
  weight: number;
  description: string;
  focusAreas: string[];
}

export interface InternResponsibility {
  title: string;
  description: string;
}

export const INTERN_RESPONSIBILITIES: InternResponsibility[] = [
  {
    title: "Explore Veyrai",
    description:
      "Use the platform like a real candidate and explore its features, including coding interviews, system design, login/signup, and audio/video setup.",
  },
  {
    title: "Find Issues",
    description:
      "Identify bugs, confusing features, broken buttons, unexpected results, or anything that does not work as expected.",
  },
  {
    title: "Share Your Findings",
    description:
      "Post your experience, observations, screenshots, short videos, and suggestions on your social media accounts.",
  },
  {
    title: "Explain Your Experience",
    description:
      "Clearly describe what you tried, what worked, what did not work, and how the experience could be improved.",
  },
  {
    title: "Suggest Improvements",
    description:
      "Share practical ideas to make Veyrai more useful, reliable, and user-friendly.",
  },
  {
    title: "Stay Genuine",
    description:
      "Share honest feedback based on your actual experience. Do not make unsupported claims or disclose private information.",
  },
  {
    title: "Team Review",
    description:
      "Our team will review your posts and findings, evaluate useful suggestions, and identify improvements to implement.",
  },
  {
    title: "Collaborate and Learn",
    description:
      "Communicate with the team, discuss your observations, and learn how an AI-powered product is tested and improved.",
  },
];

export const INTERN_CORE_VALUES = {
  whatMattersMost:
    "Curiosity, attention to detail, honest feedback, clear communication, and a willingness to explore and learn.",
  experienceRequired:
    "No prior professional experience required. We value genuine effort and useful observations over technical jargon.",
};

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
  stipendAmount: "₹30,000/month",
  stipendType: "Fixed",
  stipendDescription: "Fixed stipend of ₹30,000 per month.",
  minimumRequiredInterviews: 1,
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
    summary: "Submit your candidate profile along with your comprehensive Veyrai product analysis and defect log.",
  },
  {
    stage: 2,
    name: "Product & Technical Evaluation",
    summary: "Our engineering team reviews your product findings, problem-solving depth, and AI understanding.",
  },
  {
    stage: 3,
    name: "Veyrai Interview Verification",
    summary: "Shortlisted candidates attend an adaptive technical interview conducted directly by Veyrai.",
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
    name: "Internship Offer & Onboarding",
    summary: "Selected candidates receive an internship offer with a fixed stipend of ₹30,000 per month.",
  },
];
