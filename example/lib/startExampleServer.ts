import http, { type Server } from "http";
import { generateCreateOrderToken } from "./createOrderToken.ts";
import { createRequestListener } from "./createRequestListener.ts";
import type { DuffelHeaders, ExampleEnvironment } from "./types.ts";

// The server holds a Duffel API token, so it must not accept connections from
// other machines.
export const EXAMPLE_SERVER_HOST = "127.0.0.1";

interface StartExampleServerArguments {
  duffelHeaders: DuffelHeaders;
  environment: ExampleEnvironment;
  port: number;
}

export function startExampleServer({
  duffelHeaders,
  environment,
  port,
}: StartExampleServerArguments): Promise<Server> {
  const server = http.createServer(
    createRequestListener({
      createOrderToken: generateCreateOrderToken(),
      duffelHeaders,
      environment,
    }),
  );

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, EXAMPLE_SERVER_HOST, () => resolve(server));
  });
}
