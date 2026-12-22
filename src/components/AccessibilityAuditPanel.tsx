"use client";

import { useState } from "react";
import { auditDocument, type A11yIssue } from "@/lib/accessibilityAudit";
import { useAccessibility } from "@/contexts/AccessibilityContext";

/** Runs the accessibility audit over the current page and lists what it finds. */
export default function AccessibilityAuditPanel() {
  const [issues, setIssues] = useState<A11yIssue[] | null>(null);
  const {
    voiceOutputEnabled,
    setVoiceOutputEnabled,
    voices,
    selectedVoice,
    setSelectedVoice,
    speechRate,
    setSpeechRate,
    speak,
    ttsSupported,
  } = useAccessibility();

  return (
    <section aria-labelledby="audit-heading" className="border-t border-gray-700 pt-8">
      <h2 id="audit-heading" className="mb-2 text-lg font-semibold">
        Accessibility audit
      </h2>
      <p className="mb-4 text-sm text-gray-400">
        Check this page for missing alt text, unlabeled controls and fields, and skipped heading levels.
      </p>
      <button
        type="button"
        className="rounded border border-gray-600 px-3 py-2 text-sm"
        onClick={() => setIssues(auditDocument(document.body))}
      >
        Run audit
      </button>

      <div role="status" aria-live="polite" className="mt-4">
        {issues !== null && issues.length === 0 && <p className="text-sm text-green-400">No issues found.</p>}
        {issues !== null && issues.length > 0 && (
          <>
            <p className="mb-2 text-sm">
              {issues.length} issue{issues.length === 1 ? "" : "s"} found
            </p>
            <ul className="space-y-2">
              {issues.map((issue, i) => (
                <li key={i} className="rounded border border-gray-700 p-3 text-sm">
                  <p className="font-medium">{issue.message}</p>
                  <code className="break-all text-xs text-gray-400">{issue.element}</code>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="mt-8 border-t border-gray-700 pt-6">
        <h3 className="mb-2 text-base font-semibold">Voice output</h3>
        {!ttsSupported ? (
          <p className="text-sm text-gray-400">
            Voice output is not supported in this browser. Text-to-speech controls are unavailable.
          </p>
        ) : (
          <div className="space-y-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={voiceOutputEnabled}
                onChange={(e) => setVoiceOutputEnabled(e.target.checked)}
              />
              Enable voice output
            </label>

            <div>
              <label htmlFor="voice-select" className="mb-1 block">
                Voice
              </label>
              <select
                id="voice-select"
                className="w-full rounded border border-gray-600 bg-transparent px-2 py-1"
                value={selectedVoice}
                onChange={(e) => setSelectedVoice(e.target.value)}
                disabled={!voiceOutputEnabled}
              >
                {voices.length === 0 && <option value="">No voices available</option>}
                {voices.map((voice) => (
                  <option key={voice.name} value={voice.name}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="voice-rate" className="mb-1 block">
                Speed: {speechRate.toFixed(1)}x
              </label>
              <input
                id="voice-rate"
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                disabled={!voiceOutputEnabled}
                className="w-full"
              />
            </div>

            <button
              type="button"
              className="rounded border border-gray-600 px-3 py-2 text-sm disabled:opacity-50"
              disabled={!voiceOutputEnabled}
              onClick={() => speak("Voice output is enabled. This is a sample of the selected voice.")}
            >
              Test voice
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
