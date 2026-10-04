async function testGroqChat() {
  const models = ["openai/gpt-oss-20b", "qwen/qwen3.8-27b", "openai/gpt-oss-120b"];
  for (const model of models) {
    const start = Date.now();
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Reply: GROQ_IS_ULTRA_FAST" }],
          max_tokens: 15,
        }),
      });
      const data = await res.json();
      console.log(`[${model}] (${Date.now() - start}ms):`, data.choices?.[0]?.message?.content || data);
    } catch (e) {
      console.log(`[${model}] Error:`, e.message);
    }
  }
}
testGroqChat();
