import React, { useEffect, useRef, useState } from 'react';

export type ImageFormat = 'avif' | 'webp' | 'jpeg' | 'png' | 'gif' | 'svg';

export interface ImageSource {
  src: string;
  width?: number;
  height?: number;
  format?: ImageFormat;
}

export interface OptimizedImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes' | 'loading'> {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  sizes?: string;
  widths?: number[];
  formats?: ImageFormat[];
  quality?: number;
  lazy?: boolean;
  priority?: boolean;
  placeholder?: string;
  className?: string;
  onLoad?: () => void;
  onError?: () => void;
}

const DEFAULT_WIDTHS = [320, 640, 960, 1280, 1920];
const DEFAULT_FORMATS: ImageFormat[] = ['avif', 'webp', 'jpeg'];
const DEFAULT_QUALITY = 80;

/**
 * Split a URL into its base path and extension, preserving query strings.
 */
export function splitImageUrl(url: string): { base: string; ext: string; query: string } {
  const queryIndex = url.indexOf('?');
  const query = queryIndex >= 0 ? url.slice(queryIndex) : '';
  const path = queryIndex >= 0 ? url.slice(0, queryIndex) : url;
  const lastDot = path.lastIndexOf('.');
  const lastSlash = path.lastIndexOf('/');
  if (lastDot > lastSlash && lastDot >= 0) {
    return {
      base: path.slice(0, lastDot),
      ext: path.slice(lastDot + 1).toLowerCase(),
      query,
    };
  }
  return { base: path, ext: '', query };
}

/**
 * Build a URL for a given format, width and quality.
 * Works with local paths and CDN-style query parameters.
 */
export function buildImageUrl(
  src: string,
  options: { width?: number; format?: ImageFormat; quality?: number } = {}
): string {
  const { width, format, quality } = options;
  const { base, ext, query } = splitImageUrl(src);
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);

  if (width) params.set('w', String(width));
  if (quality) params.set('q', String(quality));
  if (format) params.set('fm', format);

  const targetExt = format && format !== 'svg' ? format : ext;
  const path = targetExt ? `${base}.${targetExt}` : base;
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/**
 * Generate a srcset string for the given widths.
 */
export function generateSrcSet(
  src: string,
  widths: number[] = DEFAULT_WIDTHS,
  options: { format?: ImageFormat; quality?: number } = {}
): string {
  const uniqueWidths = Array.from(new Set(widths)).filter((w) => w > 0).sort((a, b) => a - b);
  return uniqueWidths
    .map((width) => `${buildImageUrl(src, { ...options, width })} ${width}w`)
    .join(', ');
}

/**
 * Generate a sizes attribute from a breakpoint map or explicit string.
 */
export function generateSizes(
  sizes?: string | Record<string, string> | Array<{ maxWidth: number; size: string }>
): string {
  if (!sizes) return '100vw';
  if (typeof sizes === 'string') return sizes;
  if (Array.isArray(sizes)) {
    const parts = sizes
      .slice()
      .sort((a, b) => a.maxWidth - b.maxWidth)
      .map((entry) => `(max-width: ${entry.maxWidth}px) ${entry.size}`);
    parts.push('100vw');
    return parts.join(', ');
  }
  const entries = Object.entries(sizes)
    .map(([key, value]) => {
      const maxWidth = Number(key);
      return Number.isFinite(maxWidth) ? { maxWidth, size: value } : null;
    })
    .filter((entry): entry is { maxWidth: number; size: string } => entry !== null);
  return generateSizes(entries);
}

/**
 * Determine the best supported format from a list of candidates.
 * Falls back to the last format (typically jpeg/png) when none are supported.
 */
export function chooseFormat(
  formats: ImageFormat[] = DEFAULT_FORMATS,
  supports: (format: ImageFormat) => boolean = detectFormatSupport
): ImageFormat {
  if (!formats.length) return 'jpeg';
  for (const format of formats) {
    if (format === 'jpeg' || format === 'png' || format === 'gif' || format === 'svg') {
      return format;
    }
    if (supports(format)) return format;
  }
  return formats[formats.length - 1];
}

/**
 * Detect browser support for modern image formats.
 */
