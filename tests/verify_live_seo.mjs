import https from "node:https";

const pages = [
  "/",
  "/product",
  "/features",
  "/how-it-works",
  "/ai-interviewer",
  "/coding-interview",
  "/system-design-interview",
  "/interview-prep",
  "/about",
  "/faq",
  "/contact",
  "/pricing",
  "/privacy",
  "/terms",
  "/robots.txt",
  "/sitemap.xml",
];

async function checkUrl(path) {
  return new Promise((resolve) => {
    https.get(`https://veyra-three-mu.vercel.app${path}`, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        const titleMatch = data.match(/<title>(.*?)<\/title>/);
        const canonicalMatch = data.match(/rel="canonical"[^>]*href="([^"]*)"/) || data.match(/href="([^"]*)"[^>]*rel="canonical"/);
        resolve({
          path,
          status: res.statusCode,
          title: titleMatch ? titleMatch[1] : (path.endsWith(".txt") || path.endsWith(".xml") ? "OK" : "N/A"),
          canonical: canonicalMatch ? canonicalMatch[1] : "N/A",
        });
      });
    }).on("error", (err) => resolve({ path, error: err.message }));
  });
}

async function run() {
  console.log("Checking live production endpoints on Vercel deployment:\n");
  for (const p of pages) {
    const res = await checkUrl(p);
    console.log(`[${res.status}] ${p}`);
    if (res.title !== "OK" && res.title !== "N/A") console.log(`   Title: ${res.title}`);
    if (res.canonical !== "N/A") console.log(`   Canonical: ${res.canonical}`);
  }

  // Check private route robots tag
  const dashRes = await new Promise((resolve) => {
    https.get("https://veyra-three-mu.vercel.app/dashboard", (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        const robotsMatch = data.match(/name="robots"[^>]*content="([^"]*)"/);
        resolve(robotsMatch ? robotsMatch[1] : "None");
      });
    });
  });
  console.log(`\nPrivate Route /dashboard robots tag: ${dashRes}`);
}

run();
