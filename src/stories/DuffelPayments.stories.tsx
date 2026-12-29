import type { Meta, StoryObj } from "@storybook/react";
import {
  DuffelPayments,
  DuffelPaymentsProps,
} from "../components/DuffelPayments/DuffelPayments";

export default {
  title: "DuffelPayments",
  component: DuffelPayments,
} as Meta;

type DuffelPaymentsStory = StoryObj<typeof DuffelPayments>;

// Never commit a real token here. To try a real payment locally, create a
// test-mode payment intent and run Storybook with
// STORYBOOK_DUFFEL_PAYMENT_INTENT_CLIENT_TOKEN set to its client token.
const PLACEHOLDER_PAYMENT_INTENT_CLIENT_TOKEN = btoa(
  JSON.stringify({
    client_secret: "pi_placeholder_secret_placeholder",
    publishable_key: "pk_test_placeholder",
  }),
);

const defaultProps: DuffelPaymentsProps = {
  paymentIntentClientToken:
    process.env.STORYBOOK_DUFFEL_PAYMENT_INTENT_CLIENT_TOKEN ||
    PLACEHOLDER_PAYMENT_INTENT_CLIENT_TOKEN,
  onSuccessfulPayment: () => {}, // eslint-disable-line @typescript-eslint/no-empty-function
  onFailedPayment: () => {}, // eslint-disable-line @typescript-eslint/no-empty-function
};

export const Default: DuffelPaymentsStory = {
  args: defaultProps,
};

export const WithCustomStyles: DuffelPaymentsStory = {
  args: {
    ...defaultProps,
    styles: {
      accentColor: "29, 78, 216",
      fontFamily: "monospace",
      buttonCornerRadius: "15px",
    },
  },
};
