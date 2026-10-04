async function testHF() {
  const token = process.env.HUGGINGFACE_API_KEY;
  console.log("Testing Hugging Face router v1...");
  try {
    const res = await fetch("https://router.huggingface.co/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "meta-llama/Llama-3.2-1B-Instruct",
        messages: [{ role: "user", content: "Reply: HF_OK" }],
        max_tokens: 10,
      }),
    });
    const data = await res.json();
    console.log("HF router status:", res.status, data);
  } catch (e) {
    console.log("HF router exception:", e.message);
  }
}
testHF();
