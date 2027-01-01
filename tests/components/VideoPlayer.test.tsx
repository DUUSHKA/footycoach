import fs from "node:fs";
import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { VideoPlayer, type VideoPlayerHandle } from "@/components/ui";

const markers = [
  { id: "a", timeSec: 2, label: "Contact", kind: "contact" as const },
  { id: "b", timeSec: 8, label: "Plant foot too far", kind: "fix" as const },
  { id: "c", timeSec: 30, label: "Past the end", kind: "fix" as const },
];

function getVideo(container: HTMLElement) {
  return container.querySelector("video") as HTMLVideoElement;
}

describe("VideoPlayer", () => {
  it("renders markers as buttons named by label, positioned by --pos", () => {
    render(<VideoPlayer src="/clip.mp4" markers={markers} durationSec={10} />);
    const contact = screen.getByRole("button", { name: "Contact" });
    expect(contact).toHaveStyle("--pos: 20%");
    expect(screen.getByRole("button", { name: "Plant foot too far" })).toHaveStyle("--pos: 80%");
  });

  it("groups the markers under a labelled track", () => {
    render(<VideoPlayer src="/clip.mp4" markers={markers} durationSec={10} />);
    const track = screen.getByRole("group", { name: "Timeline markers" });
    expect(track.querySelectorAll("button")).toHaveLength(2);
  });

  it("gives each marker a hit area of at least 44 px while the dot stays small", () => {
    const css = fs.readFileSync("components/ui/VideoPlayer.module.css", "utf8");
    const hit = /\.marker::before\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(hit).toMatch(/width:\s*var\(--space-6\)/);
    expect(hit).toMatch(/height:\s*var\(--space-6\)/);
    expect(hit).toMatch(/content:\s*""/);
    const dot = /\.marker\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(dot).toMatch(/width:\s*var\(--space-3\)/);
  });

  it("omits markers beyond the duration", () => {
    render(<VideoPlayer src="/clip.mp4" markers={markers} durationSec={10} />);
    expect(screen.queryByRole("button", { name: "Past the end" })).toBeNull();
  });

  it("seeks without playing when a marker is clicked", () => {
    const { container } = render(<VideoPlayer src="/clip.mp4" markers={markers} durationSec={10} />);
    const video = getVideo(container);
    const play = vi.fn();
    video.play = play;
    fireEvent.click(screen.getByRole("button", { name: "Plant foot too far" }));
    expect(video.currentTime).toBe(8);
    expect(play).not.toHaveBeenCalled();
  });

  it("exposes seekTo through the ref", () => {
    const ref = createRef<VideoPlayerHandle>();
    const { container } = render(<VideoPlayer ref={ref} src="/clip.mp4" markers={markers} durationSec={10} />);
    ref.current!.seekTo(3);
    expect(getVideo(container).currentTime).toBe(3);
  });

  it("waits for loadedmetadata when no durationSec is given", () => {
    const { container } = render(<VideoPlayer src="/clip.mp4" markers={markers} />);
    expect(screen.queryByRole("button", { name: "Contact" })).toBeNull();
    const video = getVideo(container);
    Object.defineProperty(video, "duration", { value: 10, configurable: true });
    fireEvent.loadedMetadata(video);
    expect(screen.getByRole("button", { name: "Contact" })).toHaveStyle("--pos: 20%");
    expect(screen.queryByRole("button", { name: "Past the end" })).toBeNull();
  });

  it("reports the metadata duration through onDuration", () => {
    const onDuration = vi.fn();
    const { container } = render(<VideoPlayer src="/clip.mp4" markers={markers} onDuration={onDuration} />);
    const video = getVideo(container);
    Object.defineProperty(video, "duration", { value: 9, configurable: true });
    fireEvent.loadedMetadata(video);
    expect(onDuration).toHaveBeenCalledWith(9);
  });
});

it("leaves out the timeline when there is nothing to mark", () => {
  render(<VideoPlayer src="a.mp4" markers={[]} durationSec={5} />);
  expect(screen.queryByRole("group", { name: "Timeline markers" })).not.toBeInTheDocument();
});
