// Physically-based atmospheric rendering & post-processing pipeline for Hanoi:
// - @takram/three-atmosphere (Bruneton precomputed Rayleigh+Mie sky & aerial perspective)
// - @takram/three-clouds (3D raymarched volumetric clouds, Beer shadow maps & light shafts)
// - n8ao (N8AOPostPass real-time denoised screen-space ambient occlusion)
// - View-space Screen-Space Reflections (SSR) for wet Hanoi streets & lakeside reflections
// - postprocessing EffectComposer (HalfFloat HDR -> Bloom -> AgX Filmic Tone Mapping -> SMAA)
import * as T from 'three';
import {
  BlendFunction,
  BloomEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import {
  AerialPerspectiveEffect,
  AtmosphereParameters,
  PrecomputedTexturesGenerator,
} from '@takram/three-atmosphere';
import {
  CloudsEffect,
  CloudShape,
  CloudShapeDetail,
  LocalWeather,
  Turbulence,
} from '@takram/three-clouds';
import { Ellipsoid, Geodetic, radians } from '@takram/three-geospatial';
import { N8AOPostPass } from 'n8ao';

// Exact Hanoi Hoàn Kiếm Lake geodetic anchor (21.0285°N, 105.853°E, 12m altitude).
// World axes in this game: +X = East, +Y = Up, +Z = South (-Z = North).
const HANOI_LON_DEG = 105.853;
const HANOI_LAT_DEG = 21.0285;
const HANOI_ALT_M = 12;

function buildHanoiWorldToECEF() {
  const hanoiECEF = new Geodetic(
    radians(HANOI_LON_DEG),
    radians(HANOI_LAT_DEG),
    HANOI_ALT_M,
  ).toECEF();
  // Map Three.js (East=+X, Up=+Y, South=+Z) -> ENU (East, North, Up)
  const worldToENU = new T.Matrix4().set(
    1, 0,  0, 0,
    0, 0, -1, 0,
    0, 1,  0, 0,
    0, 0,  0, 1,
  );
  return Ellipsoid.WGS84.getEastNorthUpFrame(hanoiECEF).multiply(worldToENU);
}

// Local deterministic 128x128x64 spatio-temporal noise texture matching Takram's
// STBN format (RedFormat, UnsignedByteType) so clouds & shadows run 100% offline.
function createLocalSTBN() {
  const W = 128, H = 128, D = 64;
  const data = new Uint8Array(W * H * D);
  const g = 1.324717957244746;
  const a1 = 1 / g, a2 = 1 / (g * g), a3 = 1 / (g * g * g);
  let idx = 0;
  for (let z = 0; z < D; z++) {
    const zOff = (z * a3) % 1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        // Interleaved Gradient Noise + R3 quasirandom temporal offset
        const ign = (52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1)) % 1;
        const v = (ign + zOff + ((x * a1 + y * a2) % 1) * 0.25) % 1;
        data[idx++] = Math.min(255, Math.max(0, Math.floor(v * 256)));
      }
    }
  }
  const tex = new T.Data3DTexture(data, W, H, D);
  tex.format = T.RedFormat;
  tex.type = T.UnsignedByteType;
  tex.minFilter = T.NearestFilter;
  tex.magFilter = T.NearestFilter;
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.wrapR = T.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Converts display-referred sRGB scene geometry (depth < 1) into calibrated
// Linear HDR matching Takram's relative luminance units right before Clouds + AerialPerspective.
class SceneRadianceEffect extends Effect {
  constructor() {
    super('SceneRadianceEffect', /*glsl*/`
      uniform float uSceneRadiance;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        if (depth >= 1.0 - 1e-6) {
          outputColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }
        vec3 lin = pow(max(inputColor.rgb, vec3(0.0)), vec3(2.2)) * uSceneRadiance;
        outputColor = vec4(lin, inputColor.a);
      }
    `, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uSceneRadiance', new T.Uniform(0.155)],
      ]),
    });
  }
}

