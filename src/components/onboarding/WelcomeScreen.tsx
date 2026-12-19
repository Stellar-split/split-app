import React, { useState } from 'react';

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Welcome',
    description: 'Get started with the app and learn the basics.',
  },
  {
    id: 'setup',
    title: 'Setup Guide',
    description: 'Configure your preferences and connect your accounts.',
  },
  {
    id: 'tutorial',
    title: 'Tutorial',
    description: 'Follow a quick walkthrough of the main features.',
  },
  {
    id: 'done',
    title: 'All Set',
    description: 'You are ready to start using the app.',
  },
];

export interface WelcomeScreenProps {
  onComplete?: () => void;
  onSkip?: () => void;
  initialStep?: number;
}

export function WelcomeScreen({
  onComplete,
  onSkip,
  initialStep = 0,
}: WelcomeScreenProps) {
  const [stepIndex, setStepIndex] = useState(
    Math.min(Math.max(initialStep, 0), ONBOARDING_STEPS.length - 1)
  );

  const step = ONBOARDING_STEPS[stepIndex];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === ONBOARDING_STEPS.length - 1;

  const handleNext = () => {
    if (isLast) {
      onComplete?.();
      return;
    }
    setStepIndex((i) => Math.min(i + 1, ONBOARDING_STEPS.length - 1));
  };

  const handleBack = () => {
    setStepIndex((i) => Math.max(i - 1, 0));
  };

  const handleSkip = () => {
    onSkip?.();
  };

  return (
    <div className="onboarding-welcome" role="dialog" aria-label="Onboarding">
      <div className="onboarding-progress" aria-label="Onboarding progress">
        {ONBOARDING_STEPS.map((s, index) => (
          <span
            key={s.id}
            className={`onboarding-dot${index === stepIndex ? ' active' : ''}`}
            aria-current={index === stepIndex ? 'step' : undefined}
          />
        ))}
      </div>

      <h1 className="onboarding-title">{step.title}</h1>
      <p className="onboarding-description">{step.description}</p>

      <div className="onboarding-actions">
        {!isFirst && (
          <button type="button" onClick={handleBack}>
            Back
          </button>
        )}
        <button type="button" onClick={handleNext}>
          {isLast ? 'Get Started' : 'Next'}
        </button>
        {!isLast && (
          <button type="button" onClick={handleSkip}>
            Skip
          </button>
        )}
      </div>
    </div>
  );
}

export default WelcomeScreen;
