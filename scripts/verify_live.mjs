async function testLive() {
  const urls = [
    'https://veyrai.world/',
    'https://veyrai.world/ai-interview',
    'https://veyrai.world/ai-mock-interview',
    'https://veyrai.world/coding-interview',
    'https://veyrai.world/system-design-interview',
    'https://veyrai.world/voice-ai-interviewer',
    'https://veyrai.world/pricing',
    'https://veyrai.world/robots.txt',
    'https://veyrai.world/sitemap.xml',
    'https://veyrai.world/coding',
    'https://veyrai.world/system-design'
  ];

  console.log('--- LIVE PRODUCTION AUDIT: https://veyrai.world ---\n');

  for (const url of urls) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      const status = res.status;
      let extra = '';

      if (status === 200) {
        const text = await res.text();
        const titleMatch = text.match(/<title>([^<]+)<\/title>/);
        const canonicalMatch = text.match(/<link[^>]+rel=["']canonical["'][^>]*>/i);
        const robotsMatch = text.match(/<meta[^>]+name=["']robots["'][^>]*>/i);
        extra = `| Title: ${titleMatch ? titleMatch[1].slice(0, 45) + '...' : 'N/A'}`;
        if (canonicalMatch) extra += ` | Canonical: ${canonicalMatch[0]}`;
        if (robotsMatch) extra += ` | Robots: ${robotsMatch[0]}`;
      } else if (status >= 300 && status < 400) {
        extra = `| Location: ${res.headers.get('location')}`;
      }
      console.log(`[${status}] ${url} ${extra}`);
    } catch (err) {
      console.error(`[ERROR] ${url}:`, err.message);
    }
  }
}

testLive();
