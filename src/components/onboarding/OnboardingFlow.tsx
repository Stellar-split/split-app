import React, { useCallback, useEffect, useMemo, useState } from 'react';

export interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  guidance?: string;
}

export interface OnboardingFlowProps {
  steps?: OnboardingStep[];
  onComplete?: () => void;
  onSkip?: () => void;
  storageKey?: string;
}

export const DEFAULT_ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Welcome',
    description: 'Let us show you around so you can get started quickly.',
    guidance: 'You can skip this tour at any time and revisit it later from settings.',
  },
  {
    id: 'setup',
    title: 'Setup guide',
    description: 'Connect your workspace and configure your preferences.',
    guidance: 'Follow the checklist to finish the essential setup steps.',
  },
  {
    id: 'tutorial',
    title: 'Tutorial',
    description: 'Learn the core features with a short guided walkthrough.',
    guidance: 'Use the Next and Back buttons to move through each step.',
  },
  {
    id: 'done',
    title: 'You are all set',
    description: 'You are ready to start using the app.',
    guidance: 'You can change these settings anytime.',
  },
];

const DEFAULT_STORAGE_KEY = 'onboarding:completed';

function readCompleted(storageKey: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(storageKey) === 'true';
  } catch {
    return false;
  }
}

function writeCompleted(storageKey: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(storageKey, 'true');
  } catch {
    // Ignore storage failures (private mode, quota, etc.)
  }
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  steps = DEFAULT_ONBOARDING_STEPS,
  onComplete,
  onSkip,
  storageKey = DEFAULT_STORAGE_KEY,
}) => {
  const [isVisible, setIsVisible] = useState<boolean>(() => !readCompleted(storageKey));
  const [currentIndex, setCurrentIndex] = useState<number>(0);

  const safeSteps = useMemo(
    () => (steps && steps.length > 0 ? steps : DEFAULT_ONBOARDING_STEPS),
    [steps],
  );

  useEffect(() => {
    if (currentIndex > safeSteps.length - 1) {
      setCurrentIndex(safeSteps.length - 1);
    }
  }, [safeSteps.length, currentIndex]);

  const currentStep = safeSteps[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === safeSteps.length - 1;

  const finish = useCallback(() => {
    writeCompleted(storageKey);
    setIsVisible(false);
    onComplete?.();
  }, [onComplete, storageKey]);

  const skip = useCallback(() => {
    writeCompleted(storageKey);
    setIsVisible(false);
    onSkip?.();
  }, [onSkip, storageKey]);

  const goNext = useCallback(() => {
    if (isLast) {
      finish();
      return;
    }
    setCurrentIndex((i) => Math.min(i + 1, safeSteps.length - 1));
  }, [finish, isLast, safeSteps.length]);

  const goBack = useCallback(() => {
    setCurrentIndex((i) => Math.max(i - 1, 0));
  }, []);

  if (!isVisible || !currentStep) {
    return null;
  }

  return (
    <div
      className="onboarding-flow"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      data-testid="onboarding-flow"
    >
      <div className="onboarding-flow__header">
        <span className="onboarding-flow__progress" data-testid="onboarding-progress">
          Step {currentIndex + 1} of {safeSteps.length}
        </span>
        <button
          type="button"
          className="onboarding-flow__skip"
          onClick={skip}
          data-testid="onboarding-skip"
        >
          Skip
        </button>
      </div>

      <div className="onboarding-flow__body">
        <h2 id="onboarding-title" className="onboarding-flow__title">
          {currentStep.title}
        </h2>
        <p className="onboarding-flow__description">{currentStep.description}</p>
        {currentStep.guidance ? (
          <p className="onboarding-flow__guidance">{currentStep.guidance}</p>
        ) : null}
      </div>

      <ol className="onboarding-flow__steps" aria-label="Onboarding steps">
        {safeSteps.map((step, index) => (
          <li
            key={step.id}
            className={
              index === currentIndex
                ? 'onboarding-flow__step onboarding-flow__step--active'
                : 'onboarding-flow__step'
            }
            aria-current={index === currentIndex ? 'step' : undefined}
          >
            {step.title}
          </li>
        ))}
      </ol>

      <div className="onboarding-flow__actions">
        <button
          type="button"
          className="onboarding-flow__back"
          onClick={goBack}
          disabled={isFirst}
          data-testid="onboarding-back"
        >
          Back
        </button>
        <button
          type="button"
          className="onboarding-flow__next"
          onClick={goNext}
          data-testid="onboarding-next"
        >
          {isLast ? 'Finish' : 'Next'}
        </button>
      </div>
    </div>
  );
};

export default OnboardingFlow;
