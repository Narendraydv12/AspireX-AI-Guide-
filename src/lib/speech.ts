// Thin wrappers around the browser Web Speech APIs. Progressive enhancements:
// text-to-speech (SpeechSynthesis) is broadly supported; speech-to-text
// (SpeechRecognition) is Chrome/Edge-only, so callers gate the mic UI on
// `speechInputSupported`.

let cachedVoice: SpeechSynthesisVoice | null = null;

// Score voices so we prefer natural-sounding ones over the robotic default.
// Chrome exposes "Google US English"; macOS/Edge expose neural/premium voices.
function pickBestVoice(): SpeechSynthesisVoice | null {
  const synth = window.speechSynthesis;
  if (!synth) return null;
  const voices = synth.getVoices();
  if (!voices.length) return null;

  const english = voices.filter((v) => /^en[-_]?/i.test(v.lang));
  const pool = english.length ? english : voices;

  const score = (v: SpeechSynthesisVoice): number => {
    const n = v.name.toLowerCase();
    let s = 0;
    if (n.includes('google')) s += 6;
    if (n.includes('natural') || n.includes('neural') || n.includes('premium') || n.includes('enhanced')) s += 6;
    if (/(samantha|ava|allison|serena|zoe|jenny|aria|sonia|libby|emma)/.test(n)) s += 3;
    if (v.lang.toLowerCase() === 'en-us') s += 2;
    if (v.localService === false) s += 1; // network voices tend to sound better
    if (v.default) s += 1;
    // De-prioritise obviously robotic legacy voices.
    if (/(albert|zarvox|trinoids|bad news|bubbles|cellos|fred|junior|ralph|whisper)/.test(n)) s -= 8;
    return s;
  };

  return [...pool].sort((a, b) => score(b) - score(a))[0] ?? null;
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  const refresh = () => { cachedVoice = pickBestVoice(); };
  refresh();
  // Voices load asynchronously in most browsers.
  window.speechSynthesis.onvoiceschanged = refresh;
}

export function speak(text: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth || !text) return;
    synth.cancel(); // never queue — replace whatever was speaking
    const utter = new SpeechSynthesisUtterance(text);
    const voice = cachedVoice ?? pickBestVoice();
    if (voice) {
      cachedVoice = voice;
      utter.voice = voice;
      utter.lang = voice.lang;
    }
    utter.rate = 0.98; // a touch slower reads more naturally
    utter.pitch = 1.0;
    synth.speak(utter);
  } catch {
    /* speech synthesis unavailable — no-op */
  }
}

export function stopSpeaking() {
  try {
    window.speechSynthesis?.cancel();
  } catch {
    /* no-op */
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getRecognitionCtor(): any | null {
  if (typeof window === 'undefined') return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export const speechInputSupported = !!getRecognitionCtor();
