export type Fit = 'cover' | 'contain' | 'stretch';

export interface MediaBackground {
  kind: 'media';
  element: TexImageSource;
  fit?: Fit;
  dynamic?: boolean;
}

export interface TextureBackground {
  kind: 'texture';
  /** Return an initialized texture from this exact WebGL context. Ownership stays with the caller. */
  getTexture(gl: WebGL2RenderingContext): WebGLTexture | null;
  fit?: Fit;
  /** Source size, required for aspect-ratio handling on foreign textures. */
  width?: number;
  height?: number;
  /** Enables top-left UV convention for data uploaded with the origin on top. */
  flipY?: boolean;
  dynamic?: boolean;
}

export type BackgroundSource = MediaBackground | TextureBackground;

export function mediaBackground(element: TexImageSource, options: { fit?: Fit; dynamic?: boolean } = {}): MediaBackground {
  return { kind: 'media', element, ...options };
}

export function textureBackground(
  getTexture: TextureBackground['getTexture'],
  options: Omit<TextureBackground, 'kind' | 'getTexture'> = {},
): TextureBackground {
  return { kind: 'texture', getTexture, ...options };
}

export async function imageBackground(
  url: string,
  { fit = 'cover', crossOrigin = 'anonymous', signal }: {
    fit?: Fit; crossOrigin?: 'anonymous' | 'use-credentials' | null; signal?: AbortSignal;
  } = {},
): Promise<MediaBackground> {
  signal?.throwIfAborted();
  const image = new Image();
  if (crossOrigin !== null) image.crossOrigin = crossOrigin;
  image.src = url;
  const abort = () => image.removeAttribute('src');
  signal?.addEventListener('abort', abort, { once: true });
  try {
    await image.decode();
    return mediaBackground(image, { fit, dynamic: false });
  } catch (error) {
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}

export function videoBackground(video: HTMLVideoElement, fit: Fit = 'cover'): MediaBackground {
  return mediaBackground(video, { fit, dynamic: true });
}

export type RasterizeLayer = (element: Element) => TexImageSource | Promise<TexImageSource>;

/** Bridges a layer the application can render. Arbitrary DOM pixels are unavailable to JS. */
export async function domBackground(
  element: Element, { rasterize, fit = 'cover', dynamic = false }: {
    rasterize?: RasterizeLayer; fit?: Fit; dynamic?: boolean;
  } = {},
): Promise<MediaBackground> {
  const view = element.ownerDocument.defaultView;
  if (view && element instanceof view.HTMLVideoElement) return videoBackground(element, fit);
  if (view && (element instanceof view.HTMLCanvasElement || element instanceof view.HTMLImageElement)) {
    return mediaBackground(element, { fit, dynamic });
  }
  if (rasterize) return mediaBackground(await rasterize(element), { fit, dynamic });
  if (view && element instanceof view.SVGSVGElement) {
    const inline = element.cloneNode(true) as SVGSVGElement;
    if (!inline.hasAttribute('xmlns')) inline.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const xml = new XMLSerializer().serializeToString(inline);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      return await imageBackground(url, { fit, crossOrigin: null });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  throw new TypeError('This DOM layer needs an application-supplied rasterize callback.');
}

/** Must be called from a user gesture on a secure origin. The caller owns the returned capture. */
export async function captureDisplay(
  options: DisplayMediaStreamOptions = { video: true, audio: false },
): Promise<{ source: MediaBackground; stream: MediaStream; stop(): void }> {
  if (!navigator.mediaDevices?.getDisplayMedia) {
    throw new Error('Display capture is unavailable in this browser or origin.');
  }
  const stream = await navigator.mediaDevices.getDisplayMedia(options);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  const stop = () => {
    for (const track of stream.getTracks()) track.stop();
    video.pause();
    video.srcObject = null;
  };
  try {
    await video.play();
    return { source: videoBackground(video), stream, stop };
  } catch (error) {
    stop();
    throw error;
  }
}
