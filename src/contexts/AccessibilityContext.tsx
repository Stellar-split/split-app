"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type FontScale = 100 | 115 | 130;
export type Contrast = "normal" | "high";

export interface AccessibilitySettings {
  fontScale: FontScale;
  reducedMotion: boolean;
  highContrast: Contrast;
  voiceOutputEnabled: boolean;
  selectedVoice: string | null;
  speechRate: number;
  speechPitch: number;
  speechVolume: number;
}

interface AccessibilityContextValue extends AccessibilitySettings {
  setFontScale: (scale: FontScale) => void;
  setReducedMotion: (enabled: boolean) => void;
  setHighContrast: (contrast: Contrast) => void;
  setVoiceOutputEnabled: (enabled: boolean) => void;
  setVoice: (voice: string | null) => void;
  setSpeechRate: (rate: number) => void;
  setSpeechPitch: (pitch: number) => void;
  setSpeechVolume: (volume: number) => void;
}

const AccessibilityContext = createContext<AccessibilityContextValue | undefined>(undefined);

const STORAGE_KEY = "accessibility-settings";

const DEFAULT_SETTINGS: AccessibilitySettings = {
  fontScale: 100,
  reducedMotion: false,
  highContrast: "normal",
  voiceOutputEnabled: false,
  selectedVoice: null,
  speechRate: 1,
  speechPitch: 1,
  speechVolume: 1,
};

const FONT_SCALES: FontScale[] = [100, 115, 130];
const MIN_SPEECH_RATE = 0.5;
const MAX_SPEECH_RATE = 2;
const MIN_SPEECH_PITCH = 0;
const MAX_SPEECH_PITCH = 2;
const MIN_SPEECH_VOLUME = 0;
const MAX_SPEECH_VOLUME = 1;

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function normalizeSettings(settings: Partial<AccessibilitySettings> | null): AccessibilitySettings {
  return {
    fontScale: FONT_SCALES.includes(settings?.fontScale as FontScale)
      ? (settings?.fontScale as FontScale)
      : DEFAULT_SETTINGS.fontScale,
    reducedMotion:
      typeof settings?.reducedMotion === "boolean"
        ? settings.reducedMotion
        : DEFAULT_SETTINGS.reducedMotion,
    highContrast:
      settings?.highContrast === "high" || settings?.highContrast === "normal"
        ? settings.highContrast
        : DEFAULT_SETTINGS.highContrast,
    voiceOutputEnabled:
      typeof settings?.voiceOutputEnabled === "boolean"
        ? settings.voiceOutputEnabled
        : DEFAULT_SETTINGS.voiceOutputEnabled,
    selectedVoice:
      typeof settings?.selectedVoice === "string" && settings.selectedVoice.length > 0
        ? settings.selectedVoice
        : DEFAULT_SETTINGS.selectedVoice,
    speechRate: clampNumber(
      settings?.speechRate,
      MIN_SPEECH_RATE,
      MAX_SPEECH_RATE,
      DEFAULT_SETTINGS.speechRate
    ),
    speechPitch: clampNumber(
      settings?.speechPitch,
      MIN_SPEECH_PITCH,
      MAX_SPEECH_PITCH,
      DEFAULT_SETTINGS.speechPitch
    ),
    speechVolume: clampNumber(
      settings?.speechVolume,
      MIN_SPEECH_VOLUME,
      MAX_SPEECH_VOLUME,
      DEFAULT_SETTINGS.speechVolume
    ),
  };
}

export function getStoredAccessibilitySettings(): AccessibilitySettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return normalizeSettings(JSON.parse(stored));
  } catch {}
  return DEFAULT_SETTINGS;
}

function saveSettings(settings: AccessibilitySettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
}

export function applyAccessibilitySettings(settings: AccessibilitySettings): void {
  const root = document.documentElement;

  root.style.setProperty("--font-scale", `${settings.fontScale / 100}`);

  if (settings.reducedMotion) {
    root.setAttribute("data-reduced-motion", "true");
  } else {
    root.removeAttribute("data-reduced-motion");
  }

  root.setAttribute("data-contrast", settings.highContrast);
}

export function AccessibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialSettings = getStoredAccessibilitySettings();
  const [settings, setSettingsState] = useState<AccessibilitySettings>(initialSettings);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const storedSettings = getStoredAccessibilitySettings();
    setSettingsState(storedSettings);
    applyAccessibilitySettings(storedSettings);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    applyAccessibilitySettings(settings);
    saveSettings(settings);
  }, [settings, mounted]);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (!settings.voiceOutputEnabled) {
      window.speechSynthesis.cancel();
    }
  }, [settings.voiceOutputEnabled]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const setFontScale = useCallback((scale: FontScale) => {
    setSettingsState((prev) => ({ ...prev, fontScale: scale }));
  }, []);

  const setReducedMotion = useCallback((enabled: boolean) => {
    setSettingsState((prev) => ({ ...prev, reducedMotion: enabled }));
  }, []);

  const setHighContrast = useCallback((contrast: Contrast) => {
    setSettingsState((prev) => ({ ...prev, highContrast: contrast }));
  }, []);

  const setVoiceOutputEnabled = useCallback((enabled: boolean) => {
    setSettingsState((prev) => ({ ...prev, voiceOutputEnabled: enabled }));
  }, []);

  const setVoice = useCallback((voice: string | null) => {
    setSettingsState((prev) => ({
      ...prev,
      selectedVoice: typeof voice === "string" && voice.length > 0 ? voice : null,
    }));
  }, []);

  const setSpeechRate = useCallback((rate: number) => {
    setSettingsState((prev) => ({
      ...prev,
      speechRate: clampNumber(rate, MIN_SPEECH_RATE, MAX_SPEECH_RATE, prev.speechRate),
    }));
  }, []);

  const setSpeechPitch = useCallback((pitch: number) => {
    setSettingsState((prev) => ({
      ...prev,
      speechPitch: clampNumber(pitch, MIN_SPEECH_PITCH, MAX_SPEECH_PITCH, prev.speechPitch),
    }));
  }, []);

  const setSpeechVolume = useCallback((volume: number) => {
    setSettingsState((prev) => ({
      ...prev,
      speechVolume: clampNumber(volume, MIN_SPEECH_VOLUME, MAX_SPEECH_VOLUME, prev.speechVolume),
    }));
  }, []);

  return (
    <AccessibilityContext.Provider
      value={{
        ...settings,
        setFontScale,
        setReducedMotion,
        setHighContrast,
        setVoiceOutputEnabled,
        setVoice,
        setSpeechRate,
        setSpeechPitch,
        setSpeechVolume,
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const context = useContext(AccessibilityContext);
  if (!context) {
    throw new Error("useAccessibility must be used within AccessibilityProvider");
  }
  return context;
}
