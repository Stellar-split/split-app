/**
 * Augmented Reality Manager
 *
 * Provides a lightweight AR framework abstraction that:
 *  - initializes the AR framework
 *  - requests and manages camera access / permissions and streams
 *  - runs object detection on camera frames
 *  - renders overlays (bounding boxes / labels) onto a canvas
 *  - exposes lifecycle cleanup and error handling
 *
 * Issue #1333
 */

export type ARState =
  | 'idle'
  | 'initializing'
  | 'ready'
  | 'running'
  | 'paused'
  | 'stopped'
  | 'error';

export interface ARManagerOptions {
  /** Canvas element used to render overlays. */
  canvas?: HTMLCanvasElement | null;
  /** Video element used to display the camera stream. */
  video?: HTMLVideoElement | null;
  /** Requested camera constraints. */
  constraints?: MediaStreamConstraints;
  /** Detection interval in milliseconds. */
  detectionIntervalMs?: number;
  /** Whether to draw overlays automatically. */
  renderOverlays?: boolean;
  /** Optional custom detector. */
  detector?: ObjectDetector;
  /** Optional error callback. */
  onError?: (error: Error) => void;
  /** Optional state change callback. */
  onStateChange?: (state: ARState) => void;
}

export interface DetectedObject {
  /** Label / class name of the detected object. */
  label: string;
  /** Confidence score between 0 and 1. */
  confidence: number;
  /** Bounding box in normalized coordinates (0..1). */
  bbox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface DetectionFrame {
  /** Source width in pixels. */
  width: number;
  /** Source height in pixels. */
  height: number;
  /** Timestamp of the frame. */
  timestamp: number;
  /** Detected objects. */
  objects: DetectedObject[];
}

export interface ObjectDetector {
  /** Initialize the detector (load models, etc.). */
  init(): Promise<void>;
  /** Detect objects in a video frame. */
  detect(
    source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
    width: number,
    height: number
  ): Promise<DetectedObject[]>;
  /** Release detector resources. */
  dispose(): void;
}

export class ARManagerError extends Error {
  constructor(message: string, public readonly code: string, public readonly cause?: unknown) {
    super(message);
    this.name = 'ARManagerError';
  }
}

/**
 * Default detector that performs a simple, dependency-free "detection".
 * It is intentionally minimal so the framework works in environments
 * without a heavy ML runtime; a real detector can be injected instead.
 */
export class DefaultObjectDetector implements ObjectDetector {
  private initialized = false;

  async init(): Promise<void> {
    this.initialized = true;
  }

  async detect(
    _source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap,
    width: number,
    height: number
  ): Promise<DetectedObject[]> {
    if (!this.initialized) {
      throw new ARManagerError('Detector not initialized', 'DETECTOR_NOT_INITIALIZED');
    }
    // No-op detection: returns an empty list. Real implementations would
    // run inference here and return bounding boxes.
    void width;
    void height;
    return [];
  }

  dispose(): void {
    this.initialized = false;
  }
}

export class ARManager {
  private state: ARState = 'idle';
  private options: Required<
    Pick<ARManagerOptions, 'detectionIntervalMs' | 'renderOverlays'>
  > &
    ARManagerOptions;

  private stream: MediaStream | null = null;
  private detector: ObjectDetector | null = null;
  private detectionTimer: ReturnType<typeof setInterval> | null = null;
  private lastFrame: DetectionFrame | null = null;
  private running = false;
  private disposed = false;

  constructor(options: ARManagerOptions = {}) {
    this.options = {
      detectionIntervalMs: 100,
      renderOverlays: true,
      ...options,
    };
  }

  /** Current manager state. */
  getState(): ARState {
    return this.state;
  }

  /** Whether the manager is currently running. */
  isRunning(): boolean {
    return this.running;
  }

  /** The active camera stream, if any. */
  getStream(): MediaStream | null {
    return this.stream;
  }

  /** The most recent detection frame, if any. */
  getLastFrame(): DetectionFrame | null {
    return this.lastFrame;
  }

  private setState(state: ARState): void {
    this.state = state;
    this.options.onStateChange?.(state);
  }

  private handleError(error: unknown, code: string): ARManagerError {
    const err =
      error instanceof ARManagerError
        ? error
        : new ARManagerError(
            error instanceof Error ? error.message : String(error),
            code,
            error
          );
    this.setState('error');
    this.options.onError?.(err);
    return err;
  }

  /**
   * Initialize the AR framework and detector.
   */
  async initialize(): Promise<void> {
    if (this.disposed) {
      throw new ARManagerError('ARManager has been disposed', 'DISPOSED');
    }
    if (this.state === 'ready' || this.state === 'running') {
      return;
    }

    this.setState('initializing');
    try {
      this.detector = this.options.detector ?? new DefaultObjectDetector();
      await this.detector.init();
      this.setState('ready');
    } catch (error) {
      throw this.handleError(error, 'INIT_FAILED');
    }
  }

