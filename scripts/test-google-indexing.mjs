import "dotenv/config";
import { GoogleIndexingService } from "../src/lib/services/googleIndexingService.ts";

async function testLiveIndexing() {
  const url = "https://veyrai.world/jobs/uber-backend-engineer-routing-dispatch";

  console.log("=== STEP 1: VERIFYING PUBLIC JOB URL AVAILABILITY & SCHEMA ===");
  try {
    const pageRes = await fetch(url);
    console.log(`HTTP Status: ${pageRes.status}`);
    const html = await pageRes.text();
    const hasJobPosting = html.includes('"@type":"JobPosting"') || html.includes('"JobPosting"');
    console.log(`Contains JobPosting JSON-LD Schema: ${hasJobPosting}`);
  } catch (err) {
    console.warn(`Public page check error: ${err.message}`);
  }

  console.log("\n=== STEP 2: SUBMITTING URL_UPDATED TO GOOGLE INDEXING API ===");
  const result = await GoogleIndexingService.notifyUrl(url, "URL_UPDATED");
  console.log("Result received from GoogleIndexingService:");
  console.log(JSON.stringify(result, null, 2));

  console.log("\n=== STEP 3: QUERYING NOTIFICATION METADATA FROM GOOGLE ===");
  const metadata = await GoogleIndexingService.getNotificationStatus(url);
  console.log("Metadata received from Google:");
  console.log(JSON.stringify(metadata, null, 2));
}

testLiveIndexing().catch(console.error);
