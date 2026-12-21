import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceInputErrorCode =
  | 'unsupported'
  | 'permission-denied'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'aborted'
  | 'unknown';

export interface VoiceInputError {
  code: VoiceInputErrorCode;
  message: string;
}

export interface UseVoiceInputOptions {
  /** Called whenever a final transcript is produced. */
  onResult?: (transcript: string) => void;
  /** Called when an error occurs. */
  onError?: (error: VoiceInputError) => void;
  /** BCP 47 language tag, e.g. 'en-US'. */
  lang?: string;
  /** Whether to keep listening after a final result. */
  continuous?: boolean;
  /** Whether to return interim (non-final) results. */
  interimResults?: boolean;
}

export interface UseVoiceInputReturn {
  /** Whether the browser supports the Web Speech API. */
  isSupported: boolean;
  /** Whether recognition is currently active. */
  isListening: boolean;
  /** Current interim transcript (not yet finalized). */
  interimTranscript: string;
  /** Most recent final transcript. */
  finalTranscript: string;
  /** Last error, if any. */
  error: VoiceInputError | null;
  /** Start listening. No-op if unsupported or already listening. */
  start: () => void;
  /** Stop listening. */
  stop: () => void;
  /** Toggle listening state. */
  toggle: () => void;
  /** Reset transcript and error state. */
  reset: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as SpeechRecognitionWindow;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function mapErrorCode(raw: string): VoiceInputErrorCode {
  switch (raw) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'permission-denied';
    case 'no-speech':
      return 'no-speech';
    case 'audio-capture':
      return 'audio-capture';
    case 'network':
      return 'network';
    case 'aborted':
      return 'aborted';
    default:
      return 'unknown';
  }
}

function defaultErrorMessage(code: VoiceInputErrorCode): string {
  switch (code) {
    case 'unsupported':
      return 'Speech recognition is not supported in this browser.';
    case 'permission-denied':
      return 'Microphone permission was denied.';
    case 'no-speech':
      return 'No speech was detected.';
    case 'audio-capture':
      return 'No microphone was found or audio capture failed.';
    case 'network':
      return 'A network error occurred during speech recognition.';
    case 'aborted':
      return 'Speech recognition was aborted.';
    default:
      return 'An unknown speech recognition error occurred.';
  }
}

export function useVoiceInput(options: UseVoiceInputOptions = {}): UseVoiceInputReturn {
  const {
    onResult,
    onError,
    lang = 'en-US',
    continuous = false,
    interimResults = true,
  } = options;

  const [isSupported] = useState<boolean>(() => getSpeechRecognitionConstructor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [error, setError] = useState<VoiceInputError | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onResultRef = useRef(onResult);
  const onErrorRef = useRef(onError);
  const mountedRef = useRef(true);

  // Keep callbacks fresh without re-creating recognition.
  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const reportError = useCallback((err: VoiceInputError) => {
    if (!mountedRef.current) return;
    setError(err);
    onErrorRef.current?.(err);
  }, []);

  const createRecognition = useCallback((): SpeechRecognitionLike | null => {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) return null;

    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = continuous;
    recognition.interimResults = interimResults;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (!mountedRef.current) return;
      setIsListening(true);
      setError(null);
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      if (!mountedRef.current) return;
      let interim = '';
      let final = '';

      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? '';
        if (result.isFinal) {
          final += transcript;
        } else {
          interim += transcript;
        }
      }

      if (interim) {
        setInterimTranscript(interim);
      }

      if (final) {
        setFinalTranscript((prev) => prev + final);
        setInterimTranscript('');
        onResultRef.current?.(final);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      if (!mountedRef.current) return;
      const code = mapErrorCode(event.error);
      const message = event.message || defaultErrorMessage(code);
      reportError({ code, message });
      setIsListening(false);
    };

    recognition.onend = () => {
      if (!mountedRef.current) return;
      setIsListening(false);
      setInterimTranscript('');
    };

    return recognition;
  }, [lang, continuous, interimResults, reportError]);

  const start = useCallback(() => {
    if (!isSupported) {
      reportError({ code: 'unsupported', message: defaultErrorMessage('unsupported') });
      return;
    }

    if (recognitionRef.current) {
      // Already listening or initialized; avoid double-start errors.
      return;
    }

    const recognition = createRecognition();
    if (!recognition) {
      reportError({ code: 'unsupported', message: defaultErrorMessage('unsupported') });
      return;
    }

    recognitionRef.current = recognition;
    setError(null);

    try {
      recognition.start();
    } catch (err) {
      recognitionRef.current = null;
      const message = err instanceof Error ? err.message : defaultErrorMessage('unknown');
      reportError({ code: 'unknown', message });
    }
  }, [isSupported, createRecognition, reportError]);

  const stop = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.stop();
    } catch {
      // Ignore errors when stopping an already-stopped recognition.
    }
    recognitionRef.current = null;
    setIsListening(false);
  }, []);

  const toggle = useCallback(() => {
    if (isListening) {
      stop();
    } else {
      start();
    }
  }, [isListening, start, stop]);

  const reset = useCallback(() => {
    setInterimTranscript('');
    setFinalTranscript('');
    setError(null);
  }, []);

  // Cleanup on unmount.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        try {
          recognition.abort();
        } catch {
          // Ignore cleanup errors.
        }
      }
    };
  }, []);

  return {
    isSupported,
    isListening,
    interimTranscript,
    finalTranscript,
    error,
    start,
    stop,
    toggle,
    reset,
  };
}

export default useVoiceInput;