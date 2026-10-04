async function testGeminiOnOpenRouter() {
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const models = [
    "google/gemini-2.5-flash",
    "google/gemini-flash-1.5",
    "google/gemini-2.0-flash-exp:free",
    "google/gemini-2.0-flash-001",
    "meta-llama/llama-3.3-70b-instruct",
  ];

  for (const model of models) {
    const start = Date.now();
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${openrouterKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "http://localhost:3000",
          "X-Title": "Veyra AI Interviewer",
        },
        body: JSON.stringify({
          model: model,
          messages: [{ role: "user", content: "Say hi in 5 words." }],
          max_tokens: 20,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        console.log(`[${model}] OK in ${Date.now() - start}ms:`, data.choices?.[0]?.message?.content);
      } else {
        console.log(`[${model}] Error:`, data.error?.message || data.error?.code);
      }
    } catch (e) {
      console.log(`[${model}] Exception:`, e.message);
    }
  }
}

testGeminiOnOpenRouter();
