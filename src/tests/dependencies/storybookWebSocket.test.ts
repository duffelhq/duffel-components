/**
 * @jest-environment node
 */
import { createRequire } from "module";
import path from "path";

// Resolve `ws` the same way `storybook dev` does: through `storybook` and
// `@storybook/core`, whose dev server accepts WebSocket upgrades.
const requireFromRoot = createRequire(
  path.join(__dirname, "..", "..", "..", "package.json"),
);
const requireFromStorybook = createRequire(
  requireFromRoot.resolve("storybook/package.json"),
);
const requireFromStorybookCore = createRequire(
  requireFromStorybook.resolve("@storybook/core/package.json"),
);
const { Receiver } = requireFromStorybookCore("ws");

const maskedNonFinalTextFrame = (payload: Buffer) => {
  const maskKey = Buffer.from([0x11, 0x22, 0x33, 0x44]);
  const header = Buffer.from([0x01, 0x80 | payload.length]);
  const masked = Buffer.from(payload.map((byte, i) => byte ^ maskKey[i % 4]));
  return Buffer.concat([header, maskKey, masked]);
};

describe("ws used by the Storybook dev server", () => {
  it("does not retain a chunk's whole backing buffer for a small non-final fragment", () => {
    const receiver = new Receiver({ isServer: true });
    receiver.on("error", () => {});

    const frame = maskedNonFinalTextFrame(Buffer.from("a"));
    const socketChunk = Buffer.alloc(64 * 1024);
    frame.copy(socketChunk);

    receiver.write(socketChunk.subarray(0, frame.length));

    const fragments: Buffer[] = receiver._fragments;
    expect(fragments).toHaveLength(1);
    expect(fragments[0].toString()).toBe("a");
    expect(fragments[0].buffer.byteLength).toBe(1);
  });
});
