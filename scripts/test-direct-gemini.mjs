async function testDirectGemini() {
  const geminiKey = process.env.GEMINI_API_KEY;
  console.log("Listing available models from generativelanguage API...");
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiKey}`);
    const data = await res.json();
    if (res.ok) {
      console.log("Direct Gemini models:", data.models?.map(m => m.name).slice(0, 10));
    } else {
      console.log("Direct Gemini list failed:", data);
    }
  } catch (e) {
    console.log("Direct Gemini exception:", e.message);
  }
}
testDirectGemini();
