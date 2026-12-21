import { forwardRef, InputHTMLAttributes, useImperativeHandle, useRef } from 'react';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

function inferInputMode(props: Props): InputHTMLAttributes<HTMLInputElement>['inputMode'] {
  if (props.inputMode) return props.inputMode;
  const type = props.type;
  if (type === 'email') return 'email';
  if (type === 'tel') return 'tel';
  if (type === 'url') return 'url';
  if (type === 'number') return 'decimal';
  if (type === 'search') return 'search';
  return undefined;
}

function inferEnterKeyHint(props: Props): InputHTMLAttributes<HTMLInputElement>['enterKeyHint'] {
  if (props.enterKeyHint) return props.enterKeyHint;
  const type = props.type;
  if (type === 'search') return 'search';
  if (type === 'email' || type === 'url' || type === 'tel') return 'done';
  if (type === 'number') return 'done';
  return 'next';
}

function inferAutoComplete(props: Props): string | undefined {
  if (props.autoComplete) return props.autoComplete;
  const type = props.type;
  if (type === 'email') return 'email';
  if (type === 'tel') return 'tel';
  if (type === 'url') return 'url';
  if (type === 'password') return 'current-password';
  if (type === 'number') return 'off';
  return 'off';
}

const TextInput = forwardRef<HTMLInputElement, Props>(function TextInput(
  { label, error, id, onFocus, onBlur, ...rest },
  ref
) {
  const inputId = id || label.toLowerCase().replace(/\s+/g, '-');
  const innerRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => innerRef.current as HTMLInputElement);

  const inputMode = inferInputMode(rest);
  const enterKeyHint = inferEnterKeyHint(rest);
  const autoComplete = inferAutoComplete(rest);

  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium text-gray-300 mb-1">{label}</label>
      <input
        ref={innerRef}
        id={inputId}
        inputMode={inputMode}
        enterKeyHint={enterKeyHint}
        autoComplete={autoComplete}
        autoCapitalize={rest.autoCapitalize ?? 'off'}
        autoCorrect={rest.autoCorrect ?? 'off'}
        spellCheck={rest.spellCheck ?? false}
        className={`w-full rounded-lg bg-gray-800 border px-3 py-2 text-sm text-gray-100 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
          error ? 'border-red-500' : 'border-gray-700 focus:border-indigo-500'
        }`}
        aria-invalid={!!error}
        aria-describedby={error ? `${inputId}-error` : undefined}
        onFocus={(e) => {
          onFocus?.(e);
        }}
        onBlur={(e) => {
          onBlur?.(e);
        }}
        {...rest}
      />
      {error && <p id={`${inputId}-error`} className="mt-1 text-xs text-red-400">{error}</p>}
    </div>
  );
});

export default TextInput;