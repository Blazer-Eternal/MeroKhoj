/**
 * PMREM studio (guide step 05): a tiny room baked into an environment map.
 * Dark walls, one off-axis key softbox, two strip lights for edge lines.
 * No direct lights on glass — the crystal reflects the studio only.
 */
import * as THREE from 'three';

export interface Studio {
  texture: THREE.Texture;
  dispose(): void;
}

function panel(
  w: number,
  h: number,
  intensity: number,
  pos: [number, number, number],
  color = 0xffffff,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  // MeshBasicMaterial is unlit; push past 1 via colour for HDR punch in PMREM.
  mat.color.multiplyScalar(intensity);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(...pos);
  mesh.lookAt(0, 0, 0);
  return mesh;
}

export function buildStudio(renderer: THREE.WebGLRenderer): Studio {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0c10);

  // Enclosing room so reflections have somewhere dark to come from.
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(90, 90, 90),
    new THREE.MeshBasicMaterial({ color: 0x1f2632, side: THREE.BackSide }),
  );
  scene.add(room);

  // Key softbox, off axis (never dead centre — that reads as a fake hotspot).
  scene.add(panel(26, 16, 5.2, [-24, 22, 18]));
  // Strip lights: thin verticals that draw edge lines down the metal.
  scene.add(panel(2.6, 40, 5.4, [30, 4, 12], 0xf2f7ff));
  scene.add(panel(2.6, 40, 3.8, [-30, 2, -14], 0xfff4e6));
  // Low bounce so the underside is not pure black.
  scene.add(panel(50, 50, 0.55, [0, -34, 0], 0xd9ebff));

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.06);
  pmrem.dispose();

  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const m = obj.material;
      if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
      else m.dispose();
    }
  });

  return {
    texture: rt.texture,
    dispose() {
      rt.dispose();
    },
  };
}
