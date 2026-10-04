async function testChat(model) {
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const start = Date.now();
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
      messages: [
        {
          role: "system",
          content: "You are an expert technical interviewer at Google/Stripe. Return JSON only: {\"decision\": \"FOLLOW_UP\", \"speech\": \"...\"}"
        },
        {
          role: "user",
          content: "The candidate said: 'I am from Nalla Malla Reddy Engineering College' in response to a question about caching."
        }
      ],
      max_tokens: 150,
      temperature: 0.2,
    }),
  });

  const duration = Date.now() - start;
  const data = await res.json();
  if (res.ok) {
    console.log(`[${model}] SUCCESS in ${duration}ms!`);
    console.log("Output:", data.choices?.[0]?.message?.content);
    return true;
  } else {
    console.log(`[${model}] Failed:`, data);
    return false;
  }
}

async function run() {
  const models = [
    "meta-llama/llama-3.3-70b-instruct",
    "openai/gpt-4o-mini",
    "google/gemini-flash-1.5",
    "deepseek/deepseek-chat",
  ];
  for (const m of models) {
    console.log(`Testing ${m}...`);
    const ok = await testChat(m);
    if (ok) break;
  }
}
run();
