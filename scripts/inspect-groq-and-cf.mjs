async function inspect() {
  console.log("=== INSPECTING GROQ & CLOUDFLARE & RESEND ===");

  // 1. Groq Models
  console.log("\n1. Querying Groq models...");
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { "Authorization": `Bearer ${process.env.GROQ_API_KEY}` }
    });
    const data = await res.json();
    if (res.ok) {
      console.log("Groq available models:", data.data?.map(m => m.id));
      // Test the first chat model
      const chatModel = data.data?.find(m => m.id.includes("llama") || m.id.includes("mixtral") || m.id.includes("gemma"))?.id || data.data?.[0]?.id;
      if (chatModel) {
        console.log(`Testing Groq generation with model: ${chatModel}...`);
        const start = Date.now();
        const testRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.GROQ_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: chatModel,
            messages: [{ role: "user", content: "Reply: GROQ_WORKING" }],
            max_tokens: 10,
          }),
        });
        const testData = await testRes.json();
        console.log(`Groq [${chatModel}] response (${Date.now() - start}ms):`, testData.choices?.[0]?.message?.content);
      }
    } else {
      console.error("Groq models error:", data);
    }
  } catch (e) {
    console.error("Groq exception:", e.message);
  }

  // 2. Cloudflare Models
  console.log("\n2. Testing Cloudflare with @cf/meta/llama-3.1-8b-instruct...");
  try {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const start = Date.now();
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/meta/llama-3.1-8b-instruct`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.CLOUDFLARE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Reply: CF_WORKING" }],
        max_tokens: 10,
      }),
    });
    const data = await res.json();
    console.log(`Cloudflare response (${Date.now() - start}ms):`, data.result?.response || data);
  } catch (e) {
    console.error("Cloudflare exception:", e.message);
  }

  // 3. Resend email send test (dry/safe)
  console.log("\n3. Testing Resend Email API...");
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "onboarding@resend.dev",
        to: "delivered@resend.dev",
        subject: "Veyra Platform System Test",
        html: "<p>Veyra AI Interviewer notification test.</p>",
      }),
    });
    const data = await res.json();
    console.log("Resend response:", data);
  } catch (e) {
    console.error("Resend exception:", e.message);
  }
}

inspect();
