"use client";

import {
  createContext,
  useContext,
  ReactNode,
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";

const AccessibilityContext = createContext<any>(null);

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  return context || {};
}

export interface VoiceOutputOptions {
  voice?: SpeechSynthesisVoice | null;
  voiceName?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  lang?: string;
  quality?: "low" | "medium" | "high";
}

export interface VoiceOutputState {
  supported: boolean;
  speaking: boolean;
  paused: boolean;
  voices: SpeechSynthesisVoice[];
  selectedVoice: SpeechSynthesisVoice | null;
  rate: number;
  pitch: number;
  volume: number;
  quality: "low" | "medium" | "high";
}

const QUALITY_PRESETS: Record<
  "low" | "medium" | "high",
  { rate: number; pitch: number; volume: number }
> = {
  low: { rate: 0.9, pitch: 0.9, volume: 0.8 },
  medium: { rate: 1, pitch: 1, volume: 1 },
  high: { rate: 1.1, pitch: 1.1, volume: 1 },
};

function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.speechSynthesis !== "undefined" &&
    typeof window.SpeechSynthesisUtterance !== "undefined"
  );
}

export function getAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSupported()) {
    return [];
  }
  try {
    return window.speechSynthesis.getVoices() || [];
  } catch {
    return [];
  }
}

export function findVoice(
  voices: SpeechSynthesisVoice[],
  options: { voiceName?: string; lang?: string } = {}
): SpeechSynthesisVoice | null {
  if (!voices || voices.length === 0) {
    return null;
  }
  if (options.voiceName) {
    const byName = voices.find((v) => v.name === options.voiceName);
    if (byName) return byName;
  }
  if (options.lang) {
    const byLang = voices.find((v) =>
      v.lang.toLowerCase().startsWith(options.lang!.toLowerCase())
    );
    if (byLang) return byLang;
  }
  return voices[0] || null;
}

export function speakText(
  text: string,
  options: VoiceOutputOptions = {}
): SpeechSynthesisUtterance | null {
  if (!isSpeechSupported()) {
    return null;
  }
  if (!text || typeof text !== "string") {
    return null;
  }

  const synth = window.speechSynthesis;
  try {
    synth.cancel();
  } catch {
    // ignore
  }

  const utterance = new window.SpeechSynthesisUtterance(text);

  const quality = options.quality || "medium";
  const preset = QUALITY_PRESETS[quality] || QUALITY_PRESETS.medium;

  utterance.rate = clamp(options.rate ?? preset.rate, 0.1, 10);
  utterance.pitch = clamp(options.pitch ?? preset.pitch, 0, 2);
  utterance.volume = clamp(options.volume ?? preset.volume, 0, 1);

  if (options.lang) {
    utterance.lang = options.lang;
  }

  let voice = options.voice || null;
  if (!voice) {
    const voices = getAvailableVoices();
    voice = findVoice(voices, {
      voiceName: options.voiceName,
      lang: options.lang,
    });
  }
  if (voice) {
    utterance.voice = voice;
    if (!options.lang && voice.lang) {
      utterance.lang = voice.lang;
    }
  }

  try {
    synth.speak(utterance);
  } catch {
    return null;
  }

  return utterance;
}

