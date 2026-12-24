/**
 * @jest-environment node
 */
import http, { type IncomingMessage, type Server } from "http";
import type { AddressInfo } from "net";
import path from "path";
import { createRequestListener } from "../../../example/lib/createRequestListener";
import { getDuffelHeaders } from "../../../example/lib/getDuffelHeaders";
import type { ExampleEnvironment } from "../../../example/lib/types";

const PLACEHOLDER_TOKEN = "placeholder-duffel-api-token";
const CREATE_ORDER_TOKEN_HEADER = "x-example-create-order-token";
const ORDER_BODY = JSON.stringify({ data: { selected_offers: ["off_1"] } });

interface RecordedRequest {
  method?: string;
  url?: string;
  authorization?: string;
  body: string;
}

function listen(server: Server, host?: string): Promise<AddressInfo> {
  return new Promise((resolve) => {
    server.listen(0, host, () => resolve(server.address() as AddressInfo));
  });
}

function close(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

function readBody(request: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => resolve(body));
  });
}

function startMockDuffelAPI() {
  const received: RecordedRequest[] = [];
  const server = http.createServer(async (request, response) => {
    const body = await readBody(request);
    received.push({
      method: request.method,
      url: request.url,
      authorization: request.headers.authorization,
      body,
    });
    response.setHeader("Content-Type", "application/json");

    if (request.url?.startsWith("/air/offer_requests")) {
      response.end(
        JSON.stringify({
          data: { offers: [{ id: "off_1", passengers: [{ id: "pas_1" }] }] },
        }),
      );
      return;
    }

    if (request.url?.startsWith("/air/seat_maps")) {
      response.end(JSON.stringify({ data: [] }));
      return;
    }

    response.writeHead(201);
    response.end(JSON.stringify({ data: { id: "ord_1" } }));
  });

  return { server, received };
}

function sendRequest(
  port: number,
  options: {
    method: string;
    path: string;
    headers?: Record<string, string>;
    body?: string;
  },
): Promise<{ status?: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: "127.0.0.1",
        port,
        method: options.method,
        path: options.path,
        headers: options.headers,
      },
      async (response) => {
        resolve({
          status: response.statusCode,
          body: await readBody(response),
        });
      },
    );
    request.on("error", reject);
    request.end(options.body);
  });
}

describe("example server /create-order", () => {
  let duffel: ReturnType<typeof startMockDuffelAPI>;
  let exampleServer: Server;
  let examplePort: number;
  let environment: ExampleEnvironment;
  const createOrderToken = "placeholder-create-order-token";

  const orderRequests = () =>
    duffel.received.filter((request) => request.url === "/air/orders");

  beforeEach(async () => {
    duffel = startMockDuffelAPI();
    const duffelAddress = await listen(duffel.server, "127.0.0.1");
    environment = {
      duffelApiToken: PLACEHOLDER_TOKEN,
      duffelApiUrl: `http://127.0.0.1:${duffelAddress.port}`,
      htmlFilePath: path.resolve(__dirname, "../../../example/index.html"),
      packageVersion: "0.0.0",
      tokenProxyUrl: "https://api.duffel.cards",
    };
    exampleServer = http.createServer(
      createRequestListener({
        duffelHeaders: getDuffelHeaders(PLACEHOLDER_TOKEN),
        environment,
        createOrderToken,
      }),
    );
    examplePort = (await listen(exampleServer, "127.0.0.1")).port;
  });

  afterEach(async () => {
    await close(exampleServer);
    await close(duffel.server);
  });

  it("does not forward an order request that has no create-order token", async () => {
    const response = await sendRequest(examplePort, {
      method: "POST",
      path: "/create-order",
      headers: { "Content-Type": "application/json" },
      body: ORDER_BODY,
    });

    expect(orderRequests()).toHaveLength(0);
    expect(response.status).toBe(403);
  });

  it("does not forward a cross-site style text/plain form post", async () => {
    const response = await sendRequest(examplePort, {
      method: "POST",
      path: "/create-order",
      headers: {
        "Content-Type": "text/plain",
        Origin: "https://attacker.example",
      },
      body: ORDER_BODY,
    });

    expect(orderRequests()).toHaveLength(0);
    expect(response.status).toBe(403);
  });

  it("does not forward an order request with the wrong create-order token", async () => {
    const response = await sendRequest(examplePort, {
      method: "POST",
      path: "/create-order",
      headers: {
        "Content-Type": "application/json",
        [CREATE_ORDER_TOKEN_HEADER]: "not-the-token",
      },
      body: ORDER_BODY,
    });

    expect(orderRequests()).toHaveLength(0);
    expect(response.status).toBe(403);
  });

  it("rejects requests whose Host is not a loopback name (DNS rebinding)", async () => {
    const indexResponse = await sendRequest(examplePort, {
      method: "GET",
      path: "/",
      headers: { Host: `attacker.example:${examplePort}` },
    });
    const orderResponse = await sendRequest(examplePort, {
      method: "POST",
      path: "/create-order",
      headers: {
        Host: `attacker.example:${examplePort}`,
        "Content-Type": "application/json",
        [CREATE_ORDER_TOKEN_HEADER]: createOrderToken,
      },
      body: ORDER_BODY,
    });

    expect(indexResponse.status).toBe(403);
    expect(indexResponse.body).not.toContain(createOrderToken);
    expect(orderResponse.status).toBe(403);
    expect(duffel.received).toHaveLength(0);
  });

  it.each([
    "localhost.attacker.example",
    "attacker.example@localhost",
    "127.0.0.1.attacker.example",
  ])("rejects the look-alike Host %s", async (hostname) => {
    const response = await sendRequest(examplePort, {
      method: "GET",
      path: "/",
      headers: { Host: `${hostname}:${examplePort}` },
    });

    expect(response.status).toBe(403);
    expect(duffel.received).toHaveLength(0);
  });

  it("forwards the order when the page sends the token it was rendered with", async () => {
    const indexResponse = await sendRequest(examplePort, {
      method: "GET",
      path: "/",
      headers: { Host: `localhost:${examplePort}` },
    });
    expect(indexResponse.status).toBe(200);
    expect(indexResponse.body).toContain(
      `"${CREATE_ORDER_TOKEN_HEADER}": "${createOrderToken}"`,
    );

    const orderResponse = await sendRequest(examplePort, {
      method: "POST",
      path: "/create-order",
      headers: {
        Host: `localhost:${examplePort}`,
        "Content-Type": "application/json",
        [CREATE_ORDER_TOKEN_HEADER]: createOrderToken,
      },
      body: ORDER_BODY,
    });

    expect(orderResponse.status).toBe(201);
    expect(orderRequests()).toEqual([
      expect.objectContaining({
        method: "POST",
        authorization: `Bearer ${PLACEHOLDER_TOKEN}`,
        body: ORDER_BODY,
      }),
    ]);
  });
});

describe("startExampleServer", () => {
  it("only listens on the loopback interface", async () => {
    const { startExampleServer } = await import(
      "../../../example/lib/startExampleServer"
    );
    const server: Server = await startExampleServer({
      duffelHeaders: getDuffelHeaders(PLACEHOLDER_TOKEN),
      environment: {
        duffelApiToken: PLACEHOLDER_TOKEN,
        duffelApiUrl: "http://127.0.0.1:1",
        htmlFilePath: "",
        packageVersion: "0.0.0",
        tokenProxyUrl: "https://api.duffel.cards",
      },
      port: 0,
    });

    try {
      expect((server.address() as AddressInfo).address).toBe("127.0.0.1");
    } finally {
      await close(server);
    }
  });
});
