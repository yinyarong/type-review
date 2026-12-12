# Speak each letter as its key is pressed

- [x] Install dependencies, record the test baseline
- [x] `src/io/letter-speech.ts` + tests
- [x] `src/ui/hooks/use-letter-speech.ts` + tests
- [x] Wire into `App.tsx`; switch in Settings → sound
- [x] Typecheck, lint, tests, build, coverage thresholds
- [x] Try it in a real browser
- [ ] Listen to the pronunciation (needs a person)

## Review

- Letters are spoken with the browser's `speechSynthesis`; no audio assets.
- On Node 26 the suite needs `NODE_OPTIONS=--no-experimental-webstorage`;
  without it 8 unrelated tests fail. CI uses Node 22.

# Voice choice, and names for space and punctuation

- [x] Samantha by default; voice picker in Settings → sound, with a sample
- [x] Normal speaking rate (was 1.3×)
- [x] Space, digits and punctuation spoken by name
- [x] Typecheck, lint, tests, build, coverage, real browser
