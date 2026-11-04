import assert from "node:assert";
import test from "node:test";

const TWO_PART_TLDS = new Set([
  "co.uk", "org.uk", "me.uk", "ltd.uk",
  "com.sg", "edu.sg", "gov.sg", "org.sg",
  "co.in", "org.in", "net.in", "ac.in", "gov.in", "gen.in", "res.in",
  "com.au", "net.au", "org.au", "edu.au",
  "co.nz", "net.nz", "org.nz",
  "co.jp", "ne.jp", "ac.jp", "go.jp",
  "co.kr", "ne.kr", "re.kr",
  "com.br", "net.br", "org.br",
  "com.mx", "org.mx", "edu.mx",
  "co.za", "org.za", "net.za",
  "com.hk", "org.hk", "edu.hk",
  "com.tw", "org.tw", "club.tw",
  "com.my", "org.my", "net.my",
  "co.id", "or.id", "ac.id",
  "com.ph", "org.ph", "net.ph",
]);

function extractRootDomain(hostnameOrUrl) {
  if (!hostnameOrUrl) return "";
  let host = String(hostnameOrUrl).trim().toLowerCase();
  try {
    if (host.includes("://")) {
      host = new URL(host).hostname.toLowerCase();
    }
  } catch {}
  host = host.replace(/^www\./, "");
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join(".");
  if (TWO_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join(".");
  }
  return parts.slice(-2).join(".");
}

test("extractRootDomain correctly parses subdomains", () => {
  assert.strictEqual(extractRootDomain("careers.carousell.com"), "carousell.com");
  assert.strictEqual(extractRootDomain("https://careers.carousell.com/jobs"), "carousell.com");
  assert.strictEqual(extractRootDomain("www.amazon.jobs"), "amazon.jobs");
  assert.strictEqual(extractRootDomain("jobs.barclays.co.uk"), "barclays.co.uk");
  assert.strictEqual(extractRootDomain("swiggy.in"), "swiggy.in");
});
