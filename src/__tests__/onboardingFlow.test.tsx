import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

// Onboarding flow: welcome screen, tutorial steps, setup guide, and skip options.
// The component is expected to be exported from src/components/OnboardingFlow.
import OnboardingFlow from '../components/OnboardingFlow';

describe('OnboardingFlow', () => {
  it('renders the welcome screen for first-time users', () => {
    render(<OnboardingFlow onComplete={jest.fn()} />);
    expect(screen.getByText(/welcome/i)).toBeInTheDocument();
  });

  it('advances through tutorial steps with clear progression', () => {
    render(<OnboardingFlow onComplete={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /get started|next/i }));
    expect(screen.getByText(/step 1|tutorial/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    expect(screen.getByText(/step 2/i)).toBeInTheDocument();
  });

  it('shows a setup guide to help users get started', () => {
    render(<OnboardingFlow onComplete={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /get started|next/i }));
    expect(screen.getByText(/setup guide/i)).toBeInTheDocument();
  });

  it('allows users to skip onboarding', () => {
    const onComplete = jest.fn();
    render(<OnboardingFlow onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /skip/i }));
    expect(onComplete).toHaveBeenCalled();
  });

  it('calls onComplete after finishing the final step', () => {
    const onComplete = jest.fn();
    render(<OnboardingFlow onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /get started|next/i }));
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    fireEvent.click(screen.getByRole('button', { name: /finish|done/i }));
    expect(onComplete).toHaveBeenCalled();
  });

  it('provides a skip option on every tutorial step', () => {
    render(<OnboardingFlow onComplete={jest.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /get started|next/i }));
    expect(screen.getByRole('button', { name: /skip/i })).toBeInTheDocument();
  });
});
