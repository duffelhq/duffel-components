import { fireEvent, render } from "@testing-library/react";
import { DuffelCardForm } from "../../components/DuffelCardForm/DuffelCardForm";

const formProps = {
  clientKey: `header.${btoa('{"token":"test-token"}')}.signature`,
  intent: "to-create-card-for-temporary-use",
} as const;

function dispatchHeightMessage(
  origin: string,
  source: MessageEventSource | null,
) {
  fireEvent(
    window,
    new MessageEvent("message", {
      origin,
      source,
      data: { type: "content-height-ready", height: 120 },
    }),
  );
}

describe("DuffelCardForm", () => {
  test("only updates the iframe that sent the message", () => {
    const { container } = render(
      <>
        <DuffelCardForm {...formProps} />
        <DuffelCardForm {...formProps} />
      </>,
    );
    const [first, second] = Array.from(container.querySelectorAll("iframe"));

    dispatchHeightMessage(new URL(first.src).origin, first.contentWindow);

    expect(first.style.height).toBe("120px");
    expect(first.style.visibility).toBe("visible");
    expect(second.style.visibility).toBe("hidden");
  });

  test("requires an exact origin match, including the port", () => {
    const { getByTitle } = render(
      <DuffelCardForm {...formProps} tokenProxyEnvironment="development" />,
    );
    const iframe = getByTitle("Card Payment Form") as HTMLIFrameElement;
    const differentOrigin = new URL(iframe.src);
    differentOrigin.port = "";

    dispatchHeightMessage(differentOrigin.origin, iframe.contentWindow);

    expect(iframe.style.visibility).toBe("hidden");
  });
});
