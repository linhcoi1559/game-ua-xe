import * as T from 'three';

// Loads CC0 PBR maps sourced from Poly Haven (asphalt_01, plastered_wall_02,
// roof_tiles_14, concrete_pavement_02) and interior mapping atlases from
// codedgar/three-fenestra (MIT).
// Strada's custom ShaderMaterials operate in display-referred colour space
// (converting to linear only during cubemap probe passes), so textures stay in
// NoColorSpace to avoid unintended hardware sRGB double-conversion.
const loader = new T.TextureLoader();

function loadTex(url, { repeat = true, anisotropy = 8 } = {}) {
  return loader.loadAsync(url).then((tex) => {
    tex.colorSpace = T.NoColorSpace;
    tex.wrapS = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    tex.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  });
}

export async function loadGraphicsLibrary() {
  const [
    asphaltDiff, asphaltNorm, asphaltRough,
    plasterDiff, plasterNorm, plasterRough,
    roofDiff, roofNorm, roofRough,
    paveDiff, paveNorm, paveRough,
    fenestraRooms, fenestraOverlay,
  ] = await Promise.all([
    loadTex('./pbr/asphalt_01_diff.jpg'),
    loadTex('./pbr/asphalt_01_nor_gl.jpg'),
    loadTex('./pbr/asphalt_01_rough.jpg'),
    loadTex('./pbr/plastered_wall_02_diff.jpg'),
    loadTex('./pbr/plastered_wall_02_nor_gl.jpg'),
    loadTex('./pbr/plastered_wall_02_rough.jpg'),
    loadTex('./pbr/roof_tiles_14_diff.jpg'),
    loadTex('./pbr/roof_tiles_14_nor_gl.jpg'),
    loadTex('./pbr/roof_tiles_14_rough.jpg'),
    loadTex('./pbr/concrete_pavement_02_diff.jpg'),
    loadTex('./pbr/concrete_pavement_02_nor_gl.jpg'),
    loadTex('./pbr/concrete_pavement_02_rough.jpg'),
    loadTex('./fenestra/rooms.webp', { repeat: false }),
    loadTex('./fenestra/overlay.webp', { repeat: false }),
  ]);

  return {
    asphalt: { diff: asphaltDiff, norm: asphaltNorm, rough: asphaltRough },
    plaster: { diff: plasterDiff, norm: plasterNorm, rough: plasterRough },
    roof: { diff: roofDiff, norm: roofNorm, rough: roofRough },
    pave: { diff: paveDiff, norm: paveNorm, rough: paveRough },
    fenestra: { rooms: fenestraRooms, overlay: fenestraOverlay },
    uniforms: {
      pbrAsphaltDiff: { value: asphaltDiff },
      pbrAsphaltNorm: { value: asphaltNorm },
      pbrAsphaltRough: { value: asphaltRough },
      pbrPlasterDiff: { value: plasterDiff },
      pbrPlasterNorm: { value: plasterNorm },
      pbrPlasterRough: { value: plasterRough },
      pbrRoofDiff: { value: roofDiff },
      pbrRoofNorm: { value: roofNorm },
      pbrRoofRough: { value: roofRough },
      pbrPaveDiff: { value: paveDiff },
      pbrPaveNorm: { value: paveNorm },
      pbrPaveRough: { value: paveRough },
      fenestraRooms: { value: fenestraRooms },
      fenestraOverlay: { value: fenestraOverlay },
    },
  };
}
