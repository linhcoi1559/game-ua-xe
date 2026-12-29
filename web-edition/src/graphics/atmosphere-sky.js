// Physically-based Rayleigh & Mie atmospheric scattering adapted from
// wwwtyro/glsl-atmosphere (Unlicense) combined with volumetric FBM cumulus
// clouds (Beer-Lambert transmittance + Henyey-Greenstein silver lining) and
// night-sky stars + Hanoi urban horizon glow.

export const atmosphereSkyGLSL = /*glsl*/`
const float ATMO_PI = 3.14159265;

vec2 atmoRsi(vec3 r0, vec3 rd, float sr) {
  float a = dot(rd, rd);
  float b = 2.0 * dot(rd, r0);
  float c = dot(r0, r0) - (sr * sr);
  float d = (b * b) - 4.0 * a * c;
  if (d < 0.0) return vec2(1e5, -1e5);
  float sd = sqrt(d);
  return vec2((-b - sd) / (2.0 * a), (-b + sd) / (2.0 * a));
}

// wwwtyro/glsl-atmosphere single+secondary scattering integral (tuned 6x3 steps
// for real-time 60fps sky, cubemap probe, water & window reflections).
vec3 physicalSky(vec3 r, vec3 pSun) {
  r = normalize(vec3(r.x, max(r.y, 0.002), r.z));
  pSun = normalize(pSun);
  const float rPlanet = 6371e3;
  const float rAtmos  = 6471e3;
  const vec3  kRlh    = vec3(5.8e-6, 13.5e-6, 33.1e-6);
  const float kMie    = 8.5e-6;
  const float shRlh   = 8e3;
  const float shMie   = 1.2e3;
  const float g       = 0.78;
  const float iSun    = 24.0;

  vec3 r0 = vec3(0.0, rPlanet + 120.0, 0.0);
  vec2 p = atmoRsi(r0, r, rAtmos);
  if (p.x > p.y) return vec3(0.0);
  p.y = min(p.y, atmoRsi(r0, r, rPlanet).x);
  float iStepSize = (p.y - p.x) / 6.0;
  float iTime = 0.0;

  vec3 totalRlh = vec3(0.0);
  vec3 totalMie = vec3(0.0);
  float iOdRlh = 0.0;
  float iOdMie = 0.0;

  float mu = dot(r, pSun);
  float mumu = mu * mu;
  float gg = g * g;
  float pRlh = 3.0 / (16.0 * ATMO_PI) * (1.0 + mumu);
  float pMie = 3.0 / (8.0 * ATMO_PI) * ((1.0 - gg) * (mumu + 1.0)) /
               (pow(max(1e-4, 1.0 + gg - 2.0 * mu * g), 1.5) * (2.0 + gg));

  for (int i = 0; i < 6; i++) {
    vec3 iPos = r0 + r * (iTime + iStepSize * 0.5);
    float iHeight = max(0.0, length(iPos) - rPlanet);
    float odStepRlh = exp(-iHeight / shRlh) * iStepSize;
    float odStepMie = exp(-iHeight / shMie) * iStepSize;
    iOdRlh += odStepRlh;
    iOdMie += odStepMie;

    float jStepSize = atmoRsi(iPos, pSun, rAtmos).y / 3.0;
    float jTime = 0.0;
    float jOdRlh = 0.0;
    float jOdMie = 0.0;
    for (int j = 0; j < 3; j++) {
      vec3 jPos = iPos + pSun * (jTime + jStepSize * 0.5);
      float jHeight = max(0.0, length(jPos) - rPlanet);
      jOdRlh += exp(-jHeight / shRlh) * jStepSize;
      jOdMie += exp(-jHeight / shMie) * jStepSize;
      jTime += jStepSize;
    }

    vec3 attn = exp(-(kMie * (iOdMie + jOdMie) + kRlh * (iOdRlh + jOdRlh)));
    totalRlh += odStepRlh * attn;
    totalMie += odStepMie * attn;
    iTime += iStepSize;
  }

  vec3 rad = iSun * (pRlh * kRlh * totalRlh + pMie * kMie * totalMie);
  // Soft filmic compression into display/HDR sky range (keeps rich azure zenith).
  return 1.0 - exp(-rad * 0.92);
}

float cloudHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float cloudNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), u.x),
    mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float cloudFbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  const mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * cloudNoise(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    a *= 0.50;
  }
  return v;
}

float cloudDensityAt(vec2 uv, float cover) {
  float base = cloudFbm(uv * 0.56);
  float detail = cloudFbm(uv * 1.85 + vec2(4.2, -2.8));
  float billow = base * 0.72 + detail * 0.28;
  float threshold = mix(0.56, 0.28, cover);
  return smoothstep(threshold, threshold + 0.24, billow);
}

vec3 physicalAtmosphere(vec3 d) {
  vec3 dir = normalize(d);
  float el = max(0.0, dir.y);
  float sunDot = sat(dot(dir, sun));

  // Physical Rayleigh + Mie sky scattering
  vec3 sunElevated = normalize(vec3(sun.x, max(sun.y, 0.065), sun.z));
  vec3 sky = physicalSky(dir, sunElevated);

  // Rich clear-day azure gradient (crisp blue sky behind buildings + bright horizon)
  vec3 dayGrad = mix(vec3(0.68, 0.85, 0.99), vec3(0.14, 0.42, 0.86), 1.0 - exp(-el * 3.6));
  vec3 duskGrad = mix(vec3(0.98, 0.62, 0.36), vec3(0.14, 0.24, 0.52), 1.0 - exp(-el * 3.8));
  sky = mix(sky, mix(dayGrad, duskGrad, dusk), 0.58 * (1.0 - rainCloud));
  // Warm golden horizon band at sunset
  float horBand = exp(-el * 7.5);
  sky += vec3(0.52, 0.22, 0.05) * horBand * dusk * (0.45 + 0.55 * pow(sunDot, 3.0)) * (1.0 - rainCloud);
  // Smooth aerial horizon transition matching ground mist
  sky = mix(sky, mist * (0.98 + 0.06 * pow(sunDot, 4.0)), exp(-el * 20.0) * 0.62);

  // Volumetric cumulus cloud deck with Beer-Lambert sunlight march + silver lining
  if (el > 0.025) {
    float planeDist = 1.0 / (el + 0.085);
    vec2 windShift = vec2(clock * 0.0042, -clock * 0.0028);
    vec2 cloudUV = dir.xz * planeDist * 0.82 + windShift;
    float cover = mix(0.28, 0.92, rainCloud);
    float dens = cloudDensityAt(cloudUV, cover);

    // 2-tap Beer-Lambert sunward self-shadowing
    vec2 sunStep = sun.xz / max(0.28, sun.y + 0.18) * 0.15;
    float shadowDens = cloudDensityAt(cloudUV + sunStep, cover) * 0.65 +
                       cloudDensityAt(cloudUV + sunStep * 2.1, cover) * 0.35;
    float beer = exp(-shadowDens * mix(1.15, 2.2, rainCloud));

    // Henyey-Greenstein forward scattering ("silver lining")
    float hg = (1.0 - 0.58 * 0.58) / pow(max(0.08, 1.0 + 0.58 * 0.58 - 1.16 * sunDot), 1.5);
    float silver = clamp(hg * 0.24, 0.0, 1.4) * (1.0 - rainCloud * 0.78);

    vec3 sunLit = mix(vec3(1.38, 1.35, 1.29), vec3(1.34, 0.72, 0.38), dusk);
    vec3 cloudShadow = mix(vec3(0.62, 0.74, 0.90), vec3(0.32, 0.30, 0.44), dusk);
    cloudShadow = mix(cloudShadow, mist * 0.54, rainCloud);
    vec3 cloudLight = mix(cloudShadow, sunLit, sat(beer * 0.88 + 0.12));
    cloudLight += sunLit * silver * exp(-dens * 1.4) * 0.42;

    // Fade clouds softly near the horizon so buildings silhouette cleanly against blue sky
    float horizonFade = smoothstep(0.025, 0.16, el);
    float alpha = sat(dens * mix(0.92, 0.96, rainCloud) * horizonFade);
    sky = mix(sky, cloudLight, alpha);

    // Subtle wispy high cirrus on clear days
    if (rainCloud < 0.5) {
      float cirrus = smoothstep(0.60, 0.88, cloudFbm(cloudUV * 2.5 + vec2(11.3, -7.1)));
      vec3 cirrusTint = mix(vec3(1.08, 1.07, 1.05), vec3(1.04, 0.76, 0.52), dusk);
      sky = mix(sky, cirrusTint, cirrus * 0.18 * horizonFade * (1.0 - rainCloud));
    }
  }

  // Storm cloud overcast wash when raining
  if (rainCloud > 0.01) {
    float luma = dot(sky, vec3(0.213, 0.715, 0.072));
    vec3 overcast = mist * (0.82 + (luma - 0.55) * 0.58 - 0.22 * smoothstep(0.05, 0.75, el));
    sky = mix(sky, overcast, rainCloud * 0.78);
  }

  // Crisp solar disc + optical corona
  float disc = smoothstep(0.99972, 0.99992, sunDot);
  float corona = 0.28 * pow(sunDot, 96.0) + 0.55 * pow(sunDot, 640.0);
  vec3 sunCol = mix(vec3(1.45, 1.32, 1.10), vec3(1.55, 0.84, 0.38), dusk);
  sky += sunCol * (corona + disc * 2.2) * (1.0 - rainCloud * 0.92);

  // Deep Hanoi night sky with subtle stars & warm city light-pollution dome
  if (cityNight > 0.001) {
    vec3 nightSky = mix(vec3(0.11, 0.14, 0.22), vec3(0.025, 0.045, 0.095), 1.0 - exp(-el * 3.8));
    // Warm Hanoi urban horizon glow
    nightSky += vec3(0.24, 0.14, 0.06) * exp(-el * 9.0);
    // Crisp starfield above horizon
    if (el > 0.08 && rainCloud < 0.4) {
      vec2 starCell = floor(dir.xz / max(0.2, el + 0.15) * 140.0);
      float sRand = cloudHash(starCell);
      float star = smoothstep(0.994, 0.9995, sRand) * smoothstep(0.08, 0.38, el);
      nightSky += vec3(0.85, 0.90, 1.0) * star * (0.65 + 0.35 * sin(clock * 1.8 + sRand * 90.0));
    }
    sky = mix(sky, nightSky, cityNight);
  }

  // Below horizon: smooth ground bounce reflection so mirror/probe never clips black
  if (dir.y < 0.0) {
    vec3 below = mix(mist * 0.72, vec3(0.08, 0.10, 0.14), cityNight);
    sky = mix(sky, below, smoothstep(0.0, -0.06, dir.y));
  }
  return max(sky, vec3(0.0));
}
`;