export function detectFormatSupport(format: ImageFormat): boolean {
  if (typeof document === 'undefined') return false;
  if (format === 'avif') {
    return document.createElement('canvas').toDataURL('image/avif').indexOf('data:image/avif') === 0;
  }
  if (format === 'webp') {
    return document.createElement('canvas').toDataURL('image/webp').indexOf('data:image/webp') === 0;
  }
  return true;
}

/**
 * Compress an image file using a canvas, returning a Blob.
 */
export async function compressImage(
  file: File | Blob,
  options: { maxWidth?: number; maxHeight?: number; quality?: number; format?: ImageFormat } = {}
): Promise<Blob> {
  const { maxWidth, maxHeight, quality = DEFAULT_QUALITY, format = 'jpeg' } = options;

  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    let { width, height } = img;

    if (maxWidth && width > maxWidth) {
      height = Math.round((height * maxWidth) / width);
      width = maxWidth;
    }
    if (maxHeight && height > maxHeight) {
      width = Math.round((width * maxHeight) / height);
      height = maxHeight;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const mime = format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, mime, quality / 100)
    );
    return blob ?? file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Build a <picture> source list for modern formats with fallback.
 */
export function buildPictureSources(
  src: string,
  options: { widths?: number[]; formats?: ImageFormat[]; quality?: number; sizes?: string } = {}
): Array<{ type: string; srcSet: string; sizes?: string }> {
  const { widths = DEFAULT_WIDTHS, formats = DEFAULT_FORMATS, quality = DEFAULT_QUALITY, sizes } = options;
  const mimeMap: Record<ImageFormat, string> = {
    avif: 'image/avif',
    webp: 'image/webp',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    svg: 'image/svg+xml',
  };

  return formats
    .filter((format) => format === 'avif' || format === 'webp')
    .map((format) => ({
      type: mimeMap[format],
      srcSet: generateSrcSet(src, widths, { format, quality }),
      sizes,
    }));
}

export const OptimizedImage: React.FC<OptimizedImageProps> = ({
  src,
  alt,
  width,
  height,
  sizes,
  widths = DEFAULT_WIDTHS,
  formats = DEFAULT_FORMATS,
  quality = DEFAULT_QUALITY,
  lazy = true,
  priority = false,
  placeholder,
  className,
  onLoad,
  onError,
  ...rest
}) => {
  const [loaded, setLoaded] = useState(false);
  const [inView, setInView] = useState(!lazy || priority);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (inView || !lazy || priority) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const node = imgRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setInView(true);
            observer.disconnect();
          }
        });
      },
      { rootMargin: '200px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [inView, lazy, priority]);

  const resolvedSizes = generateSizes(sizes);
  const fallbackSrc = buildImageUrl(src, { width: width || undefined, quality });
  const fallbackSrcSet = generateSrcSet(src, widths, { format: 'jpeg', quality });
  const sources = buildPictureSources(src, { widths, formats, quality, sizes: resolvedSizes });

  const handleLoad = () => {
    setLoaded(true);
    onLoad?.();
  };

  const handleError = (event: React.SyntheticEvent<HTMLImageElement, Event>) => {
    onError?.();
    if (event && typeof event === 'object') {
      // no-op; error handled by caller
    }
  };

  const imgProps: React.ImgHTMLAttributes<HTMLImageElement> = {
    ...rest,
    alt,
    width,
    height,
    sizes: resolvedSizes,
    srcSet: fallbackSrcSet,
    src: inView ? fallbackSrc : placeholder || undefined,
    loading: lazy && !priority ? 'lazy' : 'eager',
    decoding: 'async',
    fetchPriority: priority ? 'high' : 'auto',
    className,
    onLoad: handleLoad,
    onError: handleError,
  };

  return (
    <picture>
      {inView &&
        sources.map((source) => (
          <source key={source.type} type={source.type} srcSet={source.srcSet} sizes={source.sizes} />
        ))}
      <img
        ref={imgRef}
        {...imgProps}
        style={{
          ...(rest.style || {}),
          opacity: loaded || !placeholder ? 1 : 0,
          transition: 'opacity 0.3s ease-in-out',
        }}
      />
    </picture>
  );
};

export default OptimizedImage;