async function checkLive() {
  const res = await fetch("https://veyrai.world/");
  const html = await res.text();

  const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
  const canonicalMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/i);

  console.log("Status:", res.status);
  console.log("Live Title:", titleMatch ? titleMatch[1] : "NONE");
  console.log("Live Description:", descMatch ? descMatch[1] : "NONE");
  console.log("Live Canonical:", canonicalMatch ? canonicalMatch[1] : "NONE");

  const jsonLdRegex = /<script\s+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let count = 0;
  while ((match = jsonLdRegex.exec(html)) !== null) {
    count++;
    try {
      const parsed = JSON.parse(match[1]);
      console.log(`JSON-LD #${count}:`, Array.isArray(parsed) ? parsed.map(p => p["@type"]) : parsed["@type"]);
      if (Array.isArray(parsed)) {
        parsed.forEach(p => {
          if (p["@type"] === "WebSite" && p.hasPart) {
            console.log("WebSite hasPart count:", p.hasPart.length);
          }
          if (p["@type"] === "ItemList") {
            console.log("ItemList elements:", p.itemListElement?.map(e => e.name));
          }
        });
      }
    } catch (e) {
      console.log(`JSON-LD #${count} parse error:`, e.message);
    }
  }

  // Check nav links in HTML
  const navMatch = html.match(/<nav[\s\S]*?<\/nav>/i);
  if (navMatch) {
    const links = [...navMatch[0].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    console.log("Nav links found in HTML:", [...new Set(links)]);
  }
}

checkLive().catch(console.error);
