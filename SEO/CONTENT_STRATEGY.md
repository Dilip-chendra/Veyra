# Veyrai People-First SEO Content Strategy & Editorial Framework

**Objective:** Build an authoritative, search-intent-driven technical interview knowledge hub that ranks for high-intent queries, earns genuine editorial citations, and converts qualified engineering candidates into active practice users.

---

## 1. Core Topic Clusters & Architecture

Veyrai's content architecture is built on three interconnected pillar clusters designed to satisfy candidates across every stage of the technical interview journey:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        PILLAR 1: CORE SIMULATION                       │
│    /ai-mock-interview • /ai-interview-practice • /ai-interview         │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
         ┌──────────────────────────┴──────────────────────────┐
         ▼                                                     ▼
┌─────────────────────────────────┐   ┌──────────────────────────────────┐
│   PILLAR 2: SPECIALIZED TRACKS  │   │    PILLAR 3: METHOD & MASTERY    │
│ • /technical-ai-interview       │   │ • /interview-readiness-checklist │
│ • /system-design-interview      │   │ • /ai-interview-feedback         │
│ • /behavioral-ai-interview      │   │ • /ai-interview-preparation      │
│ • /resume-based-interview-prep  │   │ • /blog/* (In-depth Guides)      │
│ • /ai-interview-for-developers  │   └──────────────────────────────────┘
│ • /ai-interview-for-students    │
│ • /ai-interview-for-ai-ml-eng   │
└─────────────────────────────────┘
```

### Cluster 1: Foundational Category & Simulator Discovery
- **Primary Pages:** `/ai-interview`, `/ai-mock-interview`, `/ai-interview-practice`, `/voice-ai-interviewer`.
- **Search Intent:** Commercially valuable non-brand searches ("ai mock interview", "voice interview practice", "online mock interview").
- **Conversion Goal:** Direct signup for a calibrated practice session.

### Cluster 2: Role-Specific Technical & Architectural Specialization
- **Primary Pages:** `/technical-ai-interview`, `/system-design-interview`, `/coding-interview`, `/ai-interview-for-ai-ml-engineers`, `/ai-interview-for-developers`, `/ai-interview-for-students`, `/resume-based-interview-practice`, `/behavioral-ai-interview`.
- **Search Intent:** Segmented technical intent ("system design mock interview", "behavioral ai interview star method", "faang technical interview practice").
- **Conversion Goal:** Role calibration setup and targeted interview launch.

### Cluster 3: Deep Educational Guides, Rubrics & Linkable Tools
- **Primary Pages:** `/interview-readiness-checklist`, `/ai-interview-feedback`, `/blog/*`.
- **Search Intent:** Informational intent ("how do ai interviewers evaluate candidates", "top 25 technical interview questions", "how to prepare for an ai interview").
- **Conversion Goal:** Interactive diagnostic tool usage, bookmarking, editorial backlinks, and organic funnel progression.

---

## 2. Editorial Standards & E-E-A-T Compliance

Google's Search Quality Rater Guidelines prioritize **Experience, Expertise, Authoritativeness, and Trustworthiness (E-E-A-T)**, especially for career and employment topics. Veyrai enforces strict editorial principles:

### 1. Proof Over Assertion
- Never claim "Veyrai is the #1 platform in the world" or "Guaranteed 100% job offer rate".
- State factual capabilities: *"Veyrai conducts interviews with sub-200ms voice latency, executes candidate code in an isolated multi-language Piston sandbox, and cites verbatim timestamped transcript excerpts in scorecards."*

### 2. Original Engineering Insight
- Articles must include concrete code snippets, architectural trade-off diagrams, or real mathematical Big-O bounds.
- Explain the **why**: e.g., not just "use sliding window", but why sliding window reduces time complexity from $\mathcal{O}(n^2)$ to $\mathcal{O}(n)$ by maintaining state invariants.

### 3. Clear Author Attribution & Bio
- All articles are authored by identified engineering practitioners and evaluator leads (e.g., Marcus Vance, Engineering Director & Evaluator Lead).
- No anonymous or fabricated pseudonyms.

### 4. Zero Generic AI Regurgitation
- No shallow "top 5 tips" written with generic filler text.
- Every guide must address real candidate failure modes, subtle edge cases, and actionable solutions.

---

## 3. Internal Linking Architecture

Internal links establish topic authority, pass link equity, and guide candidates toward conversion:

1. **Horizontal Peer Linking:** Every specialized track links to complementary tracks (e.g., `/coding-interview` links to `/system-design-interview` and `/behavioral-ai-interview`).
2. **Contextual Upward Linking:** Every blog post links back to the parent category pillar (`/ai-mock-interview` or `/technical-ai-interview`) within the first two paragraphs using descriptive anchor text.
3. **Tool Ingestion Funnel:** Educational articles link to the interactive `/interview-readiness-checklist` as a natural next step for self-assessment.
4. **Permanent Global Crawlability:** All 30 public canonical routes are hardcoded into `src/components/layout/Footer.tsx`, guaranteeing search bots can reach any page within two hops from the homepage.

---

## 4. Conversion Paths & User Journeys

Organic traffic must convert into active practice sessions. Every page implements a structured conversion hierarchy:

```
[Organic Search Landing]
         │
         ▼
[High-Value Educational Content / Interactive Tool]
         │
         ▼
[Primary In-Context CTA: "Start Free Calibration Interview"]
         │
         ▼
[/signup / Registration]
         │
         ▼
[/interviews/new / Role & Seniority Setup]
         │
         ▼
[Live Voice AI Mock Interview Session]
         │
         ▼
[/interviews/[id]/report / Instant Verified Scorecard]
         │
         ▼
[Repeat Practice: 1-Time Credits (₹100/₹300) or Monthly Subscription]
```

---

## 5. Content Freshness & Maintenance Cycle

Content will be systematically reviewed and updated based on:
1. **Search Console Query Signals:** If a page gains impressions for unexpected high-value queries, expand the content with dedicated sub-sections addressing those queries.
2. **Platform & Technology Updates:** When new languages, frameworks, or voice models are added to Veyrai, update guides to reflect live features.
3. **Quarterly Technical Review:** Verify that all code examples compile and that industry interview trends remain accurate.
