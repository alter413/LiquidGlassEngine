import { backgroundFragment, fullscreenVertex, glassFragment } from './shaders.js';

export interface Program {
  handle: WebGLProgram;
  loc: Record<string, WebGLUniformLocation>;
}

export interface RenderTarget {
  frame: WebGLFramebuffer;
  image: WebGLTexture;
}

export interface TextureResources {
  background: Program;
  glass: Program;
  vao: WebGLVertexArrayObject;
  media: WebGLTexture;
  empty: WebGLTexture;
}

export function requireGL<T>(value: T | null, label: string): T {
  if (!value) throw new Error('Liquid Glass: unable to allocate ' + label);
  return value;
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = requireGL(gl.createShader(type), 'shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const error = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('Liquid Glass shader: ' + error);
  }
  return shader;
}

function link(gl: WebGL2RenderingContext, fragmentSource: string): Program {
  const vertex = compile(gl, gl.VERTEX_SHADER, fullscreenVertex);
  const handle = requireGL(gl.createProgram(), 'program');
  let fragment: WebGLShader | undefined;
  try {
    fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
    gl.attachShader(handle, vertex);
    gl.attachShader(handle, fragment);
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      throw new Error('Liquid Glass program: ' + gl.getProgramInfoLog(handle));
    }
    const loc: Record<string, WebGLUniformLocation> = {};
    const count: number = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS);
    for (let index = 0; index < count; index++) {
      const uniform = gl.getActiveUniform(handle, index);
      if (uniform) {
        const name = uniform.name.replace(/\[0\]$/, '');
        const location = gl.getUniformLocation(handle, uniform.name);
        if (location) loc[name] = location;
      }
    }
    return { handle, loc };
  } catch (error) {
    gl.deleteProgram(handle);
    throw error;
  } finally {
    gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
  }
}

export function createTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = requireGL(gl.createTexture(), 'texture');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

export function createTarget(gl: WebGL2RenderingContext, width: number, height: number): RenderTarget {
  const frame = requireGL(gl.createFramebuffer(), 'framebuffer');
  let image: WebGLTexture | undefined;
  try {
    image = createTexture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('Liquid Glass framebuffer incomplete at ' + width + ' × ' + height);
    }
    return { frame, image };
  } catch (error) {
    gl.deleteFramebuffer(frame);
    if (image) gl.deleteTexture(image);
    throw error;
  }
}

export function createResources(gl: WebGL2RenderingContext): TextureResources {
  const background = link(gl, backgroundFragment);
  let glass: Program | undefined;
  let vao: WebGLVertexArrayObject | undefined;
  let media: WebGLTexture | undefined;
  let empty: WebGLTexture | undefined;
  try {
    glass = link(gl, glassFragment);
    vao = requireGL(gl.createVertexArray(), 'vertex array');
    media = createTexture(gl);
    empty = createTexture(gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array([255, 255]));
    gl.useProgram(background.handle);
    gl.uniform1i(background.loc.uMedia, 0);
    gl.useProgram(glass.handle);
    gl.uniform1i(glass.loc.uScene, 0);
    gl.uniform1i(glass.loc.uField, 1);
    gl.uniform1i(glass.loc.uMorphField, 2);
    gl.useProgram(null);
    return { background, glass, vao, media, empty };
  } catch (error) {
    gl.deleteProgram(background.handle);
    if (glass) gl.deleteProgram(glass.handle);
    if (vao) gl.deleteVertexArray(vao);
    if (media) gl.deleteTexture(media);
    if (empty) gl.deleteTexture(empty);
    throw error;
  }
}

export function createFusionProgram(gl: WebGL2RenderingContext): Program {
  const program = link(gl, glassFragment.replace('#version 300 es', '#version 300 es\n#define LIQUID_FUSION'));
  gl.useProgram(program.handle);
  gl.uniform1i(program.loc.uScene, 0);
  gl.uniform1i(program.loc.uFusionAtlas, 3);
  gl.uniform1i(program.loc.uFusionMaterials, 4);
  return program;
}
