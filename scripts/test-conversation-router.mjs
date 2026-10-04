import { ConversationRouter } from "../src/lib/services/conversationRouter.ts";

console.log("=== TESTING CONVERSATIONAL UNDERSTANDING LAYER ===");

const baseContext = {
  lastInterviewerQuestion: "Could you walk me through your background and the most architecturally challenging project you've owned recently?",
  unresolvedQuestion: "Could you walk me through your background and the most architecturally challenging project you've owned recently?",
  history: [],
  role: "Full Stack Software Engineer",
  interviewerName: "Elena Rostova",
  interviewerGender: "female",
  style: "PROFESSIONAL",
  difficulty: "MEDIUM",
  elapsedSeconds: 15,
  durationMinutes: 30,
};

const testCases = [
  // 1. Repeat variations
  { utterance: "Can you repeat the question again?", expectedIntent: "ASK_REPEAT" },
  { utterance: "Could you say that again?", expectedIntent: "ASK_REPEAT" },
  { utterance: "I didn't catch that, what was the question?", expectedIntent: "ASK_REPEAT" },
  { utterance: "Sorry, pardon me, repeat please", expectedIntent: "ASK_REPEAT" },

  // 2. Why should I answer you variations
  { utterance: "Why should I answer you?", expectedIntent: "ASK_FOR_REASON" },
  { utterance: "Why are you asking me this question?", expectedIntent: "ASK_FOR_REASON" },
  { utterance: "Why do you need to know about that?", expectedIntent: "ASK_FOR_REASON" },

  // 3. Who are you / Identity
  { utterance: "Who are you?", expectedIntent: "META_QUESTION_IDENTITY" },
  { utterance: "Are you an AI or a real human?", expectedIntent: "META_QUESTION_IDENTITY" },
  { utterance: "Can you explain yourself first?", expectedIntent: "META_QUESTION_IDENTITY" },
  { utterance: "Introduce yourself please", expectedIntent: "META_QUESTION_IDENTITY" },

  // 4. Clarification / Concept
  { utterance: "What do you mean by scalability here?", expectedIntent: "ASK_CLARIFICATION" },
  { utterance: "What do you mean by that?", expectedIntent: "ASK_EXPLANATION" },
  { utterance: "What are you looking for in my answer?", expectedIntent: "ASK_EXPLANATION" },

  // 5. Rephrase
  { utterance: "Could you ask that differently?", expectedIntent: "ASK_REPHRASE" },

  // 6. Challenge premise / disagreement
  { utterance: "I actually disagree with that assumption because the bottleneck wasn't the database.", expectedIntent: "CHALLENGE_PREMISE" },

  // 7. Correction
  { utterance: "Actually, I said PostgreSQL, not MongoDB.", expectedIntent: "CORRECTION" },

  // 8. Brainstorm open-ended
  { utterance: "I think the architecture could actually be simplified by removing the queue entirely because traffic is low.", expectedIntent: "BRAINSTORM_OPEN_ENDED" },

  // 9. Pause
  { utterance: "Wait a second, let me think about that.", expectedIntent: "ASK_PAUSE" },

  // 10. Greetings
  { utterance: "Hello Elena, good morning.", expectedIntent: "CASUAL_GREETING" },

  // 11. Genuine Technical Answer
  { utterance: "In our payment service, we designed an event-driven architecture using Kafka for transaction logs and PostgreSQL with read replicas to guarantee ACID compliance while supporting 10,000 writes per second.", expectedIntent: "TECHNICAL_ANSWER" },
];

let allPassed = true;

for (const tc of testCases) {
  const result = ConversationRouter.routeTurn({
    ...baseContext,
    candidateUtterance: tc.utterance,
  });

  const passed = result.intent === tc.expectedIntent;
  console.log(`[${passed ? "PASS" : "FAIL"}] "${tc.utterance}" -> Classified: ${result.intent} (Expected: ${tc.expectedIntent})`);
  if (!passed) allPassed = false;
  if (result.isConversational) {
    console.log(`       -> Spoken Response: "${result.response?.question}"`);
  }
}

console.log("\n=================================================");
console.log("CONVERSATIONAL UNDERSTANDING TEST:", allPassed ? "ALL PASSED" : "FAILED");
console.log("=================================================");
if (!allPassed) process.exit(1);
