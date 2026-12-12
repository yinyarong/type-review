// @vitest-environment jsdom
import { createRoot } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createKeyEventBus, type KeyEventBus } from "../../io";
import { createLetterSpeech, type LetterSpeechControl } from "./use-letter-speech";

const KEY = "type-review:letter-speech";

describe("createLetterSpeech", () => {
  let data: Map<string, string>;
  let bus: KeyEventBus;
  let typing = true;
  let installed: SpeechSynthesisVoice[] = [];
  let voicesChanged: () => void = () => {};
  const synth = {
    speaking: false,
    pending: false,
    speak: vi.fn(),
    cancel: vi.fn(),
    getVoices: () => installed,
    addEventListener: (_type: string, listener: () => void) => {
      voicesChanged = listener;
    },
    removeEventListener: vi.fn(),
  };
  let dispose: () => void = () => {};

  beforeEach(() => {
    data = new Map();
    typing = true;
    installed = [];
    synth.speak.mockClear();
    synth.cancel.mockClear();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => data.set(k, v),
    });
    vi.stubGlobal("speechSynthesis", synth);
    vi.stubGlobal("SpeechSynthesisUtterance", class {});
    bus = createKeyEventBus();
  });
  afterEach(() => {
    dispose();
    bus.detach();
    vi.unstubAllGlobals();
  });

  function create(): LetterSpeechControl {
    return createRoot((d) => {
      dispose = d;
      return createLetterSpeech(bus, { isTyping: () => typing, volume: () => 1 });
    });
  }
  const press = (): void => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
  };

  it("defaults to on, and honours a stored 'off'", () => {
    expect(create().enabled()).toBe(true);
    dispose();
    data.set(KEY, "0");
    expect(create().enabled()).toBe(false);
  });

  it("setEnabled persists and takes effect on the next key", () => {
    const speech = create();
    speech.setEnabled(false);
    expect(data.get(KEY)).toBe("0");
    press();
    expect(synth.speak).not.toHaveBeenCalled();
    speech.setEnabled(true);
    expect(data.get(KEY)).toBe("1");
    press();
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });

  it("stays silent when the key is not practice typing", () => {
    create();
    typing = false;
    press();
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("picks up Samantha once voices load, and remembers another choice", () => {
    const speech = create();
    expect(speech.voice()).toBeUndefined();
    installed = [
      { name: "Karen", lang: "en-AU", voiceURI: "karen" },
      { name: "Samantha", lang: "en-US", voiceURI: "sam" },
    ] as SpeechSynthesisVoice[];
    voicesChanged();
    expect(speech.voice()?.name).toBe("Samantha");

    speech.setVoice("karen");
    expect(speech.voice()?.name).toBe("Karen");
    // Picking a voice plays a sample in it.
    expect(synth.speak.mock.calls[0]?.[0]).toMatchObject({ voice: { name: "Karen" } });
    dispose();
    expect(create().voice()?.name).toBe("Karen");
  });

  it("stops listening when its owner is disposed", () => {
    create();
    dispose();
    press();
    expect(synth.speak).not.toHaveBeenCalled();
  });
});
