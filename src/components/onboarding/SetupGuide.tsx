import React, { useState } from 'react';

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
}

export const DEFAULT_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Welcome',
    description: 'Get started with the app and learn what it can do for you.',
  },
  {
    id: 'setup',
    title: 'Setup',
    description: 'Configure your preferences and connect your accounts.',
  },
  {
    id: 'tutorial',
    title: 'Tutorial',
    description: 'Follow a quick walkthrough of the core features.',
  },
  {
    id: 'done',
    title: 'All set',
    description: 'You are ready to go. You can revisit this guide anytime.',
  },
];

export interface SetupGuideProps {
  steps?: OnboardingStep[];
  onComplete?: () => void;
  onSkip?: () => void;
}

export function SetupGuide({
  steps = DEFAULT_ONBOARDING_STEPS,
  onComplete,
  onSkip,
}: SetupGuideProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [skipped, setSkipped] = useState(false);

  const currentStep = steps[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === steps.length - 1;

  const handleNext = () => {
    if (isLast) {
      onComplete?.();
      return;
    }
    setCurrentIndex((index) => index + 1);
  };

  const handleBack = () => {
    if (isFirst) return;
    setCurrentIndex((index) => index - 1);
  };

  const handleSkip = () => {
    setSkipped(true);
    onSkip?.();
  };

  if (skipped) {
    return (
      <div className="onboarding-setup-guide onboarding-skipped">
        <p>Onboarding skipped. You can restart the setup guide anytime.</p>
      </div>
    );
  }

  return (
    <div className="onboarding-setup-guide" role="dialog" aria-label="Onboarding setup guide">
      <div className="onboarding-progress" aria-label={`Step ${currentIndex + 1} of ${steps.length}`}>
        {steps.map((step, index) => (
          <span
            key={step.id}
            className={index === currentIndex ? 'onboarding-dot active' : 'onboarding-dot'}
            aria-current={index === currentIndex ? 'step' : undefined}
          />
        ))}
      </div>

      <div className="onboarding-step">
        <h2>{currentStep.title}</h2>
        <p>{currentStep.description}</p>
      </div>

      <div className="onboarding-actions">
        <button type="button" onClick={handleSkip}>
          Skip
        </button>
        {!isFirst && (
          <button type="button" onClick={handleBack}>
            Back
          </button>
        )}
        <button type="button" onClick={handleNext}>
          {isLast ? 'Finish' : 'Next'}
        </button>
      </div>
    </div>
  );
}

export default SetupGuide;
