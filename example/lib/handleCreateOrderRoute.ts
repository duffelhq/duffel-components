import http, { type IncomingMessage, type ServerResponse } from "http";
import { createOrderOnDuffel } from "./createOrderOnDuffel.ts";
import { hasValidCreateOrderToken } from "./createOrderToken.ts";
import type { ServerContext } from "./types.ts";

export async function handleCreateOrderRoute(
  context: ServerContext,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "POST") {
    response.writeHead(404);
    response.end(http.STATUS_CODES[404]);
    return;
  }

  if (!hasValidCreateOrderToken(request, context.createOrderToken)) {
    response.writeHead(403);
    response.end(http.STATUS_CODES[403]);
    return;
  }

  await createOrderOnDuffel(
    request,
    response,
    context.environment,
    context.duffelHeaders,
  );
}
