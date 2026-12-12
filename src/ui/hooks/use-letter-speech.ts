import type { Accessor } from "solid-js";
import { createMemo, createSignal, onCleanup } from "solid-js";
import type { KeyEventBus } from "../../io";
import { attachLetterSpeech, englishVoices, onVoicesChanged, resolveVoice, speak } from "../../io";
import { readBooleanPref, writeBooleanPref } from "./persisted-boolean";

const ENABLED_STORAGE_KEY = "type-review:letter-speech";
const VOICE_STORAGE_KEY = "type-review:letter-speech-voice";

/** Spoken when a voice is picked: the kind of thing it will be saying. */
const VOICE_SAMPLE = "a, b, c, space, comma";

function readStoredVoice(): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem(VOICE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredVoice(uri: string): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(VOICE_STORAGE_KEY, uri);
  } catch {
    // Best-effort.
  }
}

export interface LetterSpeechControl {
  enabled: Accessor<boolean>;
  setEnabled: (next: boolean) => void;
  /** English voices to choose from. Empty until the browser has loaded them. */
  voices: Accessor<SpeechSynthesisVoice[]>;
  /** The voice in use; `undefined` means the browser's own English voice. */
  voice: Accessor<SpeechSynthesisVoice | undefined>;
  /** Saves the choice and speaks a short sample in it. */
  setVoice: (voiceURI: string) => void;
}

export interface CreateLetterSpeechOptions {
  /** True while keystrokes count as practice typing. */
  isTyping: () => boolean;
  /** Shared with the key sounds, so one slider controls both. */
  volume: Accessor<number>;
}

/**
 * Persisted "say each key" preferences (on/off, default on, and the voice),
 * wired to `attachLetterSpeech`. Independent of the sound pack: keys are
 * still spoken when the pack is "off".
 */
export function createLetterSpeech(
  bus: KeyEventBus,
  options: CreateLetterSpeechOptions,
): LetterSpeechControl {
  const [enabled, setEnabledSignal] = createSignal(readBooleanPref(ENABLED_STORAGE_KEY, true));
  const [voices, setVoices] = createSignal(englishVoices());
  const [savedVoice, setSavedVoice] = createSignal(readStoredVoice());
  const voice = createMemo(() => resolveVoice(voices(), savedVoice()));

  onCleanup(onVoicesChanged(() => setVoices(englishVoices())));

  const speech = attachLetterSpeech(bus, {
    isEnabled: () => enabled() && options.isTyping(),
    volume: options.volume,
    voice,
  });
  onCleanup(() => speech.detach());

  return {
    enabled,
    setEnabled: (next) => {
      setEnabledSignal(next);
      writeBooleanPref(ENABLED_STORAGE_KEY, next);
    },
    voices,
    voice,
    setVoice: (uri) => {
      setSavedVoice(uri);
      writeStoredVoice(uri);
      speak(VOICE_SAMPLE, voice(), options.volume());
    },
  };
}
