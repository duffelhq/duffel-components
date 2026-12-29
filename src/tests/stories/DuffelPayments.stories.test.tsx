import { render } from "@testing-library/react";
import { loadStripe } from "@stripe/stripe-js";

jest.mock("@stripe/stripe-js", () => ({
  loadStripe: jest.fn(() => new Promise(() => {})),
}));

jest.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  CardElement: () => null,
  useStripe: () => null,
  useElements: () => null,
}));

const PLACEHOLDER = /placeholder/i;

describe("DuffelPayments stories", () => {
  beforeAll(() => {
    delete process.env.STORYBOOK_DUFFEL_PAYMENT_INTENT_CLIENT_TOKEN;
  });

  test("do not ship a real Stripe payment intent credential", async () => {
    const { loadStripe: mockedLoadStripe } = jest.requireMock(
      "@stripe/stripe-js",
    ) as { loadStripe: jest.MockedFunction<typeof loadStripe> };
    const { DuffelPayments } = await import(
      "../../components/DuffelPayments/DuffelPayments"
    );
    const stories = await import("../../stories/DuffelPayments.stories");

    for (const story of [stories.Default, stories.WithCustomStyles]) {
      mockedLoadStripe.mockClear();
      const args = story.args as React.ComponentProps<typeof DuffelPayments>;

      render(<DuffelPayments {...args} />);

      expect(mockedLoadStripe).toHaveBeenCalledTimes(1);
      expect(mockedLoadStripe.mock.calls[0][0]).toMatch(PLACEHOLDER);

      const { client_secret: clientSecret } = JSON.parse(
        atob(args.paymentIntentClientToken),
      );
      expect(clientSecret).toMatch(PLACEHOLDER);
    }
  });
});
