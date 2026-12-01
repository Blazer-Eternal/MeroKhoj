/**
 * The compass — every part from code (guide steps 01 + 03 + 04).
 * Real proportions in millimetres: 46 mm case, 4.2 mm bezel height,
 * 38 mm dial, 14 mm total thickness. Extrusions carry a 0.05 mm bevel;
 * every part gets two materials: satin face, polished edge.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface CompassPart {
  name: string;
  /** Assembled position. */
  base: THREE.Vector3;
  /** Direction and distance the part travels when exploded (mm). */
  lift: THREE.Vector3;
  /** 1 = leaves first / returns last (guide step 07). */
  order: number;
  /** World-space anchor for the projected label. */
  label: string;
  size: string;
  object: THREE.Object3D;
}

export interface Compass {
  root: THREE.Group;
  parts: CompassPart[];
  /** Needle pivot, spun by the one clock. */
  needle: THREE.Object3D;
  /** Bezel, rotated by hold-to-turn. */
  bezel: THREE.Object3D;
  setBlueprint(on: boolean): void;
  dispose(): void;
}

const BEVEL = 0.05;

/**
 * Label copy for each part, in the exact order `buildCompass()` pushes them.
 * The React label layer renders from this so it never has to instantiate
 * three.js, and the engine can address the matching DOM node by index.
 */
export const PART_META: ReadonlyArray<{ name: string; size: string }> = [
  { name: 'Case', size: '46 × 14 mm' },
  { name: 'Bezel', size: 'Ø 46 mm · grip ring' },
  { name: 'Crystal', size: 'Ø 40 mm · domed glass' },
  { name: 'Dial', size: 'Ø 38 mm · printed face' },
  { name: 'Needle', size: '33 mm · balanced' },
  { name: 'Crown', size: 'Ø 4.8 mm · winder' },
  { name: 'Lugs', size: '20 mm · strap horns' },
];

/**
 * Story labels: the same seven parts, in the same order the engine projects
 * them, but selling what each part means to a jobseeker instead of naming the
 * metal. `Blueprint` swaps back to PART_META (mm callouts).
 */
export const STORY_LABELS: ReadonlyArray<{ name: string; size: string }> = [
  { name: 'Trustworthy', size: 'Verified employers only' },
  { name: 'Efficient', size: 'One-click applications' },
  { name: 'Transparent', size: 'Salary shown upfront' },
  { name: 'Personal', size: 'Built around your profile' },
  { name: 'Live', size: 'New roles every day' },
  { name: 'Free', size: 'No fees for jobseekers' },
  { name: 'Tracked', size: 'From submitted to offer' },
];

