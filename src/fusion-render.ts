import { getAnalyticShape } from './geometry.js';
import type { ShapeField } from './geometry.js';
import { createFusionProgram, createTexture, requireGL } from './gl-resources.js';
import { MAX_FUSION_MEMBERS } from './fusion.js';
import type { FusionMember } from './fusion.js';
import { hexToRgb } from './material.js';
import type { GlassObject } from './engine.js';

const slots = 12;

/** Reuses the same SDFs already cached for ordinary draws. Transform edits only change uniforms. */
export class FusionRenderer {
  readonly program;
  #gl: WebGL2RenderingContext;
  #atlas: WebGLTexture;
  #materialTexture: WebGLTexture;
  #size = 0;
  #atLayer: (ShapeField | undefined)[] = [];
  #boxes = new Float32Array(MAX_FUSION_MEMBERS * 4);
  #transforms = new Float32Array(MAX_FUSION_MEMBERS * 4);
  #shapes = new Float32Array(MAX_FUSION_MEMBERS * 4);
  #fields = new Float32Array(MAX_FUSION_MEMBERS * 4);
  #recoils = new Float32Array(MAX_FUSION_MEMBERS * 2);
  #materials = new Float32Array(MAX_FUSION_MEMBERS * slots * 4);

  constructor(gl: WebGL2RenderingContext) {
    this.#gl = gl;
    this.program = createFusionProgram(gl);
    this.#atlas = requireGL(gl.createTexture(), 'fusion field array');
    this.#materialTexture = createTexture(gl);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, slots, MAX_FUSION_MEMBERS);
  }

  bind(members: FusionMember<GlassObject>[], size: number, animation: number, materialMix: number,
    lookup: (object: GlassObject) => ShapeField, recoil: (object: GlassObject) => number) {
    const gl = this.#gl;
    const u = this.program.loc;
    const fields = members.map(({ object }) => {
      const analytic = getAnalyticShape(object.shape, object.width, object.height);
      return analytic ? { analytic } : { data: lookup(object) };
    });
    const needed = fields.some(field => field.data) ? size : 1;
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.#atlas);
    if (this.#size < needed) {
      gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RG8, needed, needed, MAX_FUSION_MEMBERS, 0, gl.RG, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.#atLayer.length = 0;
      this.#size = needed;
    }
    members.forEach(({ object, radius }, i) => {
      const { analytic, data } = fields[i];
      this.#boxes.set([object.x + object.width / 2, object.y + object.height / 2, object.width, object.height], i * 4);
      this.#transforms.set([Math.cos(object.rotation), Math.sin(object.rotation), analytic?.mode ?? -i - 1, radius], i * 4);
      if (analytic) this.#shapes.set(analytic.params, i * 4);
      if (data) {
        this.#fields.set([data.padding, data.range, data.width, data.height], i * 4);
        if (this.#atLayer[i] !== data) {
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, data.width, data.height, 1, gl.RG, gl.UNSIGNED_BYTE, data.data);
          this.#atLayer[i] = data;
        }
      }
      this.#recoils[i * 2] = recoil(object);
      const m = object.material;
      this.#materials.set([
        m.opacity, m.thickness, m.ior, m.distortion,
        m.refractionWidth, m.curvature, m.edgeRadius, m.edgeProfile,
        m.frost, m.blur, m.roughness, m.absorption,
        ...hexToRgb(m.tint), m.tintStrength,
        m.saturation, m.contrast, m.brightness, m.centerRefraction,
        m.highlight, m.highlightWidth, m.reflection, m.fresnel,
        m.aberration, m.dispersion, m.innerShadow, m.outerShadow,
        m.animationSpeed, m.pointerResponse, m.ripple * animation, m.elastic * animation,
        m.caustics, m.internalReflection, m.edgeRefraction, 0,
        m.dispersionEnabled, m.dispersionWidth, m.dispersionFalloff, m.dispersionMaxShift,
        m.dispersionRed, m.dispersionGreen, m.dispersionBlue, m.dispersionCenter,
        m.dispersionThickness, m.dispersionCurvature, 0, 0,
      ], i * slots * 4);
    });
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.#materialTexture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, slots, members.length, gl.RGBA, gl.FLOAT, this.#materials);
    gl.uniform1i(u.uFusionCount, members.length);
    gl.uniform1f(u.uFusionMix, materialMix);
    gl.uniform4fv(u.uFusionBox, this.#boxes);
    gl.uniform4fv(u.uFusionTransform, this.#transforms);
    gl.uniform4fv(u.uFusionShape, this.#shapes);
    gl.uniform4fv(u.uFusionField, this.#fields);
    gl.uniform2fv(u.uFusionRecoil, this.#recoils);
  }

  dispose() {
    this.#gl.deleteTexture(this.#atlas);
    this.#gl.deleteTexture(this.#materialTexture);
    this.#gl.deleteProgram(this.program.handle);
  }
}
