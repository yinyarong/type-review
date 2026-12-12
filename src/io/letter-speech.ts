import type { KeyEventBus } from "./key-event-bus";

/** What to say for keys whose own character is not a speakable name. */
const KEY_NAMES: Readonly<Record<string, string>> = {
  " ": "space",
  ",": "comma",
  ".": "period",
  ";": "semicolon",
  ":": "colon",
  "'": "apostrophe",
  '"': "quote",
  "?": "question mark",
  "!": "exclamation mark",
  "-": "dash",
  _: "underscore",
  "/": "slash",
  "\\": "backslash",
  "|": "pipe",
  "(": "left parenthesis",
  ")": "right parenthesis",
  "[": "left bracket",
  "]": "right bracket",
  "{": "left brace",
  "}": "right brace",
  "<": "less than",
  ">": "greater than",
  "=": "equals",
  "+": "plus",
  "*": "asterisk",
  "&": "ampersand",
  "%": "percent",
  $: "dollar",
  "#": "hash",
  "@": "at",
  "^": "caret",
  "~": "tilde",
  "`": "backtick",
};

/** macOS novelty voices: sound effects and songs, no use for hearing a letter. */
const NOVELTY_VOICES: ReadonlySet<string> = new Set([
  "Albert",
  "Bad News",
  "Bahh",
  "Bells",
  "Boing",
  "Bubbles",
  "Cellos",
  "Good News",
  "Jester",
  "Organ",
  "Superstar",
  "Trinoids",
  "Whisper",
  "Wobble",
  "Zarvox",
]);

const DEFAULT_VOICE_NAME = "Samantha";

/**
 * The words to speak for a `KeyboardEvent.key`, or `null` for keys that stay
 * silent (Backspace, Enter, Shift, anything outside ASCII).
 */
export function spokenName(key: string): string | null {
  // Lowercase: macOS voices read a lone uppercase letter as "capital A".
  if (/^[a-z0-9]$/i.test(key)) return key.toLowerCase();
  return KEY_NAMES[key] ?? null;
}

/** Installed English voices, without the novelty ones. Empty until they load. */
export function englishVoices(): SpeechSynthesisVoice[] {
  const voices = globalThis.speechSynthesis?.getVoices() ?? [];
  return voices.filter((v) => /^en\b/i.test(v.lang) && !NOVELTY_VOICES.has(v.name));
}

/**
 * The voice to speak with: the saved choice if still installed, then
 * Samantha, then whatever the browser picks for English (`undefined`).
 */
export function resolveVoice(
  voices: readonly SpeechSynthesisVoice[],
  savedUri: string | null,
): SpeechSynthesisVoice | undefined {
  return (
    voices.find((v) => v.voiceURI === savedUri) ?? voices.find((v) => v.name === DEFAULT_VOICE_NAME)
  );
}

/** Browsers load voices asynchronously; fires when the list changes. */
export function onVoicesChanged(listener: () => void): () => void {
  const synth = globalThis.speechSynthesis;
  // Older Safari has speech synthesis without the EventTarget methods.
  synth?.addEventListener?.("voiceschanged", listener);
  return () => synth?.removeEventListener?.("voiceschanged", listener);
}

/**
 * Speaks `text` now, replacing anything still being spoken. Queueing instead
 * would leave the voice falling further behind the faster the user types.
 * Silent at zero volume and in browsers without speech synthesis.
 */
export function speak(text: string, voice: SpeechSynthesisVoice | undefined, volume: number): void {
  const synth = globalThis.speechSynthesis;
  if (volume <= 0 || !synth) return;
  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? "en-US";
  utterance.volume = volume;
  if (synth.speaking || synth.pending) synth.cancel();
  synth.speak(utterance);
}

export interface LetterSpeechOptions {
  /** Read on every keystroke; `false` keeps the key silent. */
  isEnabled: () => boolean;
  /** Volume 0..1, read on every keystroke. */
  volume: () => number;
  /** Read on every keystroke; `undefined` uses the browser's English voice. */
  voice: () => SpeechSynthesisVoice | undefined;
}

export interface LetterSpeechHandle {
  /** Unsubscribe from the bus and silence any key still being spoken. */
  detach(): void;
}

/**
 * Speaks the English name of each character key as it is pressed, using the
 * browser's own speech synthesis — no audio assets. It says the key that was
 * pressed, not the one the passage expected.
 *
 * The filters match `attachInputHandler`: shortcuts, IME composition and
 * autorepeat are not typing.
 */
export function attachLetterSpeech(
  bus: KeyEventBus,
  options: LetterSpeechOptions,
): LetterSpeechHandle {
  const unsubscribe = bus.onKeyDown((event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.isComposing || event.keyCode === 229) return;
    const name = spokenName(event.key);
    if (name === null || !options.isEnabled()) return;
    speak(name, options.voice(), options.volume());
  });

  return {
    detach: () => {
      unsubscribe();
      globalThis.speechSynthesis?.cancel();
    },
  };
}
