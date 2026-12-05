export const fullscreenVertex = /* glsl */ `#version 300 es
precision highp float;
out vec2 vUV;

void main() {
  vec2 position = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUV = position;
  gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const backgroundFragment = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;
uniform sampler2D uMedia;
uniform vec2 uFit;
uniform bool uFlip;

void main() {
  vec2 uv = (vUV - 0.5) * uFit + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) {
    outColor = vec4(0.0);
  } else {
    outColor = texture(uMedia, vec2(uv.x, uFlip ? 1.0 - uv.y : uv.y));
  }
}
`;

import { MAX_FUSION_MEMBERS } from './fusion.js';

export const glassFragment = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV;
out vec4 outColor;

uniform sampler2D uScene;
uniform sampler2D uField;
uniform sampler2D uMorphField;
uniform vec2 uViewport;
uniform vec2 uCenter;
uniform vec2 uSize;
uniform vec2 uRotation;
uniform int uShape;
uniform vec4 uShapeParams;
uniform vec2 uFieldSpec;
uniform int uMorphShape;
uniform vec4 uMorphParams;
uniform vec2 uMorphSpec;
uniform float uMorphProgress;
uniform int uQuality;
uniform float uMipScale;
uniform float uTime;
uniform vec3 uPointer;
uniform int uLightCount;
uniform vec4 uLights[4];
uniform vec4 uLightColors[4];

// Main optical parameters, in CSS pixels and unitless coefficients.
uniform vec4 uTransmission; // opacity, thickness, IOR, displacement
uniform vec4 uProfile;      // edge width, curvature, edge radius, edge profile
uniform vec4 uFinish;       // frost, blur, roughness, absorption
uniform vec4 uColor;        // RGB tint and tint strength
uniform vec4 uColorGrade;   // saturation, contrast, brightness, center refraction
uniform vec4 uLighting;     // highlights, highlight width, reflections, Fresnel
uniform vec4 uEffects;      // chromatic aberration, dispersion, inner shadow, outer shadow
uniform vec4 uMotion;       // animation speed, cursor response, ripple, elastic deformation
uniform vec3 uExtra;        // caustics, internal reflections, edge refraction
uniform vec4 uSpectrumA;    // enable, width, falloff, maximum offset
uniform vec4 uSpectrumB;    // RGB offsets, center contribution
uniform vec2 uSpectrumC;    // thickness and curvature influence
uniform float uRecoil;

#ifdef LIQUID_FUSION
const int memberLimit = ${MAX_FUSION_MEMBERS};
uniform int uFusionCount;
uniform vec4 uFusionBox[memberLimit];      // world center, full size
uniform vec4 uFusionTransform[memberLimit]; // cos, sin, analytic mode or negative layer, blend radius
uniform vec4 uFusionShape[memberLimit];
uniform vec4 uFusionField[memberLimit];    // padding, range, active texture width and height
uniform vec2 uFusionRecoil[memberLimit];   // signed contact offset, spare
uniform highp sampler2DArray uFusionAtlas;
uniform highp sampler2D uFusionMaterials;
uniform float uFusionMix;
#endif

const vec3 luminance = vec3(0.2126, 0.7152, 0.0722);

vec2 toLocal(vec2 p) {
  return vec2(p.x * uRotation.x + p.y * uRotation.y,
              p.y * uRotation.x - p.x * uRotation.y);
}

vec2 toScene(vec2 p) {
  return vec2(p.x * uRotation.x - p.y * uRotation.y,
              p.x * uRotation.y + p.y * uRotation.x);
}

