// Interior mapping GLSL core adapted from codedgar/three-fenestra (MIT)
// (Joost van Dongen / Forza Horizon-style parallax room ray-march + PBR curtain
// overlay + physically-based Schlick Fresnel sky/environment reflections).

export const fenestraGLSL = /*glsl*/`
uniform sampler2D fenestraRooms;
uniform sampler2D fenestraOverlay;

float imHash(vec3 p, float seed) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3) + seed);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

vec3 imWindowEmissive(vec3 windowId, float litRatio, vec3 warm, vec3 cool,
                      float coolChance, vec2 bright, vec3 dim) {
  float hLit    = imHash(windowId, 3.71);
  float hTone   = imHash(windowId, 9.27);
  float hBright = imHash(windowId, 5.43);
  if (hLit >= litRatio) return dim;
  vec3 tone = mix(warm, cool, step(1.0 - coolChance, hTone));
  return tone * (bright.x + bright.y * hBright);
}

vec2 imAtlasUV(vec2 cellUV, vec3 windowId, float cols, float rows, float seed) {
  float total = cols * rows;
  float idx   = floor(imHash(windowId, seed) * total);
  float col   = mod(idx, cols);
  float row   = floor(idx / cols);
  vec2 cellSize   = vec2(1.0 / cols, 1.0 / rows);
  vec2 inset      = cellSize * 0.004;
  vec2 cellOrigin = vec2(col * cellSize.x, 1.0 - (row + 1.0) * cellSize.y) + inset;
  return cellOrigin + clamp(cellUV, 0.0, 1.0) * (cellSize - 2.0 * inset);
}

vec2 imRoomBoxUV(vec3 camLocal, vec2 localXY, float depth, float backScale) {
  vec3 origin = vec3(localXY, 0.0);
  vec3 dir    = normalize(origin - camLocal);
  vec3 invDir = 1.0 / (dir + vec3(1e-5));
  vec3 tNear  = (vec3(-0.5, -0.5, -depth) - origin) * invDir;
  vec3 tFar   = (vec3(0.5, 0.5, 0.0) - origin) * invDir;
  vec3 tMax   = max(tNear, tFar);
  float t     = min(min(tMax.x, tMax.y), tMax.z);
  vec3 hit    = origin + dir * t;
  float bs      = clamp(backScale, 0.05, 0.999);
  float camDist = bs * depth / (1.0 - bs);
  float scale   = camDist / max(0.05, camDist - hit.z);
  return hit.xy * scale + 0.5;
}

vec3 shadeFenestraGlass(vec3 P, vec3 n, vec3 V, vec2 paneUV, vec3 windowId, float recess, float shade, float nightAmt) {
  vec3 upRef = abs(n.y) < 0.96 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 T = normalize(cross(upRef, n));
  vec3 B = cross(n, T);

  // Incoming view ray into the room in window-local coordinates (z < 0 into room)
  vec3 rayLocal = vec3(dot(-V, T), dot(-V, B), min(-0.08, dot(-V, n)));
  rayLocal = normalize(rayLocal);

  vec2 localXY = clamp(paneUV, 0.02, 0.98) - 0.5;
  float dist = length(cameraPosition - P);
  float lod = 1.0 - smoothstep(42.0, 125.0, dist);

  // Parallax-raymarched 3D room from codedgar/three-fenestra
  vec2 roomCell = imRoomBoxUV(vec3(localXY, 0.0) - rayLocal, localXY, 1.35, 0.56);
  roomCell = mix(localXY + 0.5, roomCell, lod);
  vec2 roomAtlasUV = imAtlasUV(roomCell, windowId, 4.0, 4.0, 0.0);
  vec3 roomRGB = texture2D(fenestraRooms, roomAtlasUV).rgb;

  // Parallax-shifted curtain/blinds/mullion front layer sitting inside glass pane
  vec2 curtainXY = clamp(localXY + rayLocal.xy * (-0.045 * lod / rayLocal.z), -0.49, 0.49);
  vec2 overlayUV = imAtlasUV(curtainXY + 0.5, windowId, 4.0, 4.0, 7.13);
  vec4 overlay = texture2D(fenestraOverlay, overlayUV);

  // Day/dusk/night interior illumination
  float litRatio = mix(0.26, 0.78, max(dusk, nightAmt));
  vec3 warmGlow = vec3(1.18, 0.84, 0.46);
  vec3 coolGlow = vec3(0.76, 0.88, 1.04);
  vec3 roomTint = imWindowEmissive(
    windowId,
    litRatio,
    warmGlow,
    coolGlow,
    0.24,
    mix(vec2(0.42, 0.24), vec2(0.88, 0.58), max(dusk * 0.78, nightAmt)),
    mix(vec3(0.24, 0.27, 0.30), vec3(0.05, 0.06, 0.09), nightAmt)
  );
  // Subtle ambient daylight spill into unlit rooms during daytime
  vec3 daySpill = (bounce * 0.36 + keyLight * 0.14 * shade) * (1.0 - nightAmt * 0.88);
  vec3 litRoom = roomRGB * (roomTint + daySpill) * mix(0.65, 1.0, recess);

  // Front curtains receive exterior light + backlit interior transmission
  float curAlpha = overlay.a;
  vec3 curExterior = overlay.rgb * (ambientLight(n, P) * 0.65 + keyLight * sat(dot(n, sun)) * shade * 0.45);
  vec3 curTrans = overlay.rgb * litRoom * 0.38;
  vec3 interior = mix(litRoom, curExterior + curTrans, curAlpha * 0.86);

  // Physically-based Schlick Fresnel glass reflection of true physical sky
  vec3 R = reflect(-V, n);
  float ndv = sat(dot(V, n));
  float fresnel = 0.07 + 0.86 * pow(1.0 - ndv, 4.2);
  vec3 envRefl = skyReflect(R, nightAmt);
  // Subtle architectural glass tint (slight green-blue iron oxide tint)
  vec3 glassTint = vec3(0.88, 0.96, 0.98);
  float reflStrength = fresnel * mix(0.76, 0.28, curAlpha * 0.65) * mix(1.0, 0.55, nightAmt);

  // Crisp direct sun specular glint on glass pane
  vec3 H = normalize(V + sun);
  float sunSpec = pow(sat(dot(n, H)), 196.0) * shade * (1.0 - rainCloud * 0.85) * (1.0 - nightAmt);
  vec3 col = mix(interior, envRefl * glassTint, reflStrength);
  col += keyLight * sunSpec * 1.15;
  return col;
}
`;