/** Directional brushed finish generated in code (guide step 04). */
function brushedMap(): THREE.Texture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1400; i += 1) {
    const y = Math.random() * size;
    const v = 108 + Math.floor(Math.random() * 40);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.5)`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (Math.random() - 0.5) * 1.5);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function materials(brushed: THREE.Texture) {
  const satin = new THREE.MeshPhysicalMaterial({
    color: '#a6a29c',
    metalness: 1,
    roughness: 0.32,
    anisotropy: 0.8,
    roughnessMap: brushed,
    envMapIntensity: 1.1,
    // The case front is open; the interior must render, not vanish as
    // backfaces, or hairlines of background show through the dial gap.
    side: THREE.DoubleSide,
  });
  const polished = new THREE.MeshPhysicalMaterial({
    color: '#c9c6c1',
    metalness: 1,
    roughness: 0.06,
    envMapIntensity: 1.3,
  });
  return { satin, polished };
}

/** Extrude a 2D shape with the luxury bevel; groups map to [face, edge]. */
function extrude(shape: THREE.Shape, depth: number): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 2,
    curveSegments: 64,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function ringShape(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape();
  s.absarc(0, 0, outer, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

function withEdges(
  geo: THREE.BufferGeometry,
  face: THREE.Material,
  edge: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, [face, edge]);
  return mesh;
}

export function buildCompass(): Compass {
  const brushed = brushedMap();
  const { satin, polished } = materials(brushed);
  const root = new THREE.Group();
  const parts: CompassPart[] = [];
  const disposables: Array<{ dispose(): void }> = [brushed, satin, polished];

  // --- Case body: lathe profile, drawn counter-clockwise (guide bug 02) ------
  // The profile stops at the front rim (no cap over r <= 20): the dial, needle
  // and crystal live inside and must stay visible through the opening.
  const casePts: THREE.Vector2[] = [
    new THREE.Vector2(0, -7),
    new THREE.Vector2(20, -7),
    new THREE.Vector2(22.6, -6.4),
    new THREE.Vector2(23, -5.4),
    new THREE.Vector2(23, 5.4),
    new THREE.Vector2(22.4, 6.4),
    new THREE.Vector2(20, 7),
  ];
  const caseGeo = new THREE.LatheGeometry(casePts, 96);
  caseGeo.rotateX(Math.PI / 2); // lie flat: dial faces +Z
  const caseMesh = new THREE.Mesh(caseGeo, satin);
  root.add(caseMesh);
  parts.push({
    name: 'Case',
    base: new THREE.Vector3(0, 0, 0),
    lift: new THREE.Vector3(0, 0, -34),
    order: 0.2,
    label: 'Case',
    size: '46 × 14 mm',
    object: caseMesh,
  });

  // --- Bezel ring (the part you turn) ---------------------------------------
  const bezel = new THREE.Group();
  const bezelGeo = extrude(ringShape(23, 19.6), 3.4);
  const bezelMesh = withEdges(bezelGeo, satin, polished);
  bezel.add(bezelMesh);
  // Knurled grip: 48 shallow notches around the rim.
  const notchGeo = new THREE.BoxGeometry(0.7, 1.6, 3.5);
  const notches: THREE.InstancedMesh = new THREE.InstancedMesh(notchGeo, polished, 48);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 48; i += 1) {
    const a = (i / 48) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 23.1, Math.sin(a) * 23.1, 0);
    dummy.rotation.set(0, 0, a);
    dummy.updateMatrix();
    notches.setMatrixAt(i, dummy.matrix);
  }
  bezel.add(notches);
  bezel.position.z = 5.4;
  root.add(bezel);
  parts.push({
    name: 'Bezel',
    base: new THREE.Vector3(0, 0, 5.4),
    lift: new THREE.Vector3(0, 0, 40),
    order: 1,
    label: 'Bezel',
    size: 'Ø 46 mm · grip ring',
    object: bezel,
  });

  // --- Crystal: glass reflects the studio only (guide bug 03) ---------------
  const crystalGeo = new THREE.SphereGeometry(20.4, 64, 24, 0, Math.PI * 2, 0, Math.PI * 0.36);
  crystalGeo.rotateX(Math.PI / 2);
  crystalGeo.scale(1, 1, 0.22);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    metalness: 0,
    roughness: 0.02,
    transparent: true,
    opacity: 0.22,
    envMapIntensity: 2.4,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const crystal = new THREE.Mesh(crystalGeo, glass);
  crystal.position.z = 6.6;
  root.add(crystal);
  parts.push({
    name: 'Crystal',
    base: new THREE.Vector3(0, 0, 6.6),
    lift: new THREE.Vector3(0, 0, 62),
    order: 0.85,
    label: 'Crystal',
    size: 'Ø 40 mm · domed glass',
    object: crystal,
  });

  // --- Dial face: printed markers drawn in code -----------------------------
  const dialCanvas = document.createElement('canvas');
  dialCanvas.width = 1024;
  dialCanvas.height = 1024;
  const d = dialCanvas.getContext('2d')!;
  d.fillStyle = '#f4f1ea';
  d.fillRect(0, 0, 1024, 1024);
  d.translate(512, 512);
  d.strokeStyle = '#031a31';
  d.fillStyle = '#031a31';
  for (let i = 0; i < 72; i += 1) {
    const a = (i / 72) * Math.PI * 2 - Math.PI / 2;
    const major = i % 6 === 0;
    d.lineWidth = major ? 10 : 4;
    const r0 = major ? 400 : 438;
    d.beginPath();
    d.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    d.lineTo(Math.cos(a) * 470, Math.sin(a) * 470);
    d.stroke();
  }
  d.font = '700 92px Georgia, serif';
  d.textAlign = 'center';
  d.textBaseline = 'middle';
  d.fillText('N', 0, -330);
  d.fillText('S', 0, 330);
  d.fillText('E', 330, 0);
  d.fillText('W', -330, 0);
  d.font = '600 34px Georgia, serif';
  d.fillText('MERO KHOJ', 0, 150);
  const dialTex = new THREE.CanvasTexture(dialCanvas);
  dialTex.colorSpace = THREE.SRGBColorSpace;
  const dialMat = new THREE.MeshPhysicalMaterial({
    map: dialTex,
    metalness: 0.1,
    roughness: 0.55,
    clearcoat: 0.4,
  });
  const dialEdge = new THREE.MeshPhysicalMaterial({
    color: '#a6a29c',
    metalness: 1,
    roughness: 0.18,
  });
  const dialGeo = new THREE.CircleGeometry(19, 96);
  const dialBack = new THREE.CircleGeometry(19, 96);
  dialBack.rotateY(Math.PI);
  // useGroups=true is mandatory: without groups the material array would draw
  // nothing. Group 0 = printed front, group 1 = plain metal back.
  const dialMerged = mergeGeometries([dialGeo, dialBack], true);
  const dial = dialMerged
    ? new THREE.Mesh(dialMerged, [dialMat, dialEdge])
    : new THREE.Mesh(dialGeo, dialMat);
  dial.position.z = 4.2;
  root.add(dial);
  parts.push({
    name: 'Dial',
    base: new THREE.Vector3(0, 0, 4.2),
    lift: new THREE.Vector3(0, 0, 18),
    order: 0.55,
    label: 'Dial',
    size: 'Ø 38 mm · printed face',
    object: dial,
  });

  // --- Needle: two extruded halves, polished edge ---------------------------
  const half = new THREE.Shape();
  half.moveTo(-1.6, 0);
  half.lineTo(0, 16.5);
  half.lineTo(1.6, 0);
  half.closePath();
  const needleGeoA = extrude(half, 0.9);
  const needleGeoB = extrude(half, 0.9);
  needleGeoB.rotateZ(Math.PI);
  const needleRed = new THREE.MeshPhysicalMaterial({
    color: '#d62935',
    metalness: 0.4,
    roughness: 0.3,
  });
  const needlePale = new THREE.MeshPhysicalMaterial({
    color: '#e8e4dc',
    metalness: 0.6,
    roughness: 0.35,
  });
  const needle = new THREE.Group();
  const nA = new THREE.Mesh(needleGeoA, [needleRed, polished]);
  const nB = new THREE.Mesh(needleGeoB, [needlePale, polished]);
  needle.add(nA, nB);
  // Pivot cap
  const capGeo = new THREE.SphereGeometry(1.7, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, polished);
  needle.add(cap);
  needle.position.z = 5.4;
  root.add(needle);
  parts.push({
    name: 'Needle',
    base: new THREE.Vector3(0, 0, 5.4),
    lift: new THREE.Vector3(0, 0, 30),
    order: 0.7,
    label: 'Needle',
    size: '33 mm · balanced',
    object: needle,
  });

  // --- Crown + lugs: the small hardware -------------------------------------
  const crownGeo = new THREE.CylinderGeometry(2.4, 2.4, 3.2, 32);
  crownGeo.rotateZ(Math.PI / 2);
  // CylinderGeometry emits three groups: side, top cap, bottom cap.
  const crown = new THREE.Mesh(crownGeo, [satin, polished, polished]);
  crown.position.set(24.4, 0, 0);
  root.add(crown);
  parts.push({
    name: 'Crown',
    base: new THREE.Vector3(24.4, 0, 0),
    lift: new THREE.Vector3(34, 0, 0),
    order: 0.4,
    label: 'Crown',
    size: 'Ø 4.8 mm · winder',
    object: crown,
  });

  const lugShape = new THREE.Shape();
  lugShape.moveTo(-3, 0);
  lugShape.lineTo(3, 0);
  lugShape.lineTo(2.2, 7);
  lugShape.lineTo(-2.2, 7);
  lugShape.closePath();
  const lugGeo = extrude(lugShape, 4.4);
  const lugTop = withEdges(lugGeo, satin, polished);
  lugTop.position.set(0, 24.5, 0);
  const lugBottom = withEdges(lugGeo.clone(), satin, polished);
  lugBottom.position.set(0, -24.5, 0);
  lugBottom.rotation.z = Math.PI;
  const lugs = new THREE.Group();
  lugs.add(lugTop, lugBottom);
  root.add(lugs);
  parts.push({
    name: 'Lugs',
    base: new THREE.Vector3(0, 0, 0),
    lift: new THREE.Vector3(0, 38, 0),
    order: 0.3,
    label: 'Lugs',
    size: '20 mm · strap horns',
    object: lugs,
  });

  disposables.push(caseGeo, bezelGeo, notchGeo, crystalGeo, dialTex, dialMat, dialEdge, glass,
    needleGeoA, needleGeoB, needleRed, needlePale, capGeo, crownGeo, lugGeo);

  const allMaterials = [satin, polished, glass, dialMat, dialEdge, needleRed, needlePale];
  const blueprintMat = new THREE.MeshBasicMaterial({
    color: '#8bb9d9',
    wireframe: true,
    transparent: true,
    opacity: 0.55,
  });

  return {
    root,
    parts,
    needle,
    bezel,
    setBlueprint(on: boolean) {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj !== crystal) {
          if (on) {
            if (!obj.userData.solid) obj.userData.solid = obj.material;
            obj.material = blueprintMat;
          } else if (obj.userData.solid) {
            obj.material = obj.userData.solid as THREE.Material;
          }
        }
      });
      if (on) {
        blueprintMat.wireframe = true;
      }
    },
    dispose() {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
      allMaterials.forEach((m) => m.dispose());
      blueprintMat.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}
