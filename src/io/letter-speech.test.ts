// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createKeyEventBus, type KeyEventBus } from "./key-event-bus";
import {
  attachLetterSpeech,
  englishVoices,
  type LetterSpeechHandle,
  resolveVoice,
  spokenName,
} from "./letter-speech";

/** jsdom has no speech synthesis, so both halves of the API are stubbed. */
class FakeUtterance {
  lang = "";
  voice: SpeechSynthesisVoice | null = null;
  volume = 1;
  constructor(readonly text: string) {}
}

function makeFakeSynth() {
  const spoken: FakeUtterance[] = [];
  return {
    spoken,
    speaking: false,
    pending: false,
    speak: vi.fn((u: FakeUtterance) => {
      spoken.push(u);
    }),
    cancel: vi.fn(),
  };
}

function press(key: string, init: KeyboardEventInit = {}): void {
  window.dispatchEvent(new KeyboardEvent("keydown", { key, ...init }));
}

describe("attachLetterSpeech", () => {
  let synth: ReturnType<typeof makeFakeSynth>;
  let bus: KeyEventBus;
  let handle: LetterSpeechHandle | null = null;
  let enabled = true;
  let volume = 1;
  let voice: SpeechSynthesisVoice | undefined;

  beforeEach(() => {
    synth = makeFakeSynth();
    enabled = true;
    volume = 1;
    voice = undefined;
    vi.stubGlobal("speechSynthesis", synth);
    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    bus = createKeyEventBus();
    handle = attachLetterSpeech(bus, {
      isEnabled: () => enabled,
      volume: () => volume,
      voice: () => voice,
    });
  });

  afterEach(() => {
    handle?.detach();
    handle = null;
    bus.detach();
    vi.unstubAllGlobals();
  });

  it("sends the letter in lowercase, so no voice announces it as 'capital'", () => {
    press("b");
    press("B", { shiftKey: true });
    expect(synth.spoken.map((u) => u.text)).toEqual(["b", "b"]);
    expect(synth.spoken[0]?.lang).toBe("en-US");
  });

  it.each(["Backspace", "Enter", "Tab", "Shift", "é", "中"])("stays silent for key %j", (key) => {
    press(key);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("says space and punctuation by name", () => {
    press(" ");
    press(",");
    expect(synth.spoken.map((u) => u.text)).toEqual(["space", "comma"]);
  });

  it("uses the chosen voice and its language", () => {
    voice = { name: "Karen", lang: "en-AU", voiceURI: "karen" } as SpeechSynthesisVoice;
    press("a");
    expect(synth.spoken[0]?.voice).toBe(voice);
    expect(synth.spoken[0]?.lang).toBe("en-AU");
  });

  it("ignores a held key's autorepeat", () => {
    press("a", { repeat: true });
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it.each(["ctrlKey", "metaKey", "altKey"])("ignores %s shortcuts", (modifier) => {
    press("c", { [modifier]: true });
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("ignores IME composition", () => {
    press("a", { isComposing: true });
    press("a", { keyCode: 229 });
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("cuts off the previous letter so speech keeps up with typing", () => {
    press("a");
    expect(synth.cancel).not.toHaveBeenCalled();
    synth.speaking = true;
    press("b");
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    expect(synth.cancel.mock.invocationCallOrder[0]).toBeLessThan(
      synth.speak.mock.invocationCallOrder[1]!,
    );
  });

  it("reads the gate and the volume on every press", () => {
    enabled = false;
    press("a");
    expect(synth.speak).not.toHaveBeenCalled();
    enabled = true;
    volume = 0.4;
    press("a");
    expect(synth.spoken[0]?.volume).toBe(0.4);
  });

  it("does not speak at zero volume", () => {
    volume = 0;
    press("a");
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("detach stops listening and silences the current letter", () => {
    handle?.detach();
    expect(synth.cancel).toHaveBeenCalled();
    press("a");
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("does nothing in a browser without speech synthesis", () => {
    vi.stubGlobal("speechSynthesis", undefined);
    expect(() => press("a")).not.toThrow();
    expect(() => handle?.detach()).not.toThrow();
  });
});

describe("spokenName", () => {
  it("has a name for every printable ASCII character", () => {
    for (let code = 0x20; code <= 0x7e; code++) {
      const key = String.fromCharCode(code);
      expect(spokenName(key), JSON.stringify(key)).toMatch(/^[a-z0-9 ]+$/);
    }
  });
});

describe("voices", () => {
  const named = (name: string, lang = "en-US"): SpeechSynthesisVoice =>
    ({ name, lang, voiceURI: `uri:${name}` }) as SpeechSynthesisVoice;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("offers English voices only, without the novelty ones", () => {
    const all = [named("Samantha"), named("Bubbles"), named("Tingting", "zh-CN"), named("Karen")];
    vi.stubGlobal("speechSynthesis", { getVoices: () => all });
    expect(englishVoices().map((v) => v.name)).toEqual(["Samantha", "Karen"]);
  });

  it("prefers the saved voice, then Samantha, then the browser's choice", () => {
    const voices = [named("Karen"), named("Samantha")];
    expect(resolveVoice(voices, "uri:Karen")?.name).toBe("Karen");
    expect(resolveVoice(voices, null)?.name).toBe("Samantha");
    expect(resolveVoice(voices, "uri:uninstalled")?.name).toBe("Samantha");
    expect(resolveVoice([named("Karen")], null)).toBeUndefined();
  });
});