float roundedRectangle(vec2 p, vec2 halfSize, vec4 radii) {
  vec2 adjacent = p.y < 0.0 ? radii.xy : radii.wz;
  float radius = p.x < 0.0 ? adjacent.x : adjacent.y;
  vec2 q = abs(p) - halfSize + radius;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float analyticDistance(vec2 local, vec2 halfSize, int mode, vec4 params) {
  if (mode == 1) return roundedRectangle(local, halfSize, params);
  if (mode == 2) {
    vec2 p = abs(local);
    vec2 radii = max(params.xy, vec2(0.001));
    float inner = -min(radii.x, radii.y);
    float k0 = length(p / radii);
    float k1 = length(p / (radii * radii));
    return k0 < 0.001 ? inner : max(inner, k0 * (k0 - 1.0) / max(k1, 0.00001));
  }
  if (mode == 4) {
    vec2 p = max(abs(local / halfSize), vec2(0.00001));
    float exponent = params.x;
    float implicitValue = pow(p.x, exponent) + pow(p.y, exponent) - 1.0;
    vec2 implicitGradient = exponent * pow(p, vec2(exponent - 1.0)) / halfSize;
    return max(implicitValue / max(length(implicitGradient), 0.00001), -min(halfSize.x, halfSize.y));
  }
  return 0.0;
}

float metricDistance(vec2 local, int mode, vec4 params, vec2 spec, sampler2D field) {
  vec2 halfSize = uSize * 0.5;
  if (mode > 0) return analyticDistance(local, halfSize, mode, params);
  float padding = spec.x;
  vec2 domain = halfSize + padding;
  vec2 clamped = clamp(local, -domain, domain);
  vec2 uv = (clamped / domain) * 0.5 + 0.5;
  vec2 encoded = texture(field, uv).rg;
  float decoded = (dot(encoded, vec2(256.0, 1.0)) / 257.0 * 2.0 - 1.0) * spec.y;
  return decoded + length(local - clamped);
}

#ifdef LIQUID_FUSION
float memberDistance(int index, vec2 world) {
  vec4 box = uFusionBox[index];
  vec4 transform = uFusionTransform[index];
  vec2 q = world - box.xy;
  vec2 local = vec2(q.x * transform.x + q.y * transform.y, q.y * transform.x - q.x * transform.y);
  float d;
  if (transform.z > 0.0) {
    d = analyticDistance(local, box.zw * 0.5, int(transform.z), uFusionShape[index]);
  } else {
    vec4 spec = uFusionField[index];
    vec2 domain = box.zw * 0.5 + spec.x;
    vec2 clamped = clamp(local, -domain, domain);
    vec2 atlasSize = vec2(textureSize(uFusionAtlas, 0).xy);
    vec2 halfTexel = 0.5 / spec.zw;
    vec2 uv = clamp((clamped / domain) * 0.5 + 0.5, halfTexel, 1.0 - halfTexel);
    uv *= spec.zw / atlasSize;
    vec2 encoded = texture(uFusionAtlas, vec3(uv, -transform.z - 1.0)).rg;
    d = (dot(encoded, vec2(256.0, 1.0)) / 257.0 * 2.0 - 1.0) * spec.y + length(local - clamped);
  }
  return d - uFusionRecoil[index].x;
}

float fusedDistance(vec2 world, bool detail, out float weights[memberLimit]) {
  float d = memberDistance(0, world);
  float reach = uFusionTransform[0].w;
  if (detail) {
    for (int i = 0; i < memberLimit; ++i) weights[i] = i == 0 ? 1.0 : 0.0;
  }
  for (int i = 1; i < memberLimit; ++i) {
    if (i >= uFusionCount) break;
    float other = memberDistance(i, world);
    float nextReach = uFusionTransform[i].w;
    float k = max(0.001, min(reach, nextReach));
    float h = clamp(0.5 + 0.5 * (other - d) / k, 0.0, 1.0);
    d = mix(other, d, h) - k * h * (1.0 - h);
    reach = mix(nextReach, reach, h);
    if (detail) {
      for (int j = 0; j < i; ++j) weights[j] *= h;
      weights[i] = 1.0 - h;
    }
  }
  return d;
}
#endif

float shapeDistance(vec2 local) {
#ifdef LIQUID_FUSION
  float unusedWeights[memberLimit];
  return fusedDistance(local + uCenter, false, unusedWeights);
#else
  float start = metricDistance(local, uShape, uShapeParams, uFieldSpec, uField);
  if (uMorphProgress < 0.0) return start - uRecoil;
  float end = metricDistance(local, uMorphShape, uMorphParams, uMorphSpec, uMorphField);
  return mix(start, end, uMorphProgress) - uRecoil;
#endif
}

vec2 sceneUV(vec2 pixel) {
  return vec2(pixel.x / uViewport.x, 1.0 - pixel.y / uViewport.y);
}

vec4 backdrop(vec2 pixel) {
  return textureLod(uScene, sceneUV(pixel), 0.0);
}

vec4 blurredBackdrop(vec2 pixel, float radius) {
  vec4 c = backdrop(pixel);
  if (radius < 0.23) return c;
  if (uMipScale > 0.0 && radius > 2.6) {
    // Mip prefilter smooths high-contrast detail between the individual taps.
    float level = max(0.0, log2(radius * uMipScale * 0.36));
    vec2 spread = vec2(0.49, 0.20) * radius;
    vec2 turn = vec2(-spread.y, spread.x);
    vec4 filtered = textureLod(uScene, sceneUV(pixel), level + 0.28);
    filtered = filtered * 2.0
       + textureLod(uScene, sceneUV(pixel + spread), level)
       + textureLod(uScene, sceneUV(pixel - spread), level)
       + textureLod(uScene, sceneUV(pixel + turn), level)
       + textureLod(uScene, sceneUV(pixel - turn), level);
    return filtered / 6.0;
  }
  const vec2 a = vec2(0.92388, 0.38268);
  const vec2 b = vec2(-0.38268, 0.92388);
  vec4 four = backdrop(pixel + a * radius) + backdrop(pixel - a * radius)
            + backdrop(pixel + b * radius) + backdrop(pixel - b * radius);
  if (uQuality == 0) return (c * 2.0 + four) / 6.0;
  vec4 inner = backdrop(pixel + vec2(0.54, 0.01) * radius)
             + backdrop(pixel + vec2(-0.04, 0.50) * radius)
             + backdrop(pixel + vec2(-0.50, -0.02) * radius)
             + backdrop(pixel + vec2(0.01, -0.54) * radius);
  if (uQuality < 2) return (c * 3.0 + four * 0.75 + inner * 1.25) / 11.0;
  vec4 outer = backdrop(pixel + vec2(0.27, 1.55) * radius)
             + backdrop(pixel + vec2(-1.55, 0.27) * radius)
             + backdrop(pixel + vec2(-0.27, -1.55) * radius)
             + backdrop(pixel + vec2(1.55, -0.27) * radius);
  vec4 sum = c * 3.0 + four * 0.9 + inner * 1.3 + outer * 0.5;
  if (uQuality == 2) return sum / 13.8;
  vec4 middle = backdrop(pixel + vec2(0.65, 0.65) * radius)
              + backdrop(pixel + vec2(-0.65, 0.65) * radius)
              + backdrop(pixel + vec2(-0.65, -0.65) * radius)
              + backdrop(pixel + vec2(0.65, -0.65) * radius);
  return (sum + middle * 0.7) / 16.6;
}

float noise(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec3 toLinear(vec3 rgb) {
  return pow(max(rgb, 0.0), vec3(2.2));
}

vec3 toDisplay(vec3 rgb) {
  return pow(max(rgb, 0.0), vec3(1.0 / 2.2));
}

vec4 over(vec4 layer, vec4 base) {
  float alpha = layer.a + base.a * (1.0 - layer.a);
  vec3 rgb = layer.rgb * layer.a + base.rgb * base.a * (1.0 - layer.a);
  return vec4(rgb / max(alpha, 0.00001), alpha);
}

vec2 spectralOffset(vec3 normal, float ior, float channel, float dispersion, float baseAberration,
                    float travel, float distortion, vec2 baseline, float band, float limit) {
  float wavelengthIOR = clamp(ior + channel * dispersion * 0.23, 1.0, 2.7);
  vec3 ray = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / wavelengthIOR);
  vec2 direction = normalize(baseline + vec2(1e-8));
  vec2 difference = (ray.xy / max(-ray.z, 0.18) - baseline) * travel * distortion * 2.8;
  vec2 offset = (difference + direction * baseAberration * channel) * band;
  return offset * min(1.0, limit / max(length(offset), 0.00001));
}

void main() {
  vec2 pixel = vec2(vUV.x, 1.0 - vUV.y) * uViewport;
  vec2 local = toLocal(pixel - uCenter);
  vec2 lens = local / max(uSize * 0.5, vec2(1.0));
  vec2 pointerDelta = local - toLocal(uPointer.xy - uCenter);
  float pointerRadius = max(18.0, min(uSize.x, uSize.y) * 0.37);
  float pointerNear = exp(-dot(pointerDelta, pointerDelta) / (pointerRadius * pointerRadius)) * uPointer.z;
  if (uMotion.w > 0.0 && uMotion.y > 0.0) {
    local += pointerDelta * (uMotion.w * uMotion.y * pointerNear * -0.21);
  }
  float distance = shapeDistance(local);
  float halfPixel = max(0.42, fwidth(distance) * 0.60);
  float coverage = 1.0 - smoothstep(-halfPixel, halfPixel, distance);
  vec4 surface[12] = vec4[12](uTransmission, uProfile, uFinish, uColor, uColorGrade, uLighting,
                              uEffects, uMotion, vec4(uExtra, 0.0), uSpectrumA, uSpectrumB, vec4(uSpectrumC, 0.0, 0.0));
  vec2 lensLocal = local;
  vec2 lensSize = uSize;
#ifdef LIQUID_FUSION
  float weights[memberLimit];
  vec2 world = local + uCenter;
  fusedDistance(world, true, weights);
  vec4 surfaceMix[12];
  for (int slot = 0; slot < 12; ++slot) surfaceMix[slot] = vec4(0.0);
  lensLocal = vec2(0.0);
  lensSize = vec2(0.0);
  for (int i = 0; i < memberLimit; ++i) {
    if (i >= uFusionCount) break;
    float weight = weights[i];
    if (weight <= 0.0) continue;
    vec4 box = uFusionBox[i];
    lensLocal += (world - box.xy) * weight;
    lensSize += box.zw * weight;
    if (uFusionMix > 0.0) {
      for (int slot = 0; slot < 12; ++slot) {
        surfaceMix[slot] += texelFetch(uFusionMaterials, ivec2(slot, i), 0) * weight;
      }
    }
  }
  for (int slot = 0; slot < 12; ++slot) surface[slot] = mix(surface[slot], surfaceMix[slot], uFusionMix);
  lens = lensLocal / max(lensSize * 0.5, vec2(1.0));
#endif
  vec4 base = textureLod(uScene, vUV, 0.0);
  float thickness = surface[0].y;
  float opacity = surface[0].x;
  float shadowStrength = surface[6].w;
  float shadowSize = 3.0 + sqrt(thickness) * 1.67;
  if (shadowStrength > 0.0 && distance < shadowSize * 3.8) {
    vec2 offset = toLocal(vec2(shadowSize * 0.19, shadowSize * 0.50));
    float shadowDistance = max(shapeDistance(local - offset) + shadowSize * 0.18, 0.0);
    float shadow = exp(-shadowDistance * shadowDistance / (shadowSize * shadowSize * 0.92));
    base = over(vec4(0.018, 0.027, 0.046, shadow * shadowStrength * opacity * 0.43 * (1.0 - coverage)), base);
  }
  if (surface[8].x > 0.0 && distance > 0.0 && distance < 15.0 && surface[0].w > 0.0) {
    float offset = 2.4 + thickness * 0.041;
    float band = exp(-pow((distance - offset) / (1.7 + thickness * 0.042), 2.0));
    vec3 caustic = max(backdrop(pixel + vec2(0.5, -offset)).rgb - 0.32, vec3(0.0));
    base = over(vec4(mix(caustic, vec3(0.86, 0.95, 1.0), 0.42), band * surface[8].x * opacity * 0.16), base);
  }
  if (coverage <= 0.0 || opacity <= 0.0) {
    outColor = base;
    return;
  }

  float depth = max(-distance, 0.0);
  float width = min(surface[1].x + surface[1].z * 0.40, min(lensSize.x, lensSize.y) * 0.46);
  width = max(width, 0.45);
  vec2 outward = vec2(0.0);
  float normalWeight = 1.0;
  if (depth < width || surface[8].x > 0.0) {
    const float gradientStep = 0.8;
    vec2 gradient = vec2(shapeDistance(local + vec2(gradientStep, 0.0)) - shapeDistance(local - vec2(gradientStep, 0.0)),
                         shapeDistance(local + vec2(0.0, gradientStep)) - shapeDistance(local - vec2(0.0, gradientStep)));
    float slope = length(gradient);
    outward = gradient / max(slope, 0.001);
#ifdef LIQUID_FUSION
    // At a smooth union's medial saddle the field gradient cancels. Avoid
    // magnifying the tiny residual into an internal optical edge.
    float fieldSlope = slope / (2.0 * gradientStep);
    depth /= clamp(fieldSlope, 0.42, 1.0);
    normalWeight = smoothstep(0.12, 0.78, fieldSlope);
#endif
  }
  float x = clamp(depth / width, 0.0, 1.0);
  float bevelMask = (1.0 - smoothstep(0.47, 1.0, x)) * normalWeight;
  float edgeProfile = max(0.3, surface[1].w);
  float arch = pow(1.0 - x, edgeProfile);
  float roundSlope = arch / sqrt(max(1.0 - arch * arch, 0.035));
  float rimSlope = roundSlope * min(1.05, 0.32 + thickness * 0.028) * bevelMask;

  float phase = uTime * surface[7].x;
  vec2 liquid = vec2(0.0);
  if (surface[7].z > 0.0) {
    liquid = vec2(sin(local.y * 0.072 + phase * 1.9),
                  cos(local.x * 0.051 - phase * 1.6)) * surface[7].z * 0.095;
  }
  vec2 micro = vec2(0.0);
  float roughness = surface[2].z;
  if (roughness > 0.0) {
    vec2 grain = floor(local * 1.43);
    micro = (vec2(noise(grain), noise(grain + 13.0)) - 0.5) * roughness * 0.17;
  }
  float curvature = surface[1].y;
  vec2 centerTilt = lens * curvature * (0.32 + surface[4].w * 0.27) * (1.0 - bevelMask * 0.62);
  vec2 edgeTilt = outward * rimSlope;
  vec2 normalTilt = edgeTilt + centerTilt + liquid + micro;
  vec3 normal = normalize(vec3(toScene(normalTilt), 1.0));
  vec3 opticalNormal = normalize(vec3(edgeTilt * surface[8].z + centerTilt * surface[4].w + liquid + micro, 1.0));
  float ior = max(surface[0].z, 1.0);
  vec3 ray = refract(vec3(0.0, 0.0, -1.0), opticalNormal, 1.0 / ior);
  float travel = thickness * (0.54 + 0.46 * smoothstep(0.0, 0.87, x));
  vec2 displacement = ray.xy / max(-ray.z, 0.18) * travel * surface[0].w * 2.8;
  vec2 lensDisplacement = lensLocal * (-0.19 * curvature * (ior - 1.0) * surface[4].w * surface[0].w);
  lensDisplacement *= 1.0 - bevelMask * 0.63;
  vec2 sceneDisplacement = toScene(displacement + lensDisplacement);
  vec2 refractedPixel = pixel + sceneDisplacement;

  float frost = surface[2].x;
  float blur = surface[2].y;
  float blurRadius = (blur + frost * (2.5 + thickness * 0.12) + roughness * 1.1) * (1.0 - 0.19 * bevelMask);
  vec4 transmission = blurredBackdrop(refractedPixel, blurRadius);
  if (uQuality >= 2 && blurRadius < 1.25 && bevelMask > 0.0) {
    // Limit minification aliasing where the curved ray field compresses the scene.
    vec2 rayDX = dFdx(refractedPixel);
    vec2 rayDY = dFdy(refractedPixel);
    float footprint = max(length(rayDX), length(rayDY));
    if (footprint > 2.1) {
      vec2 spread = (length(rayDX) > length(rayDY) ? rayDX : rayDY) * 0.29;
      spread *= min(1.0, 5.0 / footprint);
      vec4 pair = (backdrop(refractedPixel + spread) + backdrop(refractedPixel - spread)) * 0.5;
      transmission = mix(transmission, pair, smoothstep(2.1, 5.0, footprint) * 0.66);
    }
  }
  float edgeBand = pow(1.0 - smoothstep(0.0, surface[9].y, depth), surface[9].z);
  float spectralBand = (edgeBand * normalWeight * (1.0 - surface[10].w) + surface[10].w) * surface[9].x;
  if (spectralBand > 0.0001 && surface[9].w > 0.0 && thickness > 0.0 && ior > 1.0
      && surface[0].w > 0.0 && (surface[6].x + surface[6].y) > 0.0) {
    vec2 baseline = ray.xy / max(-ray.z, 0.18);
    float travelFactor = mix(25.0, travel, surface[11].x);
    float curvatureFactor = mix(1.0, 0.72 + 0.66 * abs(curvature), surface[11].y);
    float incidence = smoothstep(0.001, 0.22, length(opticalNormal.xy));
    float band = spectralBand * curvatureFactor * incidence;
    float aberration = surface[6].x * mix(1.0, travel / 25.0, surface[11].x);
    vec3 split = transmission.rgb;
    for (int channel = 0; channel < 3; channel++) {
      if (abs(surface[10][channel]) < 0.0001) continue;
      vec2 offset = spectralOffset(opticalNormal, ior, surface[10][channel], surface[6].y,
                                  aberration, travelFactor, surface[0].w, baseline, band, surface[9].w);
      if (length(offset) < 0.0001) continue;
      vec2 sampleUV = sceneUV(refractedPixel + toScene(offset));
      float lod = uMipScale > 0.0 ? max(0.0, log2(max(1.0, blurRadius * uMipScale * 0.38))) : 0.0;
      float component = textureLod(uScene, sampleUV, lod)[channel];
      split[channel] = mix(transmission.rgb[channel], component, 1.0 / (1.0 + blurRadius * 0.32));
    }
    transmission.rgb = split;
  }

  vec3 tint = surface[3].rgb;
  vec3 lightThroughGlass = toLinear(transmission.rgb);
  vec3 absorption = mix(vec3(0.72), vec3(1.0) - toLinear(tint) * 0.84, surface[3].a);
  lightThroughGlass *= exp(-absorption * travel * surface[2].w * 0.048 / max(-ray.z, 0.23));
  vec3 color = toDisplay(lightThroughGlass);
  float gray = dot(color, luminance);
  color = mix(vec3(gray), color, surface[4].x * (1.0 - frost * 0.16));
  color = (color - 0.5) * surface[4].y + 0.5;
  color *= surface[4].z;
  color = mix(color, color * mix(vec3(0.44), tint, 0.68) + tint * 0.09, surface[3].a);
  color = mix(color, vec3(dot(color, luminance) * 0.55 + 0.37), frost * 0.17);

  float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0);
  float fresnel = f0 + (1.0 - f0) * pow(1.0 - normal.z, 5.0);
  float lineWidth = mix(0.46, 2.20, surface[5].y);
  float silk = exp(-depth / (lineWidth * 0.55 + 0.16));
  float innerLip = exp(-pow((depth - (1.0 + surface[1].z * 0.16)) / (lineWidth * 1.06 + 0.36), 2.0));
  float reflectedBand = exp(-pow((depth - (2.7 + min(width, 36.0) * 0.17)) / (1.2 + surface[5].y * 3.7), 2.0));
  vec2 worldOutward = toScene(outward);
  vec3 reflectedLights = vec3(0.0);
  float shade = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= uLightCount) break;
    vec4 source = uLights[i];
    vec4 lamp = uLightColors[i];
    vec2 delta = source.xy * uViewport - pixel;
    vec2 beam = source.w < 0.0 ? source.xy : delta / max(min(uViewport.x, uViewport.y), 1.0);
    vec3 l = normalize(vec3(beam, source.z));
    if (i == 0 && uPointer.z > 0.001 && surface[7].y > 0.0) {
      vec3 cursorLight = normalize(vec3((uPointer.xy - pixel) / 160.0, source.z));
      l = normalize(mix(l, cursorLight, min(0.9, surface[7].y * uPointer.z)));
    }
    vec3 h = normalize(l + vec3(0.0, 0.0, 1.0));
    float facing = dot(worldOutward, normalize(l.xy + vec2(0.0001)));
    float sharpness = mix(132.0, 11.0, clamp(lamp.w + roughness * 0.29, 0.0, 1.0));
    float specular = pow(max(dot(normal, h), 0.0), sharpness);
    float direction = pow(max(facing, 0.0), 1.48);
    float softDirection = max(facing * 0.5 + 0.5, 0.0);
    float coreGlint = specular * (0.025 + bevelMask * 0.49) * (0.23 + softDirection * 0.77);
    vec2 tangent = vec2(-outward.y, outward.x);
    float lateral = dot(lens, tangent);
    float window = exp(-pow(lateral / (0.32 + lamp.w * 0.72), 2.0));
    float shoulder = direction * (silk * (0.63 + window * 0.32)
                     + innerLip * (0.13 + window * 0.20)
                     + reflectedBand * window * (0.13 + lamp.w * 0.18));
    reflectedLights += lamp.rgb * abs(source.w) * (coreGlint + shoulder);
    shade += max(-facing, 0.0) * abs(source.w) * bevelMask;
  }

  float perimeter = silk * (0.24 + fresnel * 1.20) + innerLip * (0.065 + fresnel * 0.20);
  vec3 environment = mix(vec3(0.45, 0.58, 0.73), vec3(1.0, 0.99, 0.94), normal.z);
  vec3 reflection = environment * (perimeter * (surface[5].z * 0.69 + surface[5].w * 0.60)
                  + fresnel * surface[5].w * bevelMask * 0.08)
                  + reflectedLights * (surface[5].x * 0.61);
  float internal = surface[8].y * bevelMask * (0.15 + fresnel * 0.17);
  if (internal > 0.002) {
    vec3 reflected = backdrop(refractedPixel - sceneDisplacement * 0.59 + worldOutward * thickness * 0.38).rgb;
    float internalBand = exp(-pow((x - 0.43) / 0.22, 2.0));
    color = mix(color, reflected, internal * (0.25 + internalBand * 0.75));
  }
  float occlusion = surface[6].z * (0.06 + min(shade, 2.0) * 0.17)
                    * (1.0 - smoothstep(0.12, 0.91, x));
  color *= 1.0 - occlusion;

  if (surface[8].x > 0.0 && surface[0].w > 0.0) {
    float causticBand = exp(-pow((depth - min(width * 0.64, 15.0)) / (1.3 + width * 0.11), 2.0));
    vec3 causticColor = max(transmission.rgb - 0.27, vec3(0.0));
    reflection += causticColor * causticBand * surface[8].x * (0.23 + 0.50 * abs(worldOutward.y));
  }
  color += reflection * (1.0 - clamp(color, vec3(0.0), vec3(0.94)) * 0.54);

  float materialAlpha = max(transmission.a, clamp(surface[3].a * 0.47 + frost * 0.21
                            + length(reflection) * 0.52, 0.0, 0.91));
  outColor = over(vec4(clamp(color, 0.0, 1.0), materialAlpha * coverage * opacity), base);
}
`;
