async function testAll() {
  console.log("=== COMPREHENSIVE PROVIDER CREDENTIAL & API HEALTH AUDIT ===");

  const results = {};

  // 1. Groq
  console.log("\n1. Testing Groq API...");
  try {
    const key = process.env.GROQ_API_KEY;
    const start = Date.now();
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "qwen/qwen3.8-27b",
        messages: [{ role: "user", content: "Respond with exactly: GROQ_OK" }],
        max_tokens: 10,
      }),
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok) {
      console.log(`-> GROQ SUCCESS (${latency}ms):`, data.choices?.[0]?.message?.content?.trim());
      results.groq = { status: "PASS", latency, model: "qwen/qwen3.8-27b" };
    } else {
      console.error("-> GROQ ERROR:", data.error?.message || data);
      results.groq = { status: "FAIL", error: data.error?.message };
    }
  } catch (e) {
    console.error("-> GROQ EXCEPTION:", e.message);
    results.groq = { status: "FAIL", error: e.message };
  }

  // 2. Mistral AI
  console.log("\n2. Testing Mistral AI API...");
  try {
    const key = process.env.MISTRAL_API_KEY;
    const start = Date.now();
    const res = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "open-mistral-7b",
        messages: [{ role: "user", content: "Respond with exactly: MISTRAL_OK" }],
        max_tokens: 10,
      }),
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok) {
      console.log(`-> MISTRAL SUCCESS (${latency}ms):`, data.choices?.[0]?.message?.content?.trim());
      results.mistral = { status: "PASS", latency, model: "open-mistral-7b" };
    } else {
      console.error("-> MISTRAL ERROR:", data.message || data);
      results.mistral = { status: "FAIL", error: data.message || JSON.stringify(data) };
    }
  } catch (e) {
    console.error("-> MISTRAL EXCEPTION:", e.message);
    results.mistral = { status: "FAIL", error: e.message };
  }

  // 3. GitHub API
  console.log("\n3. Testing GitHub API...");
  try {
    const token = process.env.GITHUB_TOKEN;
    const start = Date.now();
    const res = await fetch("https://api.github.com/user", {
      headers: {
        "Authorization": `Bearer ${token}`,
        "User-Agent": "Veyra-AI-Platform",
      },
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok) {
      console.log(`-> GITHUB SUCCESS (${latency}ms): User: ${data.login}, RateLimit remaining: ${res.headers.get("x-ratelimit-remaining")}`);
      results.github = { status: "PASS", latency, user: data.login };
    } else {
      console.error("-> GITHUB ERROR:", data.message);
      results.github = { status: "FAIL", error: data.message };
    }
  } catch (e) {
    console.error("-> GITHUB EXCEPTION:", e.message);
    results.github = { status: "FAIL", error: e.message };
  }

  // 4. Firecrawl (v2 API)
  console.log("\n4. Testing Firecrawl API (v2)...");
  try {
    const key = process.env.FIRECRAWL_API_KEY;
    const start = Date.now();
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: "https://example.com",
        formats: ["markdown"],
      }),
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok && (data.success || data.data?.markdown || data.markdown)) {
      console.log(`-> FIRECRAWL SUCCESS (${latency}ms): Scraped markdown successfully`);
      results.firecrawl = { status: "PASS", latency };
    } else {
      console.error("-> FIRECRAWL ERROR:", data.error || data);
      results.firecrawl = { status: "FAIL", error: data.error || JSON.stringify(data) };
    }
  } catch (e) {
    console.error("-> FIRECRAWL EXCEPTION:", e.message);
    results.firecrawl = { status: "FAIL", error: e.message };
  }

  // 5. Cloudflare Workers AI
  console.log("\n5. Testing Cloudflare Workers AI...");
  try {
    const key = process.env.CLOUDFLARE_API_KEY;
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const start = Date.now();
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/meta/llama-3.1-8b-instruct`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [{ role: "user", content: "Respond with exactly: CLOUDFLARE_OK" }],
        max_tokens: 10,
      }),
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok && data.success) {
      console.log(`-> CLOUDFLARE SUCCESS (${latency}ms):`, data.result?.response?.trim());
      results.cloudflare = { status: "PASS", latency };
    } else {
      console.error("-> CLOUDFLARE ERROR:", data.errors || data);
      results.cloudflare = { status: "FAIL", error: JSON.stringify(data.errors || data) };
    }
  } catch (e) {
    console.error("-> CLOUDFLARE EXCEPTION:", e.message);
    results.cloudflare = { status: "FAIL", error: e.message };
  }

  // 6. Hugging Face
  console.log("\n6. Testing Hugging Face API...");
  try {
    const key = process.env.HUGGINGFACE_API_KEY;
    const start = Date.now();
    const res = await fetch("https://router.huggingface.co/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "meta-llama/Llama-3.1-8B-Instruct",
        messages: [{ role: "user", content: "Respond with exactly: HF_OK" }],
        max_tokens: 10,
      }),
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok) {
      console.log(`-> HUGGING FACE SUCCESS (${latency}ms):`, data.choices?.[0]?.message?.content?.trim());
      results.huggingface = { status: "PASS", latency, model: "meta-llama/Llama-3.1-8B-Instruct" };
    } else {
      console.error("-> HUGGING FACE ERROR:", data.error || data);
      results.huggingface = { status: "FAIL", error: data.error || JSON.stringify(data) };
    }
  } catch (e) {
    console.error("-> HUGGING FACE EXCEPTION:", e.message);
    results.huggingface = { status: "FAIL", error: e.message };
  }

  // 7. Resend API
  console.log("\n7. Testing Resend API...");
  try {
    const key = process.env.RESEND_API_KEY;
    const start = Date.now();
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "onboarding@resend.dev",
        to: "delivered@resend.dev",
        subject: "Veyra System Verification",
        html: "<p>Verification pulse</p>",
      }),
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok && data.id) {
      console.log(`-> RESEND SUCCESS (${latency}ms): Email dispatched (ID: ${data.id})`);
      results.resend = { status: "PASS", latency, emailId: data.id };
    } else {
      console.error("-> RESEND ERROR:", data.message || data);
      results.resend = { status: "FAIL", error: data.message };
    }
  } catch (e) {
    console.error("-> RESEND EXCEPTION:", e.message);
    results.resend = { status: "FAIL", error: e.message };
  }

  // 8. OpenRouter
  console.log("\n8. Testing OpenRouter API...");
  try {
    const key = process.env.OPENROUTER_API_KEY;
    const start = Date.now();
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: "Say OPENROUTER_OK" }],
        max_tokens: 10,
      }),
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok) {
      console.log(`-> OPENROUTER SUCCESS (${latency}ms):`, data.choices?.[0]?.message?.content?.trim());
      results.openrouter = { status: "PASS", latency };
    } else {
      console.error("-> OPENROUTER ERROR:", data.error?.message);
      results.openrouter = { status: "FAIL", error: data.error?.message };
    }
  } catch (e) {
    results.openrouter = { status: "FAIL", error: e.message };
  }

  // 9. Cartesia
  console.log("\n9. Testing Cartesia Voice API...");
  try {
    const key = process.env.CARTESIA_API_KEY;
    const start = Date.now();
    const res = await fetch("https://api.cartesia.ai/voices", {
      headers: {
        "X-API-Key": key,
        "Cartesia-Version": "2024-06-10",
      },
    });
    const data = await res.json();
    const latency = Date.now() - start;
    if (res.ok && Array.isArray(data)) {
      console.log(`-> CARTESIA SUCCESS (${latency}ms): ${data.length} voices accessible`);
      results.cartesia = { status: "PASS", latency, count: data.length };
    } else {
      console.error("-> CARTESIA ERROR:", data);
      results.cartesia = { status: "FAIL", error: JSON.stringify(data) };
    }
  } catch (e) {
    results.cartesia = { status: "FAIL", error: e.message };
  }

  console.log("\n=== SUMMARY OF ALL CREDENTIALS ===");
  console.table(results);
}

testAll();
