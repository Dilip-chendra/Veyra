async function test() {
  const start = Date.now();
  console.log("Sending prompt to Ollama qwen2.5:7b...");
  const res = await fetch("http://127.0.0.1:11434/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "qwen2.5:7b",
      prompt: 'Classify intent of candidate asking: "Why should I answer you?". Return JSON with intent and short conversational response.',
      stream: false,
      format: "json",
    }),
  });
  const data = await res.json();
  console.log("Elapsed:", Date.now() - start, "ms");
  console.log("Response:", data.response);
}
test();