// Scales unified physical HDR (scene + Takram Bruneton sky + volumetric clouds)
// into filmic camera exposure space before SSR, Bloom and AgX tone mapping.
class ExposureScaleEffect extends Effect {
  constructor() {
    super('ExposureScaleEffect', /*glsl*/`
      uniform float uExposure;
      uniform float uSkyGain;
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        float gain = depth >= 1.0 - 1e-6 ? uExposure * uSkyGain : uExposure;
        vec3 hdr = max(inputColor.rgb * gain, vec3(0.0));
        // Soft highlight clamp so sun disc stays vibrant without NaN overflow in HalfFloat
        hdr = min(hdr, vec3(48.0));
        outputColor = vec4(hdr, inputColor.a);
      }
    `, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uExposure', new T.Uniform(6.6)],
        ['uSkyGain', new T.Uniform(0.86)],
      ]),
    });
  }
}

// View-space raymarched Screen-Space Reflections (SSR) for Hanoi's wet asphalt,
// granite plazas, and glossy horizontal street surfaces + subtle vignette.
class ScreenSpaceReflectionEffect extends Effect {
  constructor() {
    super('ScreenSpaceReflectionEffect', /*glsl*/`
      uniform mat4 uProj;
      uniform mat4 uInvProj;
      uniform mat4 uInvView;
      uniform float uDamp;
      uniform float uNight;
      uniform float uStrength;

      vec3 viewPosFromDepth(vec2 uv, float d) {
        vec4 clip = vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
        vec4 vp = uInvProj * clip;
        return vp.xyz / max(1e-5, vp.w);
      }

      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec3 col = inputColor.rgb;
        float wetBoost = clamp(uDamp * 0.92 + uNight * 0.30 + 0.025, 0.0, 1.0) * uStrength;

        if (depth < 0.9994 && wetBoost > 0.02) {
          vec3 vp = viewPosFromDepth(uv, depth);
          float dist = -vp.z;
          if (dist > 1.2 && dist < 135.0) {
            vec3 wp = (uInvView * vec4(vp, 1.0)).xyz;
            // Reconstruct smooth surface normal from depth derivatives
            vec3 vNormal = normalize(cross(dFdx(vp), dFdy(vp)) + vec3(0.0, 1e-6, 0.0));
            vec3 wNormal = normalize((uInvView * vec4(vNormal, 0.0)).xyz);
            // Target horizontal road / wet stone plaza / lakeside promenade surfaces
            float flatMask = smoothstep(0.86, 0.97, wNormal.y) * (1.0 - smoothstep(0.08, 0.42, wp.y));
            if (flatMask > 0.02) {
              vec3 V = normalize(vp);
              vec3 R = reflect(V, vNormal);
              if (R.z < 0.05) {
                float fresnel = pow(1.0 - clamp(dot(-V, vNormal), 0.0, 1.0), 4.0);
                float maxDist = min(56.0, dist * 1.45 + 14.0);
                vec3 ray = vp + vNormal * 0.08;
                float stepLen = maxDist / 12.0;
                vec2 hitUV = vec2(-1.0);
                float hitWeight = 0.0;

                for (int i = 1; i <= 12; i++) {
                  ray += R * stepLen;
                  stepLen *= 1.12;
                  vec4 proj = uProj * vec4(ray, 1.0);
                  if (proj.w <= 0.05) break;
                  vec2 suv = proj.xy / proj.w * 0.5 + 0.5;
                  if (suv.x <= 0.01 || suv.x >= 0.99 || suv.y <= 0.01 || suv.y >= 0.99) break;
                  float sDepth = readDepth(suv);
                  vec3 sVP = viewPosFromDepth(suv, sDepth);
                  float delta = sVP.z - ray.z;
                  if (delta > 0.0 && delta < stepLen * 2.2) {
                    hitUV = suv;
                    float edgeFade = min(min(suv.x, 1.0 - suv.x), min(suv.y, 1.0 - suv.y));
                    hitWeight = smoothstep(0.0, 0.14, edgeFade) * (1.0 - float(i) / 13.0);
                    break;
                  }
                }
                if (hitWeight > 0.01) {
                  vec3 refl = texture2D(inputBuffer, hitUV).rgb;
                  float reflMix = flatMask * hitWeight * (0.08 + 0.62 * fresnel) * wetBoost * (1.0 - smoothstep(65.0, 130.0, dist));
                  col = mix(col, max(col, refl * 0.95), clamp(reflMix, 0.0, 0.52));
                }
              }
            }
          }
        }

        // Subtle photographic optical vignette
        vec2 off = uv - 0.5;
        col *= 1.0 - dot(off, off) * 0.24;
        outputColor = vec4(col, inputColor.a);
      }
    `, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uProj', new T.Uniform(new T.Matrix4())],
        ['uInvProj', new T.Uniform(new T.Matrix4())],
        ['uInvView', new T.Uniform(new T.Matrix4())],
        ['uDamp', new T.Uniform(0.0)],
        ['uNight', new T.Uniform(0.0)],
        ['uStrength', new T.Uniform(1.0)],
      ]),
    });
  }
}

