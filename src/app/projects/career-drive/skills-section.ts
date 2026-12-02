import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import {
  SKILLS_PARK_POS,
  SKILLS_SHOWCASE,
  SkillShowcaseItem
} from './career-data';
import { PropWorld } from './physics-props';

export interface SkillsParkHandles {
  updateSkillsAnimations: (elapsed: number, dt: number) => void;
}

export function buildSkillsPark(
  scene: THREE.Scene,
  propWorld: PropWorld,
  maxAnisotropy = 4
): SkillsParkHandles {
  const cx = SKILLS_PARK_POS.x;
  const cz = SKILLS_PARK_POS.z;
  const plazaW = 44.0;
  const plazaD = 28.0;

  // 1. Wide Paved Entry Boulevard from West Avenue (z = 5.75 -> z = 18.0)
  const driveMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const driveway = new THREE.Mesh(
    new THREE.PlaneGeometry(10.0, 12.8).rotateX(-Math.PI / 2),
    driveMat
  );
  driveway.position.set(cx, 0.032, cz - plazaD * 0.5 - 6.1);
  driveway.receiveShadow = true;
  scene.add(driveway);

  // 2. Dark Slate Exhibition Plaza Floor with Circuit Grid Texture
  const floorTex = createSkillsFloorTexture(maxAnisotropy);
  const floorMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(plazaW, plazaD).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
  );
  floorMesh.position.set(cx, 0.04, cz);
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Glowing Perimeter Trim (leaving North entry gap of 10 units)
  const borderMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.8,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  const frameThick = 0.42;
  // North split segments
  for (const side of [-1, 1]) {
    const seg = new THREE.Mesh(
      new THREE.PlaneGeometry(17.0, frameThick).rotateX(-Math.PI / 2),
      borderMat
    );
    seg.position.set(cx + side * 13.5, 0.05, cz - plazaD * 0.5);
    scene.add(seg);
  }
  // South border
  const southSeg = new THREE.Mesh(
    new THREE.PlaneGeometry(plazaW, frameThick).rotateX(-Math.PI / 2),
    borderMat
  );
  southSeg.position.set(cx, 0.05, cz + plazaD * 0.5);
  scene.add(southSeg);
  // East / West borders
  for (const sx of [-plazaW * 0.5, plazaW * 0.5]) {
    const seg = new THREE.Mesh(
      new THREE.PlaneGeometry(frameThick, plazaD).rotateX(-Math.PI / 2),
      borderMat
    );
    seg.position.set(cx + sx, 0.05, cz);
    scene.add(seg);
  }

  // Corner Bollards (off driving floor with static colliders)
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const bollardTipMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  for (const [bx, bz] of [
    [cx - plazaW * 0.5 - 0.9, cz - plazaD * 0.5 - 0.9],
    [cx + plazaW * 0.5 + 0.9, cz - plazaD * 0.5 - 0.9],
    [cx - plazaW * 0.5 - 0.9, cz + plazaD * 0.5 + 0.9],
    [cx + plazaW * 0.5 + 0.9, cz + plazaD * 0.5 + 0.9]
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.5, 10), bollardMat);
    post.position.set(bx, 0.75, bz);
    post.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bollardTipMat);
    cap.position.set(bx, 1.55, bz);
    scene.add(post, cap);
    propWorld.addStaticCircle(bx, bz, 0.55);
  }

  // 3. Large Readable Back Showcase Portal along South Edge
  const bannerZ = cz + plazaD * 0.5 + 2.2;
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.4,
    roughness: 0.5
  });
  for (const px of [cx - 11.2, cx + 11.2]) {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.42, 5.2, 10),
      postMat
    );
    pillar.position.set(px, 2.6, bannerZ);
    pillar.castShadow = true;
    scene.add(pillar);
    propWorld.addStaticCircle(px, bannerZ, 0.65);
  }
  const headerBanner = new THREE.Mesh(
    new THREE.BoxGeometry(24.0, 3.4, 0.5),
    new THREE.MeshStandardMaterial({
      map: createSkillsBannerTexture(maxAnisotropy),
      roughness: 0.45
    })
  );
  headerBanner.position.set(cx, 6.8, bannerZ - 0.52);
  headerBanner.rotation.y = Math.PI;
  headerBanner.castShadow = true;
  scene.add(headerBanner);

  // 4. 10 Large, Generously Spaced 3D Logo-Outline Sculptures (7.6 x 11.2 spacing)
  const svgLoader = new SVGLoader();
  const plinthRings: { mesh: THREE.Mesh; offset: number }[] = [];
  const cols = [-15.2, -7.6, 0, 7.6, 15.2];
  const rows = [-5.4, 5.8];

  SKILLS_SHOWCASE.forEach((skill, idx) => {
    const col = idx % 5;
    const row = Math.floor(idx / 5);
    const px = cx + cols[col];
    const pz = cz + rows[row];

    const brandColor = new THREE.Color(skill.colorHex);

    // Large glowing floor plinth ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.95, 2.4, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: brandColor,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide
      })
    );
    ring.position.set(px, 0.055, pz);
    scene.add(ring);
    plinthRings.push({ mesh: ring, offset: idx * 0.6 });

    // Dark tinted floor disc under sculpture
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.92, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: brandColor,
        transparent: true,
        opacity: 0.14,
        depthWrite: false
      })
    );
    disc.position.set(px, 0.052, pz);
    scene.add(disc);

    // Large, readable tilted plaque facing the Skills Park entrance (rotated 180 deg)
    const plaqueTex = createPlaqueTexture(skill, maxAnisotropy);
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.45, 0.14),
      new THREE.MeshStandardMaterial({
        map: plaqueTex,
        roughness: 0.45
      })
    );
    plaque.position.set(px, 0.56, pz - 3.35);
    plaque.rotation.order = 'YXZ';
    plaque.rotation.y = Math.PI;
    plaque.rotation.x = -Math.PI / 4;
    plaque.castShadow = true;
    scene.add(plaque);

    // Dynamic Knockable 3D Logo-Outline Sculpture (3.1 units tall, rotated 180 deg toward entrance)
    const propGroup = new THREE.Group();
    propGroup.position.set(px, 1.65, pz);
    propGroup.rotation.y = Math.PI;
    scene.add(propGroup);

    const placeholder = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.14, 8, 24),
      new THREE.MeshBasicMaterial({ color: brandColor })
    );
    propGroup.add(placeholder);

    loadLogoOutlineSculpture(svgLoader, skill, propGroup, placeholder);

    propWorld.addDynamicProp(propGroup, {
      radius: 1.55,
      halfHeight: 1.65,
      mass: 0.95,
      restitution: 0.45,
      kind: 'crate'
    });
  });

  const updateSkillsAnimations = (elapsed: number): void => {
    for (const item of plinthRings) {
      const s = 1 + Math.sin(elapsed * 3.0 + item.offset) * 0.05;
      item.mesh.scale.set(s, s, 1);
    }
  };

  return { updateSkillsAnimations };
}

