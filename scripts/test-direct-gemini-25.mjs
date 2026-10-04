async function testGemini25Flash() {
  const geminiKey = process.env.GEMINI_API_KEY;
  const start = Date.now();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${geminiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{
        parts: [{
          text: `You are Elena Rostova, a Principal Technical Architect conducting a live technical interview.
The candidate said: "I am from Nalla Malla Reddy Engineering College" after being asked about caching.
Respond naturally to the candidate in 1-2 sentences. Return JSON:
{"speech": "...", "intent": "OFF_TOPIC_REDIRECTION"}`
        }]
      }],
      generationConfig: {
        responseMimeType: "application/json",
        maxOutputTokens: 150,
      }
    }),
  });

  const data = await res.json();
  console.log(`Direct Gemini 2.5 Flash took ${Date.now() - start}ms:`);
  console.log(JSON.stringify(data, null, 2));
}
testGemini25Flash();
