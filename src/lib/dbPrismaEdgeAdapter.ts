import { db } from "./db.ts";

/**
 * Lightweight Node/Prisma adapter implementing the subset of `@neondatabase/serverless`
 * `neon()` callable + `.transaction([...])` API used by Edge handlers, so local Node
 * development and automated tests execute identically over Prisma TCP without altering
 * the zero-Prisma Cloudflare Edge bundle.
 */
export function createPrismaSqlAdapter(): any {
  const exec = (q: string, params: any[] = []) => {
    const returnsRows = /^\s*SELECT\b|\bRETURNING\b/i.test(q);
    return returnsRows
      ? (db.$queryRawUnsafe(q, ...params) as any)
      : (db.$executeRawUnsafe(q, ...params).then(() => []) as any);
  };

  const sqlFn: any = (q: string, params: any[] = []) => {
    let promise: Promise<any[]> | null = null;
    const run = (): Promise<any[]> => (promise ??= exec(q, params));
    return {
      __q: q,
      __params: params,
      then: (onFulfilled: any, onRejected: any) => run().then(onFulfilled, onRejected),
      catch: (onRejected: any) => run().catch(onRejected),
    };
  };

  sqlFn.transaction = async (items: any[]) => {
    const results: any[] = [];
    await db.$transaction(
      async (tx) => {
        for (const item of items) {
          const returnsRows = /^\s*SELECT\b|\bRETURNING\b/i.test(item.__q);
          if (returnsRows) {
            results.push(await tx.$queryRawUnsafe(item.__q, ...(item.__params || [])));
          } else {
            await tx.$executeRawUnsafe(item.__q, ...(item.__params || []));
            results.push([]);
          }
        }
      },
      { maxWait: 10000, timeout: 15000 }
    );
    return results;
  };

  return sqlFn;
}