  /**
   * Request camera access and attach the stream to the video element.
   */
  async requestCameraAccess(): Promise<MediaStream> {
    if (this.disposed) {
      throw new ARManagerError('ARManager has been disposed', 'DISPOSED');
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw this.handleError(
        new ARManagerError('Camera API is not available', 'CAMERA_UNAVAILABLE'),
        'CAMERA_UNAVAILABLE'
      );
    }

    if (this.stream) {
      return this.stream;
    }

    try {
      const constraints: MediaStreamConstraints = this.options.constraints ?? {
        video: { facingMode: 'environment' },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.stream = stream;

      const video = this.options.video;
      if (video) {
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        try {
          await video.play();
        } catch {
          // Autoplay may be blocked; the stream is still available.
        }
      }

      return stream;
    } catch (error) {
      const name = (error as { name?: string })?.name;
      const code =
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'CAMERA_PERMISSION_DENIED'
          : name === 'NotFoundError'
            ? 'CAMERA_NOT_FOUND'
            : 'CAMERA_ACCESS_FAILED';
      throw this.handleError(error, code);
    }
  }

  /**
   * Start the AR session: initialize, request camera, and begin detection.
   */
  async start(): Promise<void> {
    if (this.disposed) {
      throw new ARManagerError('ARManager has been disposed', 'DISPOSED');
    }
    if (this.running) {
      return;
    }

    try {
      if (this.state === 'idle' || this.state === 'error') {
        await this.initialize();
      }
      await this.requestCameraAccess();
      this.running = true;
      this.setState('running');
      this.startDetectionLoop();
    } catch (error) {
      this.running = false;
      if (error instanceof ARManagerError) {
        throw error;
      }
      throw this.handleError(error, 'START_FAILED');
    }
  }

  /**
   * Pause detection without releasing the camera.
   */
  pause(): void {
    if (!this.running) {
      return;
    }
    this.running = false;
    this.stopDetectionLoop();
    this.setState('paused');
  }

  /**
   * Resume detection after a pause.
   */
  resume(): void {
    if (this.disposed || this.running) {
      return;
    }
    if (!this.stream) {
      throw this.handleError(
        new ARManagerError('Camera stream is not available', 'NO_STREAM'),
        'NO_STREAM'
      );
    }
    this.running = true;
    this.setState('running');
    this.startDetectionLoop();
  }

  /**
   * Stop the AR session and release the camera stream.
   */
  stop(): void {
    this.running = false;
    this.stopDetectionLoop();
    this.releaseStream();
    this.clearCanvas();
    if (this.state !== 'error') {
      this.setState('stopped');
    }
  }

  /**
   * Run a single detection pass on the current video frame.
   */
  async detectFrame(): Promise<DetectionFrame | null> {
    const video = this.options.video;
    if (!video || !this.detector) {
      return null;
    }

    const width = video.videoWidth || 0;
    const height = video.videoHeight || 0;
    if (width === 0 || height === 0) {
      return null;
    }

    try {
      const objects = await this.detector.detect(video, width, height);
      const frame: DetectionFrame = {
        width,
        height,
        timestamp: Date.now(),
        objects,
      };
      this.lastFrame = frame;
      if (this.options.renderOverlays) {
        this.renderOverlays(frame);
      }
      return frame;
    } catch (error) {
      this.handleError(error, 'DETECTION_FAILED');
      return null;
    }
  }

  /**
   * Render detection overlays onto the configured canvas.
   */
  renderOverlays(frame: DetectionFrame): void {
    const canvas = this.options.canvas;
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    if (canvas.width !== frame.width) {
      canvas.width = frame.width;
    }
    if (canvas.height !== frame.height) {
      canvas.height = frame.height;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const obj of frame.objects) {
      const x = obj.bbox.x * frame.width;
      const y = obj.bbox.y * frame.height;
      const w = obj.bbox.width * frame.width;
      const h = obj.bbox.height * frame.height;

      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      const label = `${obj.label} ${(obj.confidence * 100).toFixed(0)}%`;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.font = '14px sans-serif';
      const textWidth = ctx.measureText(label).width;
      ctx.fillRect(x, Math.max(0, y - 20), textWidth + 8, 20);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, x + 4, Math.max(14, y - 6));
    }
  }

  private clearCanvas(): void {
    const canvas = this.options.canvas;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  private startDetectionLoop(): void {
    this.stopDetectionLoop();
    const interval = Math.max(16, this.options.detectionIntervalMs);
    this.detectionTimer = setInterval(() => {
      if (!this.running) {
        return;
      }
      void this.detectFrame();
    }, interval);
  }

  private stopDetectionLoop(): void {
    if (this.detectionTimer !== null) {
      clearInterval(this.detectionTimer);
      this.detectionTimer = null;
    }
  }

  private releaseStream(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors.
        }
      }
      this.stream = null;
    }

    const video = this.options.video;
    if (video) {
      try {
        video.pause();
      } catch {
        // Ignore pause errors.
      }
      video.srcObject = null;
    }
  }

  /**
   * Dispose the manager and release all resources.
   */
  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.running = false;
    this.stopDetectionLoop();
    this.releaseStream();
    this.clearCanvas();

    if (this.detector) {
      try {
        this.detector.dispose();
      } catch {
        // Ignore detector dispose errors.
      }
      this.detector = null;
    }

    this.lastFrame = null;
    this.disposed = true;
    this.setState('idle');
  }
}

export default ARManager;