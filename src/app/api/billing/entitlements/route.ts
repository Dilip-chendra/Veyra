import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { EntitlementService } from "../../../../lib/services/entitlementService.ts";
import { DeviceService } from "../../../../lib/services/deviceService.ts";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const deviceContext = DeviceService.extractDeviceContext(req);
    const summary = await EntitlementService.getEntitlements(session.userId, deviceContext.installationId);

    const response = Response.json({
      success: true,
      ...summary,
    });

    DeviceService.setDeviceCookies(response, deviceContext.signedToken, deviceContext.installationId);

    return response;
  } catch (error: any) {
    console.error("[Billing Entitlements API Error]:", error);
    return Response.json(
      { error: error?.message || "Failed to retrieve entitlement status" },
      { status: 500 }
    );
  }
}
