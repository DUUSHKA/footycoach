import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FileButton } from "@/components/ui";

it("labels the file input with its text and passes on the chosen file", () => {
  const onFile = vi.fn();
  render(
    <FileButton accept="video/*" capture="environment" onFile={onFile}>
      Film a clip
    </FileButton>,
  );
  const input = screen.getByLabelText("Film a clip");
  expect(input).toHaveAttribute("accept", "video/*");
  expect(input).toHaveAttribute("capture", "environment");
  const file = new File(["x"], "a.mp4", { type: "video/mp4" });
  fireEvent.change(input, { target: { files: [file] } });
  expect(onFile).toHaveBeenCalledWith(file);
});

it("accepts the same file twice in a row", () => {
  render(<FileButton accept=".json" onFile={() => undefined}>Import</FileButton>);
  const input = screen.getByLabelText<HTMLInputElement>("Import");
  const cleared = vi.spyOn(input, "value", "set");
  fireEvent.change(input, { target: { files: [new File(["x"], "a.json")] } });
  expect(cleared).toHaveBeenLastCalledWith("");
});

it("can be disabled", () => {
  render(<FileButton accept="video/*" disabled onFile={() => undefined}>Film</FileButton>);
  expect(screen.getByLabelText("Film")).toBeDisabled();
});
