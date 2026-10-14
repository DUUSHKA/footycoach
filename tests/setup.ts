import "@testing-library/jest-dom/vitest";

// jsdom has no canvas: a no-op 2D context and a PNG blob keep share-card pre-rendering quiet.
if (typeof HTMLCanvasElement !== "undefined") {
  HTMLCanvasElement.prototype.getContext = (() =>
    new Proxy({}, { get: () => () => {}, set: () => true })) as unknown as HTMLCanvasElement["getContext"];
  HTMLCanvasElement.prototype.toBlob = function (cb: BlobCallback) {
    cb(new Blob(["x"], { type: "image/png" }));
  };
}
