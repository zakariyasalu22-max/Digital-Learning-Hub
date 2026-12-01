import { api } from '../services/api';

let currentAudio: HTMLAudioElement | null = null;

export function stopAllAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function findMatchingDeviceVoice(langCode: string): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const base = langCode.toLowerCase().split('-')[0];
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith(base)) || null
  );
}

export async function playTextSpeech(params: {
  text: string;
  langCode: string;
  langName: string;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (msg: string) => void;
}): Promise<void> {
  const { text, langCode, langName, rate = 1, onStart, onEnd, onError } = params;
  stopAllAudio();

  // Try server-side cached Gemini TTS first for high clarity across all scripts
  try {
    const url = await api.fetchTtsAudioUrl(text, langName);
    const audio = new Audio(url);
    audio.playbackRate = rate;
    currentAudio = audio;
    audio.onplay = () => onStart?.();
    audio.onended = () => {
      URL.revokeObjectURL(url);
      if (currentAudio === audio) currentAudio = null;
      onEnd?.();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      if (currentAudio === audio) currentAudio = null;
      onError?.('Audio playback failed.');
    };
    await audio.play();
    return;
  } catch {
    // NEVER fall back to device SpeechSynthesis for Malayalam; many phones lack native Malayalam voices
    const isMalayalam = langCode.toLowerCase().startsWith('ml') || /malayalam|\bml\b/i.test(langName);
    if (isMalayalam) {
      onError?.('CLOUD_TTS_FAILED');
      return;
    }
    // Fall back to device SpeechSynthesis ONLY if a non-Malayalam matching language voice exists
    const voice = findMatchingDeviceVoice(langCode);
    if (!voice || !('speechSynthesis' in window)) {
      onError?.('NO_VOICE');
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.voice = voice;
    utter.lang = voice.lang;
    utter.rate = rate;
    utter.onstart = () => onStart?.();
    utter.onend = () => onEnd?.();
    utter.onerror = () => onError?.('NO_VOICE');
    window.speechSynthesis.speak(utter);
  }
}
