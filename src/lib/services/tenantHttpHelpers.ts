import { AuthorizationError } from "../auth/authorization.ts";
import { PRIVATE_NO_STORE_HEADERS } from "../../cloudflare/edgeShared.ts";
import {
  TenantConflictError,
  TenantNotFoundError,
  TenantValidationError,
  isSchemaNotMigratedError,
} from "./organizationProvisioningService.ts";

export function tenantJsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: PRIVATE_NO_STORE_HEADERS,
  });
}

export function handleTenantRouteError(err: unknown, context: string): Response {
  if (err instanceof AuthorizationError) {
    return tenantJsonResponse({ error: err.message }, err.statusCode || 403);
  }
  if (err instanceof TenantValidationError) {
    return tenantJsonResponse({ error: err.message }, 400);
  }
  if (err instanceof TenantNotFoundError) {
    return tenantJsonResponse({ error: err.message }, 404);
  }
  if (err instanceof TenantConflictError) {
    return tenantJsonResponse({ error: err.message }, 409);
  }
  if (isSchemaNotMigratedError(err)) {
    return tenantJsonResponse(
      {
        error: "Phase 2 organisation database migration has not been applied on this database yet.",
        migrationPending: true,
      },
      503
    );
  }
  console.error(`[${context}] Unexpected tenant route error:`, err);
  return tenantJsonResponse({ error: "Internal server error" }, 500);
}
