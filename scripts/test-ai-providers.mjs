async function testProviders() {
  console.log("=== TESTING OPENROUTER & GEMINI API KEYS ===");

  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  // 1. Test OpenRouter
  console.log("\n1. Testing OpenRouter API...");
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
        model: "google/gemini-2.0-flash-001",
        messages: [
          { role: "system", content: "You are an executive interviewer." },
          { role: "user", content: "Say hello and give a one sentence engineering question." },
        ],
        max_tokens: 100,
      }),
    });

    const data = await res.json();
    if (res.ok) {
      console.log("-> OpenRouter SUCCESS! Model:", data.model);
      console.log("-> Response content:", data.choices?.[0]?.message?.content);
    } else {
      console.error("-> OpenRouter Error:", data);
    }
  } catch (err) {
    console.error("-> OpenRouter fetch failed:", err);
  }

  // 2. Test Gemini API
  console.log("\n2. Testing Gemini Direct API...");
  try {
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`;
    const res = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: "Hello, give a one sentence question." }] }],
      }),
    });

    const data = await res.json();
    if (res.ok) {
      console.log("-> Gemini SUCCESS!");
      console.log("-> Response content:", data.candidates?.[0]?.content?.parts?.[0]?.text);
    } else {
      console.error("-> Gemini Error:", data);
    }
  } catch (err) {
    console.error("-> Gemini fetch failed:", err);
  }
}

testProviders();
