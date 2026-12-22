import { InputHTMLAttributes, useEffect, useRef } from 'react';
import { useVoiceInput } from '../hooks/useVoiceInput';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export default function TextInput({ label, error, id, value, onChange, ...rest }: Props) {
  const inputId = id || label.toLowerCase().replace(/\s+/g, '-');
  const inputRef = useRef<HTMLInputElement>(null);
  const {
    isListening,
    transcript,
    error: voiceError,
    isSupported,
    startListening,
    stopListening,
    resetTranscript,
  } = useVoiceInput();

  useEffect(() => {
    if (!transcript) return;
    const nextValue = value ? `${value} ${transcript}` : transcript;
    if (inputRef.current) {
      inputRef.current.value = nextValue;
    }
    if (onChange) {
      const event = {
        target: { value: nextValue, name: rest.name },
        currentTarget: { value: nextValue, name: rest.name },
      } as unknown as React.ChangeEvent<HTMLInputElement>;
      onChange(event);
    }
    resetTranscript();
  }, [transcript, value, onChange, rest.name, resetTranscript]);

  const handleMicClick = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const displayError = error || voiceError;

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium text-gray-300 mb-1">{label}</label>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          id={inputId}
          value={value}
          onChange={onChange}
          className={`w-full rounded-lg bg-gray-800 border px-3 py-2 pr-10 text-sm text-gray-100 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            displayError ? 'border-red-500' : 'border-gray-700 focus:border-indigo-500'
          }`}
          aria-invalid={!!displayError}
          aria-describedby={displayError ? `${inputId}-error` : undefined}
          {...rest}
        />
        <button
          type="button"
          onClick={handleMicClick}
          disabled={!isSupported}
          aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
          aria-pressed={isListening}
          title={
            !isSupported
              ? 'Voice input is not supported in this browser'
              : isListening
                ? 'Stop voice input'
                : 'Start voice input'
          }
          className={`absolute right-2 flex h-7 w-7 items-center justify-center rounded-md text-sm transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500 ${
            isListening
              ? 'bg-red-600 text-white animate-pulse'
              : isSupported
                ? 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                : 'bg-gray-800 text-gray-600 cursor-not-allowed'
          }`}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z" />
            <path d="M17 11a1 1 0 1 0-2 0 3 3 0 0 1-6 0 1 1 0 1 0-2 0 5 5 0 0 0 4 4.9V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-3.1A5 5 0 0 0 17 11z" />
          </svg>
        </button>
      </div>
      {isListening && (
        <p className="mt-1 text-xs text-indigo-400" role="status" aria-live="polite">
          Listening…
        </p>
      )}
      {displayError && (
        <p id={`${inputId}-error`} className="mt-1 text-xs text-red-400" role="alert">
          {displayError}
        </p>
      )}
    </div>
  );
}
