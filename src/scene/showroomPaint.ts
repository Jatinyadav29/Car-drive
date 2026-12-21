import * as THREE from 'three';
import { STARTER, type CarId } from '../config';

const panels: Record<CarId, string> = {
  'blue-train': 'Body',
  'bmw-m4': 'Material_692',
  'audi-rs7-keyvany': 'Material',
  'porsche-930-turbo': 'paint',
  'porsche-911-carrera-4s': 'paint',
  'lamborghini-revuelto': 'MAT_CarpaintMain',
  'mercedes-amg-gt3': 'MI_Mercedes_AMG_GT3_Evo_Livery',
};

// These two models bake the base colour into their maps. Select dark blue
// livery panels or dark Bentley paint after sRGB decoding, retaining decals.
function recolorMap(mat: THREE.MeshStandardMaterial, id: CarId, color: string) {
  const gt = id === 'mercedes-amg-gt3';
  mat.customProgramCacheKey = () => 'paint-' + id;
  mat.onBeforeCompile = shader => {
    shader.uniforms.bodyPaint = { value: new THREE.Color(color) };
    shader.fragmentShader = 'uniform vec3 bodyPaint;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      vec3 base = diffuseColor.rgb;
      float mask = ${gt
        ? 'smoothstep(0.015, 0.05, base.b - max(base.r, base.g))'
        : '1.0 - smoothstep(0.045, 0.16, max(base.r, max(base.g, base.b)))'};
      float detail = clamp(${gt ? 'base.b * 8.0' : 'base.g * 55.0'}, 0.32, 1.2);
      diffuseColor.rgb = mix(base, bodyPaint * detail, mask);`,
    );
  };
}

/** Only own the temporary materials. All texture maps belong to the GLB. */
export function showroomPaint(root: THREE.Object3D, id: CarId = STARTER.id, color?: string, studio = true) {
  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const finishes = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  function finish(source: THREE.Material) {
    if (!(source instanceof THREE.MeshStandardMaterial) || source.name !== panels[id]) return source;
    const cached = finishes.get(source);
    if (cached) return cached;
    let material: THREE.MeshStandardMaterial;
    if (studio) {
      const coat = new THREE.MeshPhysicalMaterial();
      THREE.MeshStandardMaterial.prototype.copy.call(coat, source);
      coat.defines = { STANDARD: '', PHYSICAL: '' };
      coat.clearcoat = 1;
      coat.clearcoatRoughness = 0.13;
      coat.envMapIntensity = 1.35;
      material = coat;
    } else material = source.clone();
    if (color) {
      if (material.map && (id === 'blue-train' || id === 'mercedes-amg-gt3')) recolorMap(material, id, color);
      else material.color.set(color);
    }
    finishes.set(source, material);
    return material;
  }
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    originals.set(mesh, mesh.material);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(finish) : finish(mesh.material);
  });
  return () => {
    for (const [mesh, material] of originals) mesh.material = material;
    for (const material of finishes.values()) material.dispose();
  };
}