function clamp(value: number, min: number, max: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

export function useVoiceOutput(initialOptions: VoiceOutputOptions = {}) {
  const supported = isSpeechSupported();

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getAvailableVoices()
  );
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [quality, setQuality] = useState<"low" | "medium" | "high">(
    initialOptions.quality || "medium"
  );
  const [rate, setRateState] = useState<number>(
    initialOptions.rate ?? QUALITY_PRESETS[quality].rate
  );
  const [pitch, setPitchState] = useState<number>(
    initialOptions.pitch ?? QUALITY_PRESETS[quality].pitch
  );
  const [volume, setVolumeState] = useState<number>(
    initialOptions.volume ?? QUALITY_PRESETS[quality].volume
  );
  const [selectedVoice, setSelectedVoice] =
    useState<SpeechSynthesisVoice | null>(null);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!supported) return;

    const synth = window.speechSynthesis;

    const updateVoices = () => {
      const available = getAvailableVoices();
      setVoices(available);
      setSelectedVoice((current) => {
        if (current) {
          const stillThere = available.find((v) => v.name === current.name);
          if (stillThere) return stillThere;
        }
        return findVoice(available, {
          voiceName: initialOptions.voiceName,
          lang: initialOptions.lang,
        });
      });
    };

    updateVoices();

    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", updateVoices);
    } else {
      synth.onvoiceschanged = updateVoices;
    }

    return () => {
      if (typeof synth.removeEventListener === "function") {
        synth.removeEventListener("voiceschanged", updateVoices);
      } else if (synth.onvoiceschanged === updateVoices) {
        synth.onvoiceschanged = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supported]);

  const speak = useCallback(
    (text: string, overrides: VoiceOutputOptions = {}) => {
      if (!supported) return null;

      const utterance = speakText(text, {
        voice: overrides.voice ?? selectedVoice,
        voiceName: overrides.voiceName ?? initialOptions.voiceName,
        rate: overrides.rate ?? rate,
        pitch: overrides.pitch ?? pitch,
        volume: overrides.volume ?? volume,
        lang: overrides.lang ?? initialOptions.lang,
        quality: overrides.quality ?? quality,
      });

      if (!utterance) return null;

      utteranceRef.current = utterance;
      setSpeaking(true);
      setPaused(false);

      utterance.onend = () => {
        setSpeaking(false);
        setPaused(false);
        utteranceRef.current = null;
      };
      utterance.onerror = () => {
        setSpeaking(false);
        setPaused(false);
        utteranceRef.current = null;
      };

      return utterance;
    },
    [
      supported,
      selectedVoice,
      initialOptions.voiceName,
      initialOptions.lang,
      rate,
      pitch,
      volume,
      quality,
    ]
  );

  const stop = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    setSpeaking(false);
    setPaused(false);
    utteranceRef.current = null;
  }, [supported]);

  const pause = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.pause();
      setPaused(true);
    } catch {
      // ignore
    }
  }, [supported]);

  const resume = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.resume();
      setPaused(false);
    } catch {
      // ignore
    }
  }, [supported]);

  const setRate = useCallback((value: number) => {
    setRateState(clamp(value, 0.1, 10));
  }, []);

  const setPitch = useCallback((value: number) => {
    setPitchState(clamp(value, 0, 2));
  }, []);

  const setVolume = useCallback((value: number) => {
    setVolumeState(clamp(value, 0, 1));
  }, []);

  const setQualityLevel = useCallback((value: "low" | "medium" | "high") => {
    setQuality(value);
    const preset = QUALITY_PRESETS[value] || QUALITY_PRESETS.medium;
    setRateState(preset.rate);
    setPitchState(preset.pitch);
    setVolumeState(preset.volume);
  }, []);

  const selectVoice = useCallback(
    (voiceOrName: SpeechSynthesisVoice | string | null) => {
      if (!voiceOrName) {
        setSelectedVoice(null);
        return;
      }
      if (typeof voiceOrName === "string") {
        const found = voices.find((v) => v.name === voiceOrName);
        setSelectedVoice(found || null);
      } else {
        setSelectedVoice(voiceOrName);
      }
    },
    [voices]
  );

  const state: VoiceOutputState = useMemo(
    () => ({
      supported,
      speaking,
      paused,
      voices,
      selectedVoice,
      rate,
      pitch,
      volume,
      quality,
    }),
    [
      supported,
      speaking,
      paused,
      voices,
      selectedVoice,
      rate,
      pitch,
      volume,
      quality,
    ]
  );

  return {
    ...state,
    speak,
    stop,
    pause,
    resume,
    setRate,
    setPitch,
    setVolume,
    setQuality: setQualityLevel,
    selectVoice,
    getAvailableVoices,
  };
}

export default useVoiceOutput;