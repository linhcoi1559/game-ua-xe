// Custom .GLB landmark asset manager:
// Supports auto-loading optional photogrammetry / Sketchfab / Hunyuan3D-2 .glb
// models listed in public/custom-models/manifest.json AND live drag/pick loading
// directly from the in-game Settings dialog with auto-scaling, grounding & lighting bind.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export class CustomAssetManager {
  constructor(bindFn) {
    this.bind = bindFn;
    this.loader = new GLTFLoader();
    this.anchors = new Map();
    this.loaded = new Map();
  }

  registerAnchor(id, { group, targetHeight = 10, label = id }) {
    if (!group) return;
    this.anchors.set(id, { group, targetHeight, label });
  }

  _installModel(id, gltfScene) {
    const entry = this.anchors.get(id);
    if (!entry) throw new Error(`Unknown landmark anchor: ${id}`);

    // Remove previous custom override if any
    this.restoreProcedural(id);

    // Hide procedural meshes while keeping them intact for instant restore
    for (const child of entry.group.children) {
      child.visible = false;
    }

    // Normalize pivot: center X/Z, sit flush at y = 0, scale height to targetHeight
    gltfScene.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(gltfScene);
    const size = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    const scale = size.y > 0.01 ? entry.targetHeight / size.y : 1.0;

    const wrapper = new T.Group();
    wrapper.name = `custom-glb:${id}`;
    gltfScene.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    gltfScene.scale.setScalar(scale);

    gltfScene.traverse((node) => {
      if (!node.isMesh) return;
      node.userData.sunCaster = true;
      node.layers.enable(3);
      // Ensure standard materials have balanced roughness for Strada + Takram HDR
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (m && m.isMeshStandardMaterial) {
          m.fog = false;
        }
      }
    });

    wrapper.add(gltfScene);
    entry.group.add(wrapper);
    this.bind?.(wrapper, 1);
    this.loaded.set(id, wrapper);
    return { id, label: entry.label, triangles: countTriangles(gltfScene) };
  }

  restoreProcedural(id) {
    const entry = this.anchors.get(id);
    if (!entry) return;
    const prev = this.loaded.get(id);
    if (prev) {
      entry.group.remove(prev);
      prev.traverse((n) => {
        if (n.isMesh) {
          n.geometry?.dispose?.();
        }
      });
      this.loaded.delete(id);
    }
    for (const child of entry.group.children) {
      child.visible = true;
    }
  }

  async loadFromUrl(id, url) {
    const gltf = await this.loader.loadAsync(url);
    return this._installModel(id, gltf.scene);
  }

  async loadFromFile(id, file) {
    const buffer = await file.arrayBuffer();
    const gltf = await new Promise((resolve, reject) => {
      this.loader.parse(buffer, '', resolve, reject);
    });
    return this._installModel(id, gltf.scene);
  }

  async probePublicManifest() {
    try {
      const res = await fetch('./custom-models/manifest.json');
      if (!res.ok) return;
      const manifest = await res.json();
      const models = manifest?.models;
      if (!models || typeof models !== 'object') return;
      await Promise.all(
        Object.entries(models).map(async ([id, filename]) => {
          if (!filename || !this.anchors.has(id)) return;
          try {
            await this.loadFromUrl(id, `./custom-models/${filename}`);
          } catch (err) {
            console.warn(`[CustomAssets] Failed loading ${filename} for ${id}:`, err);
          }
        }),
      );
    } catch {
      // Optional manifest absent or offline: stay silently on procedural landmarks
    }
  }
}

function countTriangles(root) {
  let tris = 0;
  root.traverse((n) => {
    if (!n.isMesh || !n.geometry) return;
    const g = n.geometry;
    tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3;
  });
  return Math.round(tris);
}
