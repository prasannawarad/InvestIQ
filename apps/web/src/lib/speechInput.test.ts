import { describe, expect, it, vi } from "vitest";
import {
  findRecognition, joinTranscript, speechErrorMessage, startSpeech, type BrowserRecognition, type RecognitionConstructor,
} from "./speechInput";

let last: BrowserRecognition;
class FakeRecognition implements BrowserRecognition {
  lang = "";
  interimResults = false;
  continuous = true;
  onresult: BrowserRecognition["onresult"] = null;
  onerror: BrowserRecognition["onerror"] = null;
  onend: BrowserRecognition["onend"] = null;
  start = vi.fn();
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn(() => this.onend?.());
  constructor() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    last = this;
  }
}

const handlers = () => ({ onText: vi.fn(), onError: vi.fn(), onEnd: vi.fn() });
const heard = (...parts: string[]) => ({
  results: parts.map((transcript) => Object.assign([{ transcript }], { isFinal: true })),
});

describe("startSpeech", () => {
  it("passes on the words heard so far and ends once", () => {
    const h = handlers();
    const session = startSpeech(FakeRecognition, h);
    last.onresult?.(heard("am I", " at risk"));
    expect(h.onText).toHaveBeenLastCalledWith("am I at risk");
    session.stop();
    last.onend?.();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it("explains a blocked microphone and stays quiet about its own abort", () => {
    const h = handlers();
    startSpeech(FakeRecognition, h);
    last.onerror?.({ error: "not-allowed" });
    last.onerror?.({ error: "aborted" });
    expect(h.onError).toHaveBeenCalledTimes(1);
    expect(h.onError.mock.calls[0][0]).toMatch(/microphone is blocked/);
  });

  it("ignores late words after a cancel, so a sent question does not come back", () => {
    const h = handlers();
    startSpeech(FakeRecognition, h).cancel();
    last.onresult?.(heard("late"));
    expect(h.onText).not.toHaveBeenCalled();
    expect(h.onEnd).toHaveBeenCalledTimes(1);
  });

  it("reports a recogniser that will not start", () => {
    const h = handlers();
    class Broken extends FakeRecognition {
      start = vi.fn(() => {
        throw new Error("InvalidStateError");
      });
    }
    startSpeech(Broken as unknown as RecognitionConstructor, h);
    expect(h.onError).toHaveBeenCalledOnce();
    expect(h.onEnd).toHaveBeenCalledOnce();
  });
});

describe("speech helpers", () => {
  it("finds the prefixed API, or nothing", () => {
    expect(findRecognition()).toBeNull();
    vi.stubGlobal("window", { webkitSpeechRecognition: FakeRecognition });
    expect(findRecognition()).toBe(FakeRecognition);
    vi.stubGlobal("window", {});
    expect(findRecognition()).toBeNull();
    vi.unstubAllGlobals();
  });

  it("joins typed and spoken text, and always has a message", () => {
    expect(joinTranscript("Tell me ", " about beta")).toBe("Tell me about beta");
    expect(joinTranscript("", "hello")).toBe("hello");
    expect(speechErrorMessage("something-new")).toBeTruthy();
  });
});
