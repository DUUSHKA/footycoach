import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/react";

// Screens resolve through several async hops (fake-indexeddb store open, reads,
// dynamic imports). Under a loaded parallel run the default 1 s findBy/waitFor
// budget occasionally ran out; 3 s removes those flakes without hiding real hangs.
configure({ asyncUtilTimeout: 3000 });

// jsdom has no canvas: a no-op 2D context and a PNG blob keep share-card pre-rendering quiet.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = (() =>
    new Proxy({}, { get: () => () => {}, set: () => true })) as unknown as HTMLCanvasElement["getContext"];
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
    cb(new Blob(["x"], { type: "image/png" }));
  };
}
