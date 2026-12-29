import { render, waitFor } from "@testing-library/react";
import * as Sentry from "@sentry/browser";
import React from "react";
import { DuffelAncillaries } from "../../components/DuffelAncillaries/DuffelAncillaries";
import mockPassengers from "../../fixtures/passengers/mock_passengers";

type SentEvent = Record<string, any>;
const sentEvents: SentEvent[] = [];

jest.mock("@sentry/browser", () => {
  const actual = jest.requireActual("@sentry/browser");
  return {
    ...actual,
    init: (options: Record<string, unknown>) =>
      actual.init({
        ...options,
        transport: () => ({
          send: async (envelope: [unknown, [unknown, SentEvent][]]) => {
            for (const [, payload] of envelope[1]) sentEvents.push(payload);
            return {};
          },
          flush: async () => true,
        }),
      }),
  };
});

const CLIENT_KEY = "placeholder_component_client_key";

const errorResponse = (status: number) => ({
  status,
  json: async () => ({
    meta: { request_id: "req_test" },
    errors: [{ message: "Something went wrong" }],
  }),
});

const expectNoSensitiveData = () => {
  const serialized = JSON.stringify(sentEvents);
  expect(serialized).not.toContain(CLIENT_KEY);
  for (const passenger of mockPassengers) {
    expect(serialized).not.toContain(passenger.given_name);
    expect(serialized).not.toContain(passenger.family_name);
    expect(serialized).not.toContain(passenger.email);
    expect(serialized).not.toContain(passenger.phone_number);
    expect(serialized).not.toContain(passenger.born_on);
  }
};

beforeEach(() => {
  sentEvents.length = 0;
  Sentry.getCurrentScope().clear();
});

const renderWithFailingApi = async (debug: boolean) => {
  const eventsBefore = sentEvents.length;
  let failSeatMapRequest: () => void = () => undefined;
  const seatMapResponse = new Promise((resolve) => {
    failSeatMapRequest = () => resolve(errorResponse(500));
  });

  global.fetch = jest.fn((url: string) =>
    url.includes("seat_maps")
      ? seatMapResponse
      : Promise.resolve(errorResponse(500)),
  ) as any;

  const { findByText, unmount } = render(
    <DuffelAncillaries
      debug={debug}
      onPayloadReady={jest.fn()}
      passengers={mockPassengers}
      services={["bags", "seats"]}
      offer_id="off_0000AUde3KY1SptM6ABSfU"
      client_key={CLIENT_KEY}
    />,
  );

  // The offer request fails with a server error and gets reported.
  await findByText("An unknown error occurred while retrieving the offer.");
  await waitFor(() =>
    expect(sentEvents.length).toBeGreaterThanOrEqual(eventsBefore + 1),
  );

  // The seat map request fails afterwards and gets reported too, carrying
  // whatever was recorded on the scope since Sentry was initialised.
  failSeatMapRequest();
  await waitFor(() =>
    expect(sentEvents.length).toBeGreaterThanOrEqual(eventsBefore + 2),
  );
  unmount();
};

describe("DuffelAncillaries error telemetry", () => {
  test("does not send the client key or passenger details to Sentry", async () => {
    await renderWithFailingApi(false);
    expectNoSensitiveData();
    expect(
      sentEvents[sentEvents.length - 1].contexts.props[
        "props.passengers.length"
      ],
    ).toBe(2);
  });

  test("does not send them in debug mode through console breadcrumbs", async () => {
    await renderWithFailingApi(true);
    expectNoSensitiveData();
  });

  test("filters them when they are set on the Sentry scope by the host page", async () => {
    Sentry.setContext("checkout", {
      client_key: CLIENT_KEY,
      passengers: mockPassengers,
    });
    Sentry.setExtra("traveller", mockPassengers[0]);
    Sentry.addBreadcrumb({
      category: "checkout",
      data: { authorization: `Bearer ${CLIENT_KEY}` },
    });
    await renderWithFailingApi(false);
    expectNoSensitiveData();
  });
});
