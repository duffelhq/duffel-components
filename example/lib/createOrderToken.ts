import { randomBytes, timingSafeEqual } from "crypto";
import type { IncomingMessage } from "http";

export const CREATE_ORDER_TOKEN_HEADER = "x-example-create-order-token";

export function generateCreateOrderToken(): string {
  return randomBytes(32).toString("hex");
}

export function hasValidCreateOrderToken(
  request: IncomingMessage,
  createOrderToken: string,
): boolean {
  const providedToken = request.headers[CREATE_ORDER_TOKEN_HEADER];

  if (typeof providedToken !== "string") {
    return false;
  }

  const provided = Buffer.from(providedToken);
  const expected = Buffer.from(createOrderToken);

  return (
    provided.length === expected.length && timingSafeEqual(provided, expected)
  );
}
