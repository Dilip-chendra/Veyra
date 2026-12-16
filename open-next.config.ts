import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({
  // Keep cold-start route preloading disabled to stay within Cloudflare Workers Free CPU budget
  routePreloadingBehavior: "none",
});
