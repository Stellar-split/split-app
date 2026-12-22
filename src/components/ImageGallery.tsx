import React, { useCallback, useEffect, useRef, useState } from 'react';
import Modal from './Modal';

export interface GalleryImage {
  id?: string;
  src: string;
  alt?: string;
  thumbnail?: string;
  caption?: string;
}

export interface ImageGalleryProps {
  images: GalleryImage[];
  columns?: number;
  gap?: number;
  className?: string;
  thumbnailClassName?: string;
  lightboxClassName?: string;
  showCaptions?: boolean;
  initialIndex?: number;
  onImageClick?: (index: number, image: GalleryImage) => void;
  onClose?: () => void;
  ariaLabel?: string;
}

const DEFAULT_COLUMNS = 3;
const DEFAULT_GAP = 8;

export const ImageGallery: React.FC<ImageGalleryProps> = ({
  images,
  columns = DEFAULT_COLUMNS,
  gap = DEFAULT_GAP,
  className = '',
  thumbnailClassName = '',
  lightboxClassName = '',
  showCaptions = false,
  initialIndex = 0,
  onImageClick,
  onClose,
  ariaLabel = 'Image gallery',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const total = images.length;

  const clampIndex = useCallback(
    (index: number) => {
      if (total === 0) return 0;
      return ((index % total) + total) % total;
    },
    [total]
  );

  const clearTransitionTimer = useCallback(() => {
    if (transitionTimer.current !== null) {
      clearTimeout(transitionTimer.current);
      transitionTimer.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTransitionTimer();
    };
  }, [clearTransitionTimer]);

  useEffect(() => {
    if (initialIndex >= 0 && initialIndex < total) {
      setCurrentIndex(initialIndex);
    }
  }, [initialIndex, total]);

  const openLightbox = useCallback(
    (index: number, trigger?: HTMLButtonElement | null) => {
      if (total === 0) return;
      const safeIndex = clampIndex(index);
      setCurrentIndex(safeIndex);
      setIsOpen(true);
      lastTriggerRef.current = trigger ?? null;
      onImageClick?.(safeIndex, images[safeIndex]);
    },
    [clampIndex, images, onImageClick, total]
  );

  const closeLightbox = useCallback(() => {
    setIsOpen(false);
    onClose?.();
    if (lastTriggerRef.current) {
      lastTriggerRef.current.focus();
      lastTriggerRef.current = null;
    }
  }, [onClose]);

  const navigate = useCallback(
    (direction: 1 | -1) => {
      if (total <= 1) return;
      setIsTransitioning(true);
      clearTransitionTimer();
      setCurrentIndex((prev) => clampIndex(prev + direction));
      transitionTimer.current = setTimeout(() => {
        setIsTransitioning(false);
        transitionTimer.current = null;
      }, 200);
    },
    [clampIndex, clearTransitionTimer, total]
  );

  const goToPrevious = useCallback(() => navigate(-1), [navigate]);
  const goToNext = useCallback(() => navigate(1), [navigate]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToPrevious();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToNext();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeLightbox();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, goToPrevious, goToNext, closeLightbox]);

  if (!images || images.length === 0) {
    return null;
  }

  const currentImage = images[currentIndex];

  const gridStyle: React.CSSProperties = {
    display: 'grid',
    gridTemplateColumns: `repeat(${Math.max(1, columns)}, minmax(0, 1fr))`,
    gap: `${gap}px`,
  };

  return (
    <div className={className} aria-label={ariaLabel} role="region">
      <div style={gridStyle} data-testid="image-gallery-grid">
        {images.map((image, index) => (
          <button
            key={image.id ?? `${image.src}-${index}`}
            type="button"
            onClick={(event) => openLightbox(index, event.currentTarget)}
            aria-label={`Open image ${index + 1} of ${total}${
              image.alt ? `: ${image.alt}` : ''
            }`}
            className={thumbnailClassName}
            style={{
              position: 'relative',
              padding: 0,
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              overflow: 'hidden',
              borderRadius: 8,
              aspectRatio: '1 / 1',
              display: 'block',
              width: '100%',
            }}
            data-testid={`image-gallery-thumbnail-${index}`}
          >
            <img
              src={image.thumbnail ?? image.src}
              alt={image.alt ?? `Gallery image ${index + 1}`}
              loading="lazy"
              decoding="async"
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                transition: 'transform 0.2s ease',
              }}
            />
            {showCaptions && image.caption ? (
              <span
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  padding: '4px 8px',
                  fontSize: 12,
                  color: '#fff',
                  background: 'rgba(0, 0, 0, 0.55)',
                  textAlign: 'left',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {image.caption}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {isOpen && currentImage ? (
        <Modal
          isOpen={isOpen}
          onClose={closeLightbox}
          title={currentImage.caption ?? currentImage.alt ?? 'Image preview'}
          className={lightboxClassName}
        >
          <div
            data-testid="image-gallery-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`Image ${currentIndex + 1} of ${total}`}
            style={{
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                position: 'relative',
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {total > 1 ? (
                <button
                  type="button"
                  onClick={goToPrevious}
                  aria-label="Previous image"
                  data-testid="image-gallery-prev"
                  style={{
                    position: 'absolute',
                    left: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    zIndex: 1,
                    border: 'none',
                    borderRadius: '50%',
                    width: 40,
                    height: 40,
                    cursor: 'pointer',
                    background: 'rgba(0, 0, 0, 0.5)',
                    color: '#fff',
                    fontSize: 20,
                    lineHeight: 1,
                  }}
                >
                  ‹
                </button>
              ) : null}

              <img
                key={currentImage.id ?? currentImage.src}
                src={currentImage.src}
                alt={currentImage.alt ?? `Gallery image ${currentIndex + 1}`}
                decoding="async"
                data-testid="image-gallery-lightbox-image"
                style={{
                  maxWidth: '100%',
                  maxHeight: '75vh',
                  objectFit: 'contain',
                  display: 'block',
                  opacity: isTransitioning ? 0.6 : 1,
                  transform: isTransitioning ? 'scale(0.98)' : 'scale(1)',
                  transition: 'opacity 0.2s ease, transform 0.2s ease',
                }}
              />

              {total > 1 ? (
                <button
                  type="button"
                  onClick={goToNext}
                  aria-label="Next image"
                  data-testid="image-gallery-next"
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    zIndex: 1,
                    border: 'none',
                    borderRadius: '50%',
                    width: 40,
                    height: 40,
                    cursor: 'pointer',
                    background: 'rgba(0, 0, 0, 0.5)',
                    color: '#fff',
                    fontSize: 20,
                    lineHeight: 1,
                  }}
                >
                  ›
                </button>
              ) : null}
            </div>

            {currentImage.caption ? (
              <p
                data-testid="image-gallery-caption"
                style={{ margin: 0, textAlign: 'center' }}
              >
                {currentImage.caption}
              </p>
            ) : null}

            <div
              data-testid="image-gallery-counter"
              aria-live="polite"
              style={{ fontSize: 12, opacity: 0.75 }}
            >
              {currentIndex + 1} / {total}
            </div>
          </div>
        </Modal>
      ) : null}
    </div>
  );
};

export default ImageGallery;