function loadLogoOutlineSculpture(
  svgLoader: SVGLoader,
  skill: SkillShowcaseItem,
  targetGroup: THREE.Group,
  placeholder: THREE.Mesh
): void {
  svgLoader.load(
    skill.logoPath,
    (data) => {
      const shapes: THREE.Shape[] = [];
      for (const path of data.paths) {
        const pathShapes = SVGLoader.createShapes(path);
        for (const s of pathShapes) {
          shapes.push(s);
        }
      }

      if (shapes.length === 0) return;

      const modelRoot = new THREE.Group();

      const rawBox = new THREE.Box2();
      for (const s of shapes) {
        for (const pt of s.getPoints(12)) {
          rawBox.expandByPoint(pt);
        }
      }
      const rawSizeVec = new THREE.Vector2();
      rawBox.getSize(rawSizeVec);
      const rawMaxDim = Math.max(rawSizeVec.x, rawSizeVec.y, 1);

      const coreDepth = rawMaxDim * 0.16;
      const strokeWidth = rawMaxDim * 0.062;
      const strokeStyle = SVGLoader.getStrokeStyle(
        strokeWidth,
        skill.colorHex,
        'round',
        'round',
        4
      );

      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.45,
        metalness: 0.35,
        side: THREE.DoubleSide
      });

      const outlineFaceMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(skill.colorHex),
        emissive: new THREE.Color(skill.colorHex),
        emissiveIntensity: 0.6,
        roughness: 0.25,
        metalness: 0.2,
        side: THREE.DoubleSide
      });

      const edgeMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(skill.colorHex)
      });

      for (const shape of shapes) {
        const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
          depth: coreDepth,
          bevelEnabled: true,
          bevelThickness: rawMaxDim * 0.015,
          bevelSize: rawMaxDim * 0.011,
          bevelSegments: 2,
          curveSegments: 16
        });
        extrudeGeo.translate(0, 0, -coreDepth * 0.5);

        const coreMesh = new THREE.Mesh(extrudeGeo, coreMat);
        coreMesh.castShadow = true;
        coreMesh.receiveShadow = true;
        modelRoot.add(coreMesh);

        const edgesGeo = new THREE.EdgesGeometry(extrudeGeo, 24);
        const edgeLines = new THREE.LineSegments(edgesGeo, edgeMat);
        modelRoot.add(edgeLines);

        const contours: THREE.Vector2[][] = [shape.getPoints(24)];
        for (const hole of shape.holes) {
          contours.push(hole.getPoints(18));
        }

        const zFront = coreDepth * 0.5 + rawMaxDim * 0.019;
        const zBack = -coreDepth * 0.5 - rawMaxDim * 0.019;

        for (const pts of contours) {
          if (pts.length < 2) continue;
          const closedPts = [...pts];
          if (closedPts[0].distanceToSquared(closedPts[closedPts.length - 1]) > 0.0001) {
            closedPts.push(closedPts[0].clone());
          }
          const strokeGeo = SVGLoader.pointsToStroke(closedPts, strokeStyle, 8);
          if (strokeGeo && strokeGeo.attributes['position']?.count > 0) {
            const frontOutline = new THREE.Mesh(strokeGeo, outlineFaceMat);
            frontOutline.position.z = zFront;
            modelRoot.add(frontOutline);

            const backOutline = new THREE.Mesh(strokeGeo, outlineFaceMat);
            backOutline.position.z = zBack;
            modelRoot.add(backOutline);
          }
        }
      }

      // Normalize to 3.1 world units tall/wide
      const box = new THREE.Box3().setFromObject(modelRoot);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = 3.1 / Math.max(size.x, size.y, 0.001);
      modelRoot.scale.set(scale, -scale, scale);

      modelRoot.updateMatrixWorld(true);
      const centeredBox = new THREE.Box3().setFromObject(modelRoot);
      const center = new THREE.Vector3();
      centeredBox.getCenter(center);
      modelRoot.position.sub(center);

      targetGroup.remove(placeholder);
      placeholder.geometry.dispose();
      (placeholder.material as THREE.Material).dispose();
      targetGroup.add(modelRoot);
    },
    undefined,
    () => {
      // Keep placeholder ring if SVG fails
    }
  );
}

function createSkillsFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 2;
    for (let p = 0; p <= 512; p += 64) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(512, p);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSkillsBannerTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 1024, 192);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, 1012, 180);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 58px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TECHNICAL SKILLS PARK', 512, 74);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 28px Inter, system-ui, sans-serif';
    ctx.fillText('3D LOGO OUTLINES  •  DRIVE THROUGH TO KNOCK & EXPLORE', 512, 140);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlaqueTexture(
  skill: SkillShowcaseItem,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = skill.colorHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 150);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 52px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(skill.label, 256, 58, 468);

    ctx.fillStyle = skill.colorHex;
    ctx.font = '800 30px Inter, system-ui, sans-serif';
    ctx.fillText(skill.years, 256, 118, 468);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
