import React, { useState, useEffect, useCallback, useRef } from 'react';

export type CarouselSlide =
  | React.ReactNode
  | { id: string | number; content: React.ReactNode };

export interface CarouselProps {
  slides: CarouselSlide[];
  autoPlay?: boolean;
  interval?: number;
  onSlideChange?: (index: number) => void;
  className?: string;
  ariaLabel?: string;
}

function isSlideObject(
  slide: CarouselSlide
): slide is { id: string | number; content: React.ReactNode } {
  return (
    typeof slide === 'object' &&
    slide !== null &&
    !React.isValidElement(slide) &&
    'content' in (slide as Record<string, unknown>)
  );
}

function getSlideContent(slide: CarouselSlide): React.ReactNode {
  return isSlideObject(slide) ? slide.content : slide;
}

function getSlideKey(slide: CarouselSlide, index: number): string | number {
  return isSlideObject(slide) ? slide.id : index;
}

export const Carousel: React.FC<CarouselProps> = ({
  slides,
  autoPlay = false,
  interval = 3000,
  onSlideChange,
  className = '',
  ariaLabel = 'Carousel',
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const count = slides.length;

  const goTo = useCallback(
    (index: number) => {
      if (count === 0) return;
      const normalized = ((index % count) + count) % count;
      setActiveIndex(normalized);
    },
    [count]
  );

  const next = useCallback(() => {
    if (count === 0) return;
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  const previous = useCallback(() => {
    if (count === 0) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  useEffect(() => {
    if (onSlideChange) {
      onSlideChange(activeIndex);
    }
  }, [activeIndex, onSlideChange]);

  useEffect(() => {
    if (!autoPlay || count <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, interval);
    return () => clearInterval(timer);
  }, [autoPlay, interval, count]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const touch = e.changedTouches[0];
    if (!touch) {
      touchStartX.current = null;
      touchStartY.current = null;
      return;
    }
    const deltaX = touch.clientX - touchStartX.current;
    const deltaY =
      touchStartY.current !== null ? touch.clientY - touchStartY.current : 0;
    touchStartX.current = null;
    touchStartY.current = null;

    const SWIPE_THRESHOLD = 50;
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > SWIPE_THRESHOLD) {
      if (deltaX < 0) {
        next();
      } else {
        previous();
      }
    }
  };

  if (count === 0) {
    return null;
  }

  const currentSlide = slides[activeIndex];

  return (
    <div
      className={`carousel ${className}`.trim()}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="carousel-slide" data-testid="carousel-slide">
        {getSlideContent(currentSlide)}
      </div>

      <button
        type="button"
        className="carousel-prev"
        aria-label="Previous slide"
        onClick={previous}
      >
        ‹
      </button>
      <button
        type="button"
        className="carousel-next"
        aria-label="Next slide"
        onClick={next}
      >
        ›
      </button>

      <div className="carousel-indicators" role="tablist">
        {slides.map((slide, index) => (
          <button
            key={getSlideKey(slide, index)}
            type="button"
            className={`carousel-indicator${
              index === activeIndex ? ' active' : ''
            }`}
            aria-label={`Go to slide ${index + 1}`}
            aria-selected={index === activeIndex}
            aria-current={index === activeIndex ? 'true' : undefined}
            role="tab"
            onClick={() => goTo(index)}
          />
        ))}
      </div>
    </div>
  );
};

export default Carousel;