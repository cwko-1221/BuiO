import type { WebGLRenderer, WebGLRendererParameters } from 'three';

export class PetWebGLUnavailableError extends Error {
  constructor() { super('Could not initialize WebGL 2'); }
}

export function createPetWebGLRenderer(
  Renderer: typeof WebGLRenderer,
  settings: Pick<WebGLRendererParameters, 'alpha' | 'antialias' | 'powerPreference' | 'stencil'>,
) {
  const fallback: typeof settings = {
    ...settings,
    antialias: false,
    powerPreference: settings.powerPreference === 'default' && !settings.antialias ? 'low-power' : 'default',
  };
  // Some old tablets only give the power-saving kind.
  const attempts = [settings, fallback, ...(fallback.powerPreference === 'low-power' ? [] : [{ ...fallback, powerPreference: 'low-power' as const }])];
  for (const options of attempts) {
    const canvas = document.createElement('canvas');
    let context: WebGL2RenderingContext | null;
    try {
      context = canvas.getContext('webgl2', { ...options, stencil: !!options.stencil });
    } catch {
      continue;
    }
    if (!context || context.isContextLost() || !context.getContextAttributes()) continue;
    try {
      return new Renderer({ canvas, context, stencil: !!options.stencil });
    } catch (error) {
      context.getExtension('WEBGL_lose_context')?.loseContext();
      console.warn('[pet] WebGL 2 renderer initialization failed', error);
    }
  }
  throw new PetWebGLUnavailableError();
}
