async function testHFOld() {
  const token = process.env.HUGGINGFACE_API_KEY;
  const models = ["Qwen/Qwen2.5-7B-Instruct", "mistralai/Mistral-7B-Instruct-v0.3", "meta-llama/Llama-3.1-8B-Instruct"];
  for (const model of models) {
    try {
      const res = await fetch("https://router.huggingface.co/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Reply: HF_WORKING" }],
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
testHFOld();
