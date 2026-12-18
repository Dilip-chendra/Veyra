import type { EdgeEnv, EdgeExecutionContext } from "@/cloudflare/edgeShared";

export function createNodeEdgeBridgeContext(): {
  env: EdgeEnv;
  ctx: EdgeExecutionContext;
} {
  return {
    env: process.env as unknown as EdgeEnv,
    ctx: {
      waitUntil: (promise: Promise<unknown>) => {
        Promise.resolve(promise).catch(() => {});
      },
    },
  };
}
