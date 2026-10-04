async function testMistral() {
  const token = process.env.MISTRAL_API_KEY;
  const models = ["mistral-small-latest", "open-mistral-7b", "mistral-tiny", "codestral-latest"];
  for (const model of models) {
    try {
      const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Reply: MISTRAL_OK" }],
          max_tokens: 10,
        }),
      });
      const data = await res.json();
      console.log(`[${model}]`, res.status, data.choices?.[0]?.message?.content || data);
      if (res.ok) break;
    } catch (e) {
      console.log(`[${model}] err:`, e.message);
    }
  }
}
testMistral();
