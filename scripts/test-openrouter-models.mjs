async function checkModels() {
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const res = await fetch("https://openrouter.ai/api/v1/models", {
    headers: { Authorization: `Bearer ${openrouterKey}` }
  });
  const data = await res.json();
  const popular = data.data
    .map(m => ({ id: m.id, name: m.name, context_length: m.context_length }))
    .filter(m => 
      m.id.includes("gemini") || 
      m.id.includes("llama-3.3") || 
      m.id.includes("gpt-4o-mini") || 
      m.id.includes("claude-3.5-haiku") ||
      m.id.includes("deepseek")
    );
  console.log("Found", popular.length, "matching models. Top 15:");
  console.log(popular.slice(0, 15));
}
checkModels();