export class TakramPipeline {
  constructor(renderer, scene, camera, u, { software = false, handheld = false } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.u = u;
    this.software = software;
    this.handheld = handheld;
    this.ready = false;
    this.failed = false;

    this.worldToECEF = buildHanoiWorldToECEF();
    this.worldToECEFDir = new T.Matrix3().setFromMatrix4(this.worldToECEF);
    this.sunWorld = new T.Vector3();
    this.sunECEF = new T.Vector3();
    this.moonECEF = new T.Vector3();
    this.lastTime = 0;

    // Ensure WebGLRenderer delegates tone mapping to AgX EffectPass cleanly
    this.renderer.toneMapping = T.NoToneMapping;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
  }

  async init(width, height) {
    try {
      const gl = this.renderer.getContext();
      const hasFloat = !!gl.getExtension('EXT_color_buffer_float');
      const hasHalfFloat = !!gl.getExtension('EXT_color_buffer_half_float');
      const frameBufferType = (hasHalfFloat || hasFloat) ? T.HalfFloatType : T.UnsignedByteType;
      const lutType = hasFloat ? T.FloatType : T.HalfFloatType;

      // 1. Precompute Bruneton physical atmospheric scattering LUTs on GPU (no external download)
      this.atmosphere = new AtmosphereParameters();
      // Slight Hanoi tropical humid-air Mie aerosol warmth for realistic golden haze
      this.atmosphere.mieScattering.set(0.0048, 0.0046, 0.0043);
      this.atmosphere.mieExtinction.set(0.0054, 0.0052, 0.0049);
      this.generator = new PrecomputedTexturesGenerator(this.renderer, { type: lutType });
      this.textures = await this.generator.update(this.atmosphere);

      // 2. Local offline STBN noise texture
      this.stbnTexture = createLocalSTBN();

      // 3. Build postprocessing EffectComposer (HalfFloat HDR)
      this.composer = new EffectComposer(this.renderer, {
        frameBufferType,
        multisampling: 0,
      });

      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);

      // 4. Real N8AO (n8ao N8AOPostPass) for crisp grounded urban ambient occlusion
      this.n8aoPass = new N8AOPostPass(this.scene, this.camera, width, height);
      this.n8aoPass.autosetGamma = false;
      this.n8aoPass.configuration.gammaCorrection = false;
      this.n8aoPass.configuration.halfRes = true;
      this.n8aoPass.configuration.aoRadius = 1.85;
      this.n8aoPass.configuration.distanceFalloff = 0.90;
      this.n8aoPass.configuration.intensity = 1.35;
      this.n8aoPass.configuration.aoSamples = (this.software || this.handheld) ? 8 : 16;
      this.n8aoPass.configuration.denoiseSamples = (this.software || this.handheld) ? 4 : 8;
      this.n8aoPass.configuration.denoiseRadius = 10;
      this.n8aoPass.configuration.denoiseIterations = 2;
      this.n8aoPass.configuration.color.setHex(0x161a14);
      this.composer.addPass(this.n8aoPass);

      // 5. Scene sRGB -> Takram Linear Radiance calibration
      this.sceneRadiance = new SceneRadianceEffect();

      // 6. Real @takram/three-clouds volumetric 3D raymarched clouds
      this.cloudsEffect = new CloudsEffect(this.camera, {
        resolutionScale: (this.software || this.handheld) ? 0.35 : 0.5,
      }, this.atmosphere);
      this.cloudsEffect.qualityPreset = (this.software || this.handheld) ? 'low' : 'medium';
      this.cloudsEffect.skipRendering = true; // Composited cleanly inside AerialPerspectiveEffect
      this.cloudsEffect.temporalUpscale = !this.software;
      this.cloudsEffect.lightShafts = !this.software;
      this.cloudsEffect.haze = true;
      this.cloudsEffect.coverage = 0.36;
      this.cloudsEffect.worldToECEFMatrix.copy(this.worldToECEF);
      this.cloudsEffect.irradianceTexture = this.textures.irradianceTexture;
      this.cloudsEffect.scatteringTexture = this.textures.scatteringTexture;
      this.cloudsEffect.transmittanceTexture = this.textures.transmittanceTexture;
      this.cloudsEffect.singleMieScatteringTexture = this.textures.singleMieScatteringTexture ?? null;
      this.cloudsEffect.higherOrderScatteringTexture = this.textures.higherOrderScatteringTexture ?? null;
      this.cloudsEffect.localWeatherTexture = new LocalWeather();
      this.cloudsEffect.shapeTexture = new CloudShape();
      this.cloudsEffect.shapeDetailTexture = new CloudShapeDetail();
      this.cloudsEffect.turbulenceTexture = new Turbulence();
      this.cloudsEffect.stbnTexture = this.stbnTexture;
      this.cloudsEffect.localWeatherVelocity.set(0.00055, 0.00025);
      this.cloudsEffect.shapeVelocity.set(0.0004, 0.0, 0.0002);

      // 7. Real @takram/three-atmosphere Bruneton sky + physical aerial perspective
      this.aerialEffect = new AerialPerspectiveEffect(this.camera, {
        ...this.textures,
        ellipsoid: Ellipsoid.WGS84,
        correctAltitude: true,
        sky: true,
        sun: true,
        moon: true,
        transmittance: true,
        inscatter: true,
        sunLight: false,
        skyLight: false,
        ground: false,
        lunarRadianceScale: 2.6,
      }, this.atmosphere);
      this.aerialEffect.worldToECEFMatrix.copy(this.worldToECEF);
      this.aerialEffect.stbnTexture = this.stbnTexture;

      // Wire CloudsEffect overlay/shadow/light-shafts into AerialPerspectiveEffect
      const syncCloudOutputs = () => {
        this.aerialEffect.overlay = this.cloudsEffect.atmosphereOverlay;
        this.aerialEffect.shadow = this.cloudsEffect.atmosphereShadow;
        this.aerialEffect.shadowLength = this.cloudsEffect.atmosphereShadowLength;
      };
      this.cloudsEffect.events.addEventListener('change', syncCloudOutputs);
      syncCloudOutputs();

      // 8. Exposure calibration into camera Linear HDR space
      this.exposureEffect = new ExposureScaleEffect();

      this.atmospherePass = new EffectPass(
        this.camera,
        this.sceneRadiance,
        this.cloudsEffect,
        this.aerialEffect,
        this.exposureEffect,
      );
      this.composer.addPass(this.atmospherePass);

      // 9. Screen-Space Reflections (SSR) + HDR Bloom + AgX Filmic Tone Mapping
      this.ssrEffect = new ScreenSpaceReflectionEffect();
      this.bloomEffect = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.06,
        luminanceSmoothing: 0.34,
        intensity: 0.30,
        radius: 0.58,
      });
      this.toneMappingEffect = new ToneMappingEffect({
        mode: ToneMappingMode.AGX,
      });
      this.gradePass = new EffectPass(
        this.camera,
        this.ssrEffect,
        this.bloomEffect,
        this.toneMappingEffect,
      );
      this.composer.addPass(this.gradePass);

      // 10. Crisp SMAA edge anti-aliasing + final sRGB display encoding
      this.smaaEffect = new SMAAEffect({
        preset: (this.software || this.handheld) ? SMAAPreset.LOW : SMAAPreset.MEDIUM,
      });
      this.smaaPass = new EffectPass(this.camera, this.smaaEffect);
      this.composer.addPass(this.smaaPass);

      this.setSize(width, height);
      this.ready = true;
    } catch (err) {
      console.warn('[TakramPipeline] Falling back to legacy optics:', err);
      this.failed = true;
      this.ready = false;
    }
  }

  setSize(width, height) {
    if (!this.composer) return;
    const w = Math.max(2, Math.floor(width));
    const h = Math.max(2, Math.floor(height));
    this.composer.setSize(w, h, false);
    this.n8aoPass?.setSize(w, h);
  }

  syncClimate(mode) {
    if (!this.ready) return;
    // Mode mapping: 0 = Hoàng hôn (sunset), 1 = Trời mưa (rain), 2 = Đêm phố (night), 3 = Ban ngày (daylight)
    const u = this.u;
    this.sunWorld.copy(u.sun.value);

    let exposure = 6.5;
    let sceneRad = 0.165;
    let skyGain = 0.85;
    let coverage = 0.36;
    let bloomInt = 0.28;

    if (mode === 3) {
      // Ban ngày: crisp golden Hanoi afternoon, vivid blue sky & sunlit white cumulus clouds
      exposure = 6.5;
      sceneRad = 0.175;
      skyGain = 1.12;
      coverage = 0.30;
      bloomInt = 0.25;
      this.aerialEffect.moon = false;
    } else if (mode === 0) {
      // Hoàng hôn: dramatic low-angle fiery amber-rose Bruneton sunset & backlit clouds
      this.sunWorld.y = Math.min(this.sunWorld.y, 0.055);
      this.sunWorld.normalize();
      exposure = 9.4;
      sceneRad = 0.125;
      skyGain = 1.05;
      coverage = 0.44;
      bloomInt = 0.42;
      this.aerialEffect.moon = false;
    } else if (mode === 1) {
      // Trời mưa: dense overcast Hanoi rain clouds + strong wet-street SSR
      this.sunWorld.y = Math.max(this.sunWorld.y, 0.24);
      this.sunWorld.normalize();
      exposure = 7.4;
      sceneRad = 0.145;
      skyGain = 0.68;
      coverage = 0.72;
      bloomInt = 0.32;
      this.aerialEffect.moon = false;
    } else {
      // Đêm phố: sun below horizon, glowing moon & moonlit twilight clouds
      this.sunWorld.set(-0.6, -0.22, -0.76).normalize();
      exposure = 9.0;
      sceneRad = 0.12;
      skyGain = 1.35;
      coverage = 0.28;
      bloomInt = 0.48;
      this.aerialEffect.moon = true;
      this.moonECEF.set(0.45, 0.52, -0.72).normalize().applyMatrix3(this.worldToECEFDir).normalize();
      this.aerialEffect.moonDirection.copy(this.moonECEF);
    }

    this.sunECEF.copy(this.sunWorld).applyMatrix3(this.worldToECEFDir).normalize();
    this.aerialEffect.sunDirection.copy(this.sunECEF);
    this.cloudsEffect.sunDirection.copy(this.sunECEF);
    this.cloudsEffect.coverage = coverage;
    this.sceneRadiance.uniforms.get('uSceneRadiance').value = sceneRad;
    this.exposureEffect.uniforms.get('uExposure').value = exposure;
    this.exposureEffect.uniforms.get('uSkyGain').value = skyGain;
    this.bloomEffect.intensity = bloomInt;

    // Update SSR uniforms from live camera & road dampness
    this.ssrEffect.uniforms.get('uProj').value.copy(this.camera.projectionMatrix);
    this.ssrEffect.uniforms.get('uInvProj').value.copy(this.camera.projectionMatrixInverse);
    this.ssrEffect.uniforms.get('uInvView').value.copy(this.camera.matrixWorld);
    this.ssrEffect.uniforms.get('uDamp').value = u.damp.value;
    this.ssrEffect.uniforms.get('uNight').value = u.cityNight.value;
    this.ssrEffect.uniforms.get('uStrength').value = this.software ? 0.55 : 1.0;
  }

  render(time, mode) {
    if (!this.ready) return false;
    const dt = this.lastTime > 0 ? Math.min(0.05, Math.max(0.001, time - this.lastTime)) : 0.016;
    this.lastTime = time;
    this.syncClimate(mode);
    this.composer.render(dt);
    return true;
  }
}
