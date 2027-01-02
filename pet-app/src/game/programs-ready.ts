import type { WebGLRenderer } from 'three';

/**
 * A view can be disposed while Three is waiting for KHR_parallel_shader_compile.
 * A material may already have lost its currentProgram by the time compileAsync polls it.
 * Watch the renderer's live programs, including all variants of instanced materials,
 * and let callers cancel the wait when the view goes away.
 */
export async function programsReady(renderer: WebGLRenderer, signal: AbortSignal, most = 15000) {
  const deadline = performance.now() + most;
  while (!signal.aborted && performance.now() < deadline) {
    const programs = renderer.info.programs as unknown as { isReady(): boolean }[] | null;
    if (!programs?.some(program => !program.isReady())) break;
    await new Promise(resolve => setTimeout(resolve, 12));
  }
}
