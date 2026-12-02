import * as THREE from 'three';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { Font, FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  CAREER_STOPS,
  CareerStop,
  SOCIAL_SIGNS,
  SocialSign,
  WORLD_ARENA_LIMIT
} from './career-data';
import { DynamicProp, GoalBox, PropWorld } from './physics-props';
import { buildSkillsPark } from './skills-section';

export interface StopVisual {
  stop: CareerStop;
  padRing: THREE.Mesh;
  padRingMat: THREE.MeshBasicMaterial;
  beaconBeam: THREE.Mesh;
  visited: boolean;
}

export interface SocialPadVisual {
  sign: SocialSign;
  padMesh: THREE.Mesh;
}

export interface SpeedTrapGate {
  x: number;
  z: number;
  halfWidth: number;
  cooldown: number;
  updateReadout: (kmh: number, isRecord: boolean) => void;
}

export interface WorldHandles {
  stopVisuals: StopVisual[];
  socialPads: SocialPadVisual[];
  speedTrap: SpeedTrapGate;
  triggerConfetti: (origin: THREE.Vector3, colorHex?: number) => void;
  updateAnimations: (elapsed: number, dt: number) => void;
}

export function buildCareerWorld(
  scene: THREE.Scene,
  propWorld: PropWorld,
  maxAnisotropy = 4
): WorldHandles {
  const stopVisuals: StopVisual[] = [];
  const socialPads: SocialPadVisual[] = [];
  const animatedSpinners: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[] = [];
  const clouds: THREE.Group[] = [];
  const f1Lights: THREE.MeshStandardMaterial[] = [];
  let emergencyBeaconLight: THREE.MeshStandardMaterial | null = null;
  let emergencyBeaconPivot: THREE.Group | null = null;

  const confettiParticles: {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    rotVel: THREE.Vector3;
    life: number;
  }[] = [];

  // 1. Vast Sunlit Ground Plane (600 x 600)
  const groundTex = createGroundTexture(maxAnisotropy);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.94,
    metalness: 0.02
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 2. Doubled Road Network
  buildRoadNetwork(scene, maxAnisotropy);

  // 3. Central Roundabout (with solid island collider) & 3D Full Name "BARRY HARGAN"
  buildCentralRoundabout(scene, propWorld, animatedSpinners);
  buildSpawnWelcomeAndLetters(scene, propWorld, maxAnisotropy);

  // 4. Career Stop Landmarks, Enlarged Off-Track Billboards & On-Track Detector Pads
  for (const stop of CAREER_STOPS) {
    const visual = buildCareerStopLandmark(
      scene,
      propWorld,
      stop,
      maxAnisotropy,
      animatedSpinners,
      f1Lights,
      (pivot, mat) => {
        emergencyBeaconPivot = pivot;
        emergencyBeaconLight = mat;
      }
    );
    stopVisuals.push(visual);
  }

  // 5. Enlarged Mini-Games, Skills Park & Attractions
  buildSoccerPitch(scene, propWorld);
  buildBowlingAlley(scene, propWorld);
  const skillsHandles = buildSkillsPark(scene, propWorld, maxAnisotropy);
  buildStuntRamps(scene, propWorld);
  const speedTrap = buildSpeedTrapGate(scene, maxAnisotropy);
  buildD20Monument(scene, propWorld, animatedSpinners);
  buildScenicPond(scene, propWorld);
  buildSocialSignposts(scene, propWorld, socialPads, maxAnisotropy);
  buildPerimeterDecor(scene, propWorld, animatedSpinners, clouds);

  const confettiGeo = new THREE.BoxGeometry(0.32, 0.32, 0.06);
  const confettiColors = [0x38bdf8, 0xfacc15, 0xef4444, 0x22c55e, 0xa855f7];

  const triggerConfetti = (origin: THREE.Vector3, colorHex?: number): void => {
    for (let i = 0; i < 42; i++) {
      const color =
        colorHex && i % 2 === 0
          ? colorHex
          : confettiColors[i % confettiColors.length];
      const mat = new THREE.MeshBasicMaterial({ color });
      const mesh = new THREE.Mesh(confettiGeo, mat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 3,
        origin.y + 1.5 + Math.random() * 2,
        origin.z + (Math.random() - 0.5) * 3
      );
      scene.add(mesh);
      confettiParticles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          9 + Math.random() * 11,
          (Math.random() - 0.5) * 16
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12
        ),
        life: 2.4 + Math.random() * 0.8
      });
    }
  };

  const updateAnimations = (elapsed: number, dt: number): void => {
    skillsHandles.updateSkillsAnimations(elapsed, dt);

    for (const item of animatedSpinners) {
      item.obj.rotation[item.axis] += item.speed * dt;
    }

    for (const sv of stopVisuals) {
      const pulse = 1 + Math.sin(elapsed * 3.2 + sv.stop.order) * 0.06;
      sv.padRing.scale.set(pulse, pulse, 1);
      sv.beaconBeam.rotation.y += dt * 0.6;
    }

    if (f1Lights.length === 5) {
      const cycle = elapsed % 5.5;
      for (let i = 0; i < 5; i++) {
        const active = cycle > i * 0.65 && cycle < 4.2;
        f1Lights[i].emissiveIntensity = active ? 2.6 : 0.15;
      }
    }

    if (emergencyBeaconPivot && emergencyBeaconLight) {
      emergencyBeaconPivot.rotation.y += dt * 5.5;
      emergencyBeaconLight.emissiveIntensity = 1.2 + Math.sin(elapsed * 8) * 0.8;
    }

    for (const c of clouds) {
      c.position.x += dt * 1.4;
      if (c.position.x > 190) {
        c.position.x = -190;
      }
    }

    for (let i = confettiParticles.length - 1; i >= 0; i--) {
      const cp = confettiParticles[i];
      cp.life -= dt;
      cp.vel.y -= 16 * dt;
      cp.mesh.position.addScaledVector(cp.vel, dt);
      cp.mesh.rotation.x += cp.rotVel.x * dt;
      cp.mesh.rotation.y += cp.rotVel.y * dt;
      cp.mesh.rotation.z += cp.rotVel.z * dt;
      if (cp.life <= 0 || cp.mesh.position.y < 0.05) {
        scene.remove(cp.mesh);
        (cp.mesh.material as THREE.Material).dispose();
        confettiParticles.splice(i, 1);
      }
    }

    if (speedTrap.cooldown > 0) {
      speedTrap.cooldown = Math.max(0, speedTrap.cooldown - dt);
    }
  };

  return {
    stopVisuals,
    socialPads,
    speedTrap,
    triggerConfetti,
    updateAnimations
  };
}

function createGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#df9e6c';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 2200; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 1 + Math.random() * 2.5;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,210,0.14)' : 'rgba(165,98,55,0.12)';
      ctx.fillRect(x, y, r, r);
    }

    ctx.strokeStyle = 'rgba(148, 88, 52, 0.08)';
    ctx.lineWidth = 1;
    for (let p = 0; p < 512; p += 64) {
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
  tex.repeat.set(44, 44);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRoadNetwork(scene: THREE.Scene, maxAnisotropy: number): void {
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x263142,
    roughness: 0.88,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -0.5,
    polygonOffsetUnits: -0.5
  });
  const dashMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.82,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });

  const addRoadSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width = 11.5
  ): void => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const group = new THREE.Group();
    group.position.set((x1 + x2) * 0.5, 0.03, (z1 + z2) * 0.5);
    group.rotation.y = angle;

    const curbGeo = new THREE.PlaneGeometry(width + 1.0, len);
    curbGeo.rotateX(-Math.PI / 2);
    const curb = new THREE.Mesh(curbGeo, curbMat);
    curb.position.y = -0.005;
    curb.receiveShadow = true;
    group.add(curb);

    const roadGeo = new THREE.PlaneGeometry(width, len);
    roadGeo.rotateX(-Math.PI / 2);
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.receiveShadow = true;
    group.add(road);

    const dashCount = Math.max(1, Math.floor(len / 5.4));
    const dashGeo = new THREE.PlaneGeometry(0.32, 2.4);
    dashGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < dashCount; i++) {
      const zOff = -len * 0.5 + 2.7 + i * 5.4;
      if (zOff < len * 0.5 - 1.5) {
        const dash = new THREE.Mesh(dashGeo, dashMat);
        dash.position.set(0, 0.015, zOff);
        group.add(dash);
      }
    }

    scene.add(group);
  };

  // Central Roundabout (r = 16 .. 28.5)
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(16.0, 28.2, 64).rotateX(-Math.PI / 2),
    roadMat
  );
  outerRing.position.y = 0.035;
  outerRing.receiveShadow = true;
  scene.add(outerRing);

  const ringCurb = new THREE.Mesh(
    new THREE.RingGeometry(15.5, 28.7, 64).rotateX(-Math.PI / 2),
    curbMat
  );
  ringCurb.position.y = 0.025;
  scene.add(ringCurb);

  // Spokes from Central Roundabout
  addRoadSegment(0, 25, 0, 102, 11.5); // South past Spawn & Bowling Alley
  addRoadSegment(0, -25, 0, -98, 11.5); // North past Soccer Pitch
  addRoadSegment(-25, 0, -98, 0, 11.5); // West past Skills Park & RocketFlair
  addRoadSegment(25, 0, 98, 0, 11.5); // East through Speed Trap to ESO

  // Grand Career Ring Road connecting all 6 doubled stops
  const ringNodes: [number, number][] = [
    [-84, 68],
    [-108, -28],
    [-56, -100],
    [56, -100],
    [108, -20],
    [80, 72],
    [0, 72],
    [-84, 68]
  ];
  for (let i = 0; i < ringNodes.length - 1; i++) {
    const [x1, z1] = ringNodes[i];
    const [x2, z2] = ringNodes[i + 1];
    addRoadSegment(x1, z1, x2, z2, 11.5);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(6.3, 28).rotateX(-Math.PI / 2),
      roadMat
    );
    disc.position.set(x1, 0.032, z1);
    disc.receiveShadow = true;
    scene.add(disc);
  }

  // F1 Checkered Red/White Kerbs along Red Bull approach
  const kerbRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 });
  const kerbWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  for (let i = 0; i < 12; i++) {
    const k = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.16, 1.1),
      i % 2 === 0 ? kerbRed : kerbWhite
    );
    k.position.set(36 + i * 2.5, 0.08, 78.5);
    k.receiveShadow = true;
    scene.add(k);
  }

  // Large, Readable Painted Ground Control & Direction Decals
  addPaintedGroundDecal(scene, 0, 56.5, 19, 3.8, 'WASD / ARROWS TO DRIVE', '#f8fafc', maxAnisotropy);
  addPaintedGroundDecal(scene, 0, 60.5, 19, 3.0, 'SHIFT = NITRO  •  SPACE = DRIFT  •  J = JUMP', '#38bdf8', maxAnisotropy);
  addPaintedGroundDecal(scene, -38, 70, 12, 3.0, '← 2016 ULSTER', '#c084fc', maxAnisotropy);
  addPaintedGroundDecal(scene, 38, 65, 13, 3.0, '2025+ RED BULL →', '#f87171', maxAnisotropy);
  addPaintedGroundDecal(scene, -58, 9, 10, 2.8, '↓ SKILLS PARK', '#38bdf8', maxAnisotropy);
}

function addPaintedGroundDecal(
  scene: THREE.Scene,
  x: number,
  z: number,
  w: number,
  h: number,
  text: string,
  color: string,
  maxAnisotropy: number
): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    ctx.font = '800 58px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2, 980);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.048, z);
  scene.add(mesh);
}

function buildCentralRoundabout(
  scene: THREE.Scene,
  propWorld: PropWorld,
  spinners: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[]
): void {
  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(15.5, 16.0, 0.6, 48),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 })
  );
  island.position.set(0, 0.3, 0);
  island.receiveShadow = true;
  scene.add(island);

  const grass = new THREE.Mesh(
    new THREE.CylinderGeometry(14.5, 14.5, 0.65, 48),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 })
  );
  grass.position.set(0, 0.32, 0);
  grass.receiveShadow = true;
  scene.add(grass);

  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 4.0, 2.0, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
  );
  ped.position.set(0, 1.5, 0);
  ped.castShadow = true;
  scene.add(ped);

  const arcaneRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.85, 0.14, 10, 32),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.7
    })
  );
  arcaneRing.rotation.x = Math.PI / 2;
  arcaneRing.position.set(0, 2.55, 0);
  scene.add(arcaneRing);

  const d20Spinner = new THREE.Group();
  d20Spinner.position.set(0, 5.5, 0);
  scene.add(d20Spinner);

  const fallbackCore = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.3, 0),
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.4,
      flatShading: true,
      roughness: 0.3,
      metalness: 0.4
    })
  );
  fallbackCore.castShadow = true;
  d20Spinner.add(fallbackCore);

  const d20Loader = new GLTFLoader();
  d20Loader.load('models/D20.glb', (gltf) => {
    const d20 = gltf.scene;
    d20.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(d20);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
    d20.scale.setScalar(5.4 / maxDim);

    d20.updateMatrixWorld(true);
    const normBox = new THREE.Box3().setFromObject(d20);
    const center = new THREE.Vector3();
    normBox.getCenter(center);
    d20.position.sub(center);

    d20.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    const tiltWrap = new THREE.Group();
    tiltWrap.rotation.set(0.28, 0, 0.22);
    tiltWrap.add(d20);

    d20Spinner.remove(fallbackCore);
    fallbackCore.geometry.dispose();
    (fallbackCore.material as THREE.Material).dispose();
    d20Spinner.add(tiltWrap);
  });

  spinners.push({ obj: d20Spinner, axis: 'y', speed: 0.72 });

  // Solid collider for the entire central roundabout raised island
  propWorld.addStaticCircle(0, 0, 15.8);
}

function buildSpawnWelcomeAndLetters(
  scene: THREE.Scene,
  propWorld: PropWorld,
  maxAnisotropy: number
): void {
  // Welcome Arch over South Avenue at z = 51 (pillars clear of 11.5m road)
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  for (const px of [-8.8, 8.8]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.6, 1.1), pillarMat);
    pillar.position.set(px, 3.8, 51);
    pillar.castShadow = true;
    scene.add(pillar);
    propWorld.addStaticBox(px, 51, 0.65, 0.65);
  }

  const bannerTex = createBannerTexture(
    'BARRY HARGAN',
    'SOFTWARE ENGINEER  •  DRIVE THROUGH MY CAREER',
    '#0f172a',
    '#38bdf8',
    maxAnisotropy
  );
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(18.8, 3.2, 0.65),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.45 })
  );
  banner.position.set(0, 7.6, 51.45);
  banner.castShadow = true;
  scene.add(banner);

  // Full 3D Extruded Knockable Letters: "BARRY" (z=42) & "HARGAN" (z=35)
  const fontLoader = new FontLoader();
  fontLoader.load(
    'fonts/helvetiker_bold.typeface.json',
    (font) => {
      spawn3DNameRow(scene, propWorld, font, 'BARRY', 42, 3.8, [
        0x38bdf8,
        0x0ea5e9,
        0xf59e0b,
        0xef4444,
        0x22c55e
      ]);
      spawn3DNameRow(scene, propWorld, font, 'HARGAN', 35, 3.7, [
        0xa855f7,
        0x38bdf8,
        0xfacc15,
        0x10b981,
        0xf97316,
        0xef4444
      ]);
    },
    undefined,
    () => {
      // Fallback block letters if font fails to load
      ['B', 'A', 'R', 'R', 'Y'].forEach((ch, idx) => {
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 2.4, 1.2),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 })
        );
        block.position.set(-7.2 + idx * 3.6, 1.2, 41);
        block.castShadow = true;
        scene.add(block);
        propWorld.addDynamicProp(block, {
          radius: 1.4,
          halfHeight: 1.2,
          mass: 0.85,
          restitution: 0.45,
          kind: 'letter'
        });
      });
    }
  );
}

function spawn3DNameRow(
  scene: THREE.Scene,
  propWorld: PropWorld,
  font: Font,
  word: string,
  z: number,
  spacing: number,
  palette: number[]
): void {
  const chars = word.split('');
  const startX = -((chars.length - 1) * spacing) * 0.5;

  chars.forEach((ch, idx) => {
    const geo = new TextGeometry(ch, {
      font,
      size: 3.1,
      depth: 0.95,
      curveSegments: 8,
      bevelEnabled: true,
      bevelThickness: 0.16,
      bevelSize: 0.11,
      bevelSegments: 3
    });
    geo.computeBoundingBox();
    const box = geo.boundingBox;
    if (box) {
      const cx = (box.min.x + box.max.x) * 0.5;
      const cy = (box.min.y + box.max.y) * 0.5;
      const cz = (box.min.z + box.max.z) * 0.5;
      geo.translate(-cx, -cy, -cz);
    }

    const color = palette[idx % palette.length];
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.32,
      metalness: 0.25
    });
    const mesh = new THREE.Mesh(geo, mat);
    const halfH = box ? (box.max.y - box.min.y) * 0.5 : 1.65;
    mesh.position.set(startX + idx * spacing, halfH, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    propWorld.addDynamicProp(mesh, {
      radius: 1.38,
      halfHeight: halfH,
      mass: 0.85,
      restitution: 0.48,
      kind: 'letter'
    });
  });
}

function buildCareerStopLandmark(
  scene: THREE.Scene,
  propWorld: PropWorld,
  stop: CareerStop,
  maxAnisotropy: number,
  spinners: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[],
  f1Lights: THREE.MeshStandardMaterial[],
  setEmergencyBeacon: (pivot: THREE.Group, mat: THREE.MeshStandardMaterial) => void
): StopVisual {
  const group = new THREE.Group();
  group.position.set(stop.pos.x, 0, stop.pos.z);
  scene.add(group);

  // Keep detector pad ON the track at stop.pos; move buildings & billboards clearly OFF the track
  const dirOut = new THREE.Vector2(stop.pos.x, stop.pos.z).normalize();
  const tangentX = -dirOut.y;
  const tangentZ = dirOut.x;
  const buildLocalX = dirOut.x * 18.5;
  const buildLocalZ = dirOut.y * 18.5;

  const landmarkGroup = new THREE.Group();
  landmarkGroup.position.set(buildLocalX, 0, buildLocalZ);
  landmarkGroup.lookAt(stop.pos.x, 0, stop.pos.z);
  group.add(landmarkGroup);

  const landmarkYaw = Math.atan2(-dirOut.x, -dirOut.y);
  const accentColor = new THREE.Color(stop.accentHex);

  // Ground Detector Pad (ON the track)
  const padMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide
  });
  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(5.2, 6.3, 40).rotateX(-Math.PI / 2),
    padMat
  );
  padRing.position.y = 0.06;
  group.add(padRing);

  const innerPad = new THREE.Mesh(
    new THREE.CircleGeometry(5.1, 36).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.16,
      depthWrite: false
    })
  );
  innerPad.position.y = 0.055;
  group.add(innerPad);

  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.25, 1.15, 7.5, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  beaconBeam.position.set(0, 3.8, 0);
  group.add(beaconBeam);

  // Enlarged Career Billboard placed cleanly OFF the asphalt track on outer shoulder
  const billboard = createCareerBillboard(stop, maxAnisotropy);
  const bbSide = stop.id === 'redbull' ? -1 : 1;
  const bbLocalX = dirOut.x * 15.5 + tangentX * 11.2 * bbSide;
  const bbLocalZ = dirOut.y * 15.5 + tangentZ * 11.2 * bbSide;
  billboard.position.set(bbLocalX, 0, bbLocalZ);
  group.add(billboard);
  const bbYaw = Math.atan2(-bbLocalX, -bbLocalZ);
  billboard.rotation.y = bbYaw;

  propWorld.addStaticOBB(stop.pos.x + bbLocalX, stop.pos.z + bbLocalZ, 4.9, 0.75, bbYaw);

  // Build unique scaled-up 3D themed landmarks
  if (stop.id === 'ulster') {
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(10.0, 5.6, 6.4), brickMat);
    hall.position.y = 2.8;
    hall.castShadow = true;
    landmarkGroup.add(hall);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 9.6, 3.2), stoneMat);
    tower.position.set(0, 4.8, 0);
    tower.castShadow = true;
    landmarkGroup.add(tower);

    const capBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.6, 1.1, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    capBase.position.y = 10.1;
    landmarkGroup.add(capBase);

    const capBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.28, 4.6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    capBoard.position.y = 10.8;
    capBoard.rotation.y = Math.PI / 4;
    landmarkGroup.add(capBoard);

    const tassel = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 1.6, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xfacc15 })
    );
    tassel.position.set(1.8, 10.1, 1.5);
    landmarkGroup.add(tassel);

    propWorld.addStaticOBB(stop.pos.x + buildLocalX, stop.pos.z + buildLocalZ, 5.2, 3.4, landmarkYaw);
  } else if (stop.id === 'rocketflair') {
    const domeBase = new THREE.Mesh(
      new THREE.CylinderGeometry(5.0, 5.5, 1.6, 22),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
    );
    domeBase.position.y = 0.8;
    domeBase.castShadow = true;
    landmarkGroup.add(domeBase);

    const domeGlass = new THREE.Mesh(
      new THREE.SphereGeometry(4.4, 22, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.35,
        roughness: 0.2,
        metalness: 0.3
      })
    );
    domeGlass.position.y = 1.5;
    landmarkGroup.add(domeGlass);

    const rocket = new THREE.Group();
    rocket.position.set(5.2, 0, 1.5);
    const rBody = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.2, 5.6, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    rBody.position.y = 3.2;
    rBody.castShadow = true;
    rocket.add(rBody);
    const rNose = new THREE.Mesh(
      new THREE.ConeGeometry(1.0, 2.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xef4444 })
    );
    rNose.position.y = 7.1;
    rocket.add(rNose);
    landmarkGroup.add(rocket);

    propWorld.addStaticCircle(stop.pos.x + buildLocalX, stop.pos.z + buildLocalZ, 6.2);
  } else if (stop.id === 'civica') {
    const civicWall = new THREE.Mesh(
      new THREE.BoxGeometry(9.8, 5.8, 6.2),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 })
    );
    civicWall.position.y = 2.9;
    civicWall.castShadow = true;
    landmarkGroup.add(civicWall);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(10.4, 0.65, 6.8),
      new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.5 })
    );
    roof.position.y = 6.1;
    landmarkGroup.add(roof);

    const cloudPivot = new THREE.Group();
    cloudPivot.position.set(0, 9.0, 0);
    const azureMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25
    });
    for (const [cx, cy, cz, r] of [
      [0, 0.4, 0, 1.6],
      [-1.5, 0, 0.3, 1.2],
      [1.5, 0, -0.3, 1.2]
    ]) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), azureMat);
      puff.position.set(cx, cy, cz);
      cloudPivot.add(puff);
    }
    landmarkGroup.add(cloudPivot);
    spinners.push({ obj: cloudPivot, axis: 'y', speed: 0.65 });

    propWorld.addStaticOBB(stop.pos.x + buildLocalX, stop.pos.z + buildLocalZ, 5.4, 3.6, landmarkYaw);
  } else if (stop.id === 'marmalade') {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(11.0, 0.45, 7.6),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 })
    );
    board.position.y = 0.22;
    board.receiveShadow = true;
    landmarkGroup.add(board);

    const greenHouseMat = new THREE.MeshStandardMaterial({ color: 0x16a34a });
    for (const hx of [-3.2, -1.2]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 1.5), greenHouseMat);
      h.position.set(hx, 1.3, -1.1);
      h.castShadow = true;
      landmarkGroup.add(h);
    }
    const hotel = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 3.0, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xdc2626 })
    );
    hotel.position.set(2.1, 1.95, -1.1);
    hotel.castShadow = true;
    landmarkGroup.add(hotel);

    const loco = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.5, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b })
    );
    loco.position.set(0, 1.2, 2.0);
    loco.castShadow = true;
    landmarkGroup.add(loco);
    const chimney = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.26, 1.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e293b })
    );
    chimney.position.set(1.1, 2.4, 2.0);
    landmarkGroup.add(chimney);

    // 2 Knockable Giant Dice placed off-road on inner shoulder
    for (const side of [-2.8, 2.8]) {
      const diceTex = createCrateTexture('6', '#f8fafc', '#0f172a', maxAnisotropy);
      const dice = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 2.1, 2.1),
        new THREE.MeshStandardMaterial({ map: diceTex, roughness: 0.4 })
      );
      dice.position.set(
        stop.pos.x - dirOut.x * 11.5 + tangentX * side,
        1.05,
        stop.pos.z - dirOut.y * 11.5 + tangentZ * side
      );
      dice.castShadow = true;
      scene.add(dice);
      propWorld.addDynamicProp(dice, {
        radius: 1.2,
        halfHeight: 1.05,
        mass: 0.85,
        restitution: 0.5,
        kind: 'dice'
      });
    }

    propWorld.addStaticOBB(stop.pos.x + buildLocalX, stop.pos.z + buildLocalZ, 5.7, 4.0, landmarkYaw);
  } else if (stop.id === 'eso') {
    const hq = new THREE.Mesh(
      new THREE.BoxGeometry(9.8, 6.2, 7.0),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
    );
    hq.position.y = 3.1;
    hq.castShadow = true;
    landmarkGroup.add(hq);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(10.0, 0.8, 7.2),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6 })
    );
    stripe.position.y = 5.1;
    landmarkGroup.add(stripe);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 0.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x334155 })
    );
    pad.position.set(0, 6.28, 0);
    landmarkGroup.add(pad);

    const beaconPivot = new THREE.Group();
    beaconPivot.position.set(3.2, 6.8, 2.1);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0xef4444,
      emissiveIntensity: 1.4
    });
    const beaconBulb = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.9, 12), beaconMat);
    beaconPivot.add(beaconBulb);
    landmarkGroup.add(beaconPivot);
    setEmergencyBeacon(beaconPivot, beaconMat);

    propWorld.addStaticOBB(stop.pos.x + buildLocalX, stop.pos.z + buildLocalZ, 5.2, 3.8, landmarkYaw);
  } else if (stop.id === 'redbull') {
    const garage = new THREE.Mesh(
      new THREE.BoxGeometry(11.6, 5.6, 6.8),
      new THREE.MeshStandardMaterial({ color: 0x162447, roughness: 0.45 })
    );
    garage.position.y = 2.8;
    garage.castShadow = true;
    landmarkGroup.add(garage);

    const bullStripe = new THREE.Mesh(
      new THREE.BoxGeometry(11.8, 0.75, 7.0),
      new THREE.MeshStandardMaterial({ color: 0xfacc15 })
    );
    bullStripe.position.y = 4.8;
    landmarkGroup.add(bullStripe);

    const gantry = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 0.9, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    gantry.position.set(0, 7.0, 3.4);
    landmarkGroup.add(gantry);

    for (let i = 0; i < 5; i++) {
      const lMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 1.5
      });
      f1Lights.push(lMat);
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), lMat);
      pod.position.set(-2.4 + i * 1.2, 7.0, 3.72);
      landmarkGroup.add(pod);
    }

    // Large 2026 Oracle Red Bull Racing RB22 F1 Car pointed at track pad & banked 45° on wedge plinth
    const podX = dirOut.x * 16.5 + tangentX * 13.5;
    const podZ = dirOut.y * 16.5 + tangentZ * 13.5;
    const podiumYaw = Math.atan2(-podX, -podZ);

    const podiumGroup = new THREE.Group();
    podiumGroup.position.set(podX, 0, podZ);
    podiumGroup.rotation.y = podiumYaw;
    group.add(podiumGroup);

    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(2.65, 0);
    wedgeShape.lineTo(-1.25, 3.9);
    wedgeShape.lineTo(-1.25, 0);
    wedgeShape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
      depth: 15.4,
      bevelEnabled: false
    });
    wedgeGeo.translate(0, 0, -7.7);

    const podiumWedge = new THREE.Mesh(
      wedgeGeo,
      new THREE.MeshStandardMaterial({ color: 0x162447, roughness: 0.5, metalness: 0.2 })
    );
    podiumWedge.receiveShadow = true;
    podiumWedge.castShadow = true;
    podiumGroup.add(podiumWedge);

    const slopeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(Math.SQRT2 * 3.9, 0.14, 15.6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 })
    );
    slopeTrim.position.set(0.7, 1.95, 0);
    slopeTrim.rotation.z = -Math.PI / 4;
    podiumGroup.add(slopeTrim);

    const rb22TiltGroup = new THREE.Group();
    rb22TiltGroup.position.set(2.55, 0.1, 0);
    rb22TiltGroup.rotation.z = -Math.PI / 4;
    podiumGroup.add(rb22TiltGroup);

    const rb22Loader = new GLTFLoader();
    rb22Loader.load('models/2026_redbull_rb22.glb', (gltf) => {
      const rb22 = gltf.scene;
      rb22.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(rb22);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = 13.8 / Math.max(size.x, size.z, 0.001);
      rb22.scale.setScalar(scale);

      rb22.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(rb22);
      const center = new THREE.Vector3();
      scaledBox.getCenter(center);
      rb22.position.x -= scaledBox.max.x;
      rb22.position.y -= scaledBox.min.y;
      rb22.position.z -= center.z;

      rb22.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });

      rb22TiltGroup.add(rb22);
    });

    podiumGroup.updateMatrixWorld(true);
    const wedgeWorldCenter = podiumGroup.localToWorld(new THREE.Vector3(0.7, 0, 0));
    propWorld.addStaticOBB(wedgeWorldCenter.x, wedgeWorldCenter.z, 2.5, 8.0, podiumYaw);

    // Knockable F1 Tire Stack placed off-road on the -tangent side of the garage
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    const tireGeo = new THREE.TorusGeometry(0.75, 0.32, 10, 18);
    tireGeo.rotateX(Math.PI / 2);
    for (let t = 0; t < 4; t++) {
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.position.set(
        stop.pos.x + dirOut.x * 12.2 + tangentX * (-2.2 - (t % 2) * 2.0),
        0.4 + Math.floor(t / 2) * 0.7,
        stop.pos.z + dirOut.y * 12.2 + tangentZ * (-2.2 - (t % 2) * 2.0)
      );
      tire.castShadow = true;
      scene.add(tire);
      propWorld.addDynamicProp(tire, {
        radius: 1.0,
        halfHeight: 0.36,
        mass: 0.75,
        restitution: 0.6,
        kind: 'tire'
      });
    }

    propWorld.addStaticOBB(stop.pos.x + buildLocalX, stop.pos.z + buildLocalZ, 6.2, 3.8, landmarkYaw);
  }

  return {
    stop,
    padRing,
    padRingMat: padMat,
    beaconBeam,
    visited: false
  };
}

function createCareerBillboard(stop: CareerStop, maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();

  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4, roughness: 0.5 });
  for (const px of [-3.6, 3.6]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.8, 10), postMat);
    post.position.set(px, 1.4, 0);
    post.castShadow = true;
    group.add(post);
  }
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.22, 0.32), postMat);
  crossbar.position.set(0, 2.68, 0);
  crossbar.castShadow = true;
  group.add(crossbar);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;

  const drawBoard = (logoImg?: HTMLImageElement): void => {
    if (!ctx) return;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = stop.accentHex;
    ctx.fillRect(0, 0, canvas.width, 30);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);

    ctx.fillStyle = stop.accentHex;
    ctx.fillRect(54, 66, 250, 62);
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stop.yearTag, 179, 98);

    if (logoImg && logoImg.naturalWidth > 0) {
      ctx.fillStyle = stop.logoDarkBg ? '#020617' : '#ffffff';
      ctx.fillRect(670, 58, 300, 108);
      const ratio = Math.min(266 / logoImg.naturalWidth, 84 / logoImg.naturalHeight);
      const dw = logoImg.naturalWidth * ratio;
      const dh = logoImg.naturalHeight * ratio;
      ctx.drawImage(logoImg, 670 + (300 - dw) / 2, 58 + (108 - dh) / 2, dw, dh);
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 60px Inter, system-ui, sans-serif';
    ctx.fillText(stop.company, 54, 232, 916);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 40px Inter, system-ui, sans-serif';
    ctx.fillText(stop.role, 54, 312, 916);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 32px Inter, system-ui, sans-serif';
    ctx.fillText(stop.location, 54, 384, 916);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 28px Inter, system-ui, sans-serif';
    ctx.fillText('DRIVE ONTO TRACK PAD TO VIEW CV DETAILS →', 54, 504);

    tex.needsUpdate = true;
  };

  drawBoard();

  if (stop.logo) {
    const img = new Image();
    img.onload = () => drawBoard(img);
    img.src = stop.logo;
  }

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 5.4, 0.38),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
  );
  board.position.set(0, 5.4, 0.25);
  board.castShadow = true;
  group.add(board);

  return group;
}

function buildSoccerPitch(scene: THREE.Scene, propWorld: PropWorld): void {
  const cx = 0;
  const cz = -56;
  const pitchW = 26;
  const pitchL = 34;

  const turf = new THREE.Mesh(
    new THREE.PlaneGeometry(pitchW, pitchL).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -1
    })
  );
  turf.position.set(cx, 0.04, cz);
  turf.receiveShadow = true;
  scene.add(turf);

  const lineMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    polygonOffset: true,
    polygonOffsetFactor: -2
  });
  const centerCircle = new THREE.Mesh(
    new THREE.RingGeometry(3.6, 3.95, 32).rotateX(-Math.PI / 2),
    lineMat
  );
  centerCircle.position.set(cx, 0.05, cz);
  scene.add(centerCircle);

  const halfLine = new THREE.Mesh(
    new THREE.PlaneGeometry(pitchW - 1.2, 0.3).rotateX(-Math.PI / 2),
    lineMat
  );
  halfLine.position.set(cx, 0.05, cz);
  scene.add(halfLine);

  const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const netMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    wireframe: true,
    transparent: true,
    opacity: 0.48
  });
  const goals: GoalBox[] = [];

  for (const dir of [-1, 1]) {
    const gz = cz + dir * 16.0;
    const goalGroup = new THREE.Group();
    goalGroup.position.set(cx, 0, gz);

    for (const gx of [-4.4, 4.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3.4, 10), postMat);
      post.position.set(gx, 1.7, 0);
      post.castShadow = true;
      goalGroup.add(post);
      propWorld.addStaticCircle(cx + gx, gz, 0.45);
    }

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 9.0, 10), postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 3.4, 0);
    goalGroup.add(crossbar);

    const net = new THREE.Mesh(new THREE.BoxGeometry(8.6, 3.3, 2.2), netMat);
    net.position.set(0, 1.65, dir * 1.15);
    goalGroup.add(net);

    // Solid side & back net colliders so cars/balls bounce off goal frames
    propWorld.addStaticBox(cx - 4.4, gz + dir * 1.15, 0.35, 1.15);
    propWorld.addStaticBox(cx + 4.4, gz + dir * 1.15, 0.35, 1.15);
    propWorld.addStaticBox(cx, gz + dir * 2.25, 4.4, 0.35);

    scene.add(goalGroup);

    goals.push({
      minX: cx - 4.2,
      maxX: cx + 4.2,
      minZ: dir < 0 ? gz - 2.1 : gz - 0.1,
      maxZ: dir < 0 ? gz + 0.1 : gz + 2.1,
      maxY: 3.4
    });
  }

  const ballTex = createSoccerBallTexture();
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(1.45, 22, 18),
    new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.5 })
  );
  ball.position.set(cx, 1.45, cz);
  ball.castShadow = true;
  scene.add(ball);

  const soccerProp = propWorld.addDynamicProp(ball, {
    radius: 1.45,
    halfHeight: 1.45,
    mass: 0.75,
    restitution: 0.78,
    kind: 'ball'
  });

  propWorld.registerSoccer(soccerProp, goals);
}

function buildBowlingAlley(scene: THREE.Scene, propWorld: PropWorld): void {
  const cx = 0;
  const cz = 110;

  const lane = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 0.12, 26),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35 })
  );
  lane.position.set(cx, 0.06, cz);
  lane.receiveShadow = true;
  scene.add(lane);

  // Solid raised gutter rails & backstop wall with static box colliders
  const gutterMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  for (const gx of [-5.1, 5.1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.45, 26), gutterMat);
    rail.position.set(cx + gx, 0.22, cz);
    rail.castShadow = true;
    scene.add(rail);
    propWorld.addStaticBox(cx + gx, cz, 0.45, 13.0);
  }
  const backstop = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.6, 0.7), gutterMat);
  backstop.position.set(cx, 0.8, cz + 13.2);
  backstop.castShadow = true;
  scene.add(backstop);
  propWorld.addStaticBox(cx, cz + 13.2, 5.4, 0.5);

  const pinBodyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const pinStripeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
  const pins: DynamicProp[] = [];
  let rowZ = cz + 6.5;
  for (let row = 0; row < 4; row++) {
    const pinsInRow = row + 1;
    const startX = cx - (pinsInRow - 1) * 0.78;
    for (let i = 0; i < pinsInRow; i++) {
      const pinGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.38, 1.7, 10),
        pinBodyMat
      );
      body.castShadow = true;
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.28, 0.28, 10),
        pinStripeMat
      );
      stripe.position.y = 0.28;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), pinBodyMat);
      head.position.y = 0.88;
      pinGroup.add(body, stripe, head);

      pinGroup.position.set(startX + i * 1.56, 0.92, rowZ);
      scene.add(pinGroup);

      pins.push(
        propWorld.addDynamicProp(pinGroup, {
          radius: 0.44,
          halfHeight: 0.9,
          mass: 0.55,
          restitution: 0.55,
          kind: 'pin'
        })
      );
    }
    rowZ += 1.45;
  }

  const bBall = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 20, 16),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2, metalness: 0.4 })
  );
  bBall.position.set(cx, 1.15, cz - 7.5);
  bBall.castShadow = true;
  scene.add(bBall);
  const ballProp = propWorld.addDynamicProp(bBall, {
    radius: 1.15,
    halfHeight: 1.15,
    mass: 1.5,
    restitution: 0.5,
    kind: 'ball'
  });

  propWorld.registerBowling(pins, ballProp);
}

function buildStuntRamps(scene: THREE.Scene, propWorld: PropWorld): void {
  const ramps = [
    { x: -34, z: -30, width: 7.5, length: 12.0, height: 3.0, yaw: Math.PI * 0.25 },
    { x: 34, z: -46, width: 7.5, length: 12.0, height: 3.0, yaw: Math.PI },
    { x: -30, z: 86, width: 7.5, length: 12.0, height: 3.0, yaw: Math.PI * 0.5 },
    { x: 46, z: 56, width: 7.5, length: 12.0, height: 3.0, yaw: -Math.PI * 0.25 }
  ];

  const rampTex = createRampChevronTexture();
  const rampMat = new THREE.MeshStandardMaterial({
    map: rampTex,
    roughness: 0.6
  });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 });

  for (const r of ramps) {
    propWorld.addRamp(r);

    const shape = new THREE.Shape();
    shape.moveTo(-r.length * 0.5, 0);
    shape.lineTo(r.length * 0.5, 0);
    shape.lineTo(r.length * 0.5, r.height);
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: r.width,
      bevelEnabled: false
    });
    geom.translate(0, 0, -r.width * 0.5);
    geom.rotateY(-Math.PI / 2);

    const mesh = new THREE.Mesh(geom, [rampMat, sideMat]);
    mesh.position.set(r.x, 0.02, r.z);
    mesh.rotation.y = r.yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function buildSpeedTrapGate(scene: THREE.Scene, maxAnisotropy: number): SpeedTrapGate {
  const x = 64;
  const z = 0;

  const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4 });
  for (const pz of [-7.4, 7.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 6.4, 10), postMat);
    post.position.set(x, 3.2, z + pz);
    post.castShadow = true;
    scene.add(post);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;

  const drawSpeed = (kmh: number | null, isRecord: boolean): void => {
    if (!ctx) return;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, 768, 224);
    ctx.strokeStyle = isRecord ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 758, 214);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '800 32px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isRecord ? 'NEW SPEED RECORD!' : 'LIVE SPEED TRAP', 384, 60);

    ctx.fillStyle = isRecord ? '#facc15' : '#38bdf8';
    ctx.font = '800 84px Inter, system-ui, sans-serif';
    ctx.fillText(kmh !== null ? `${kmh} KM/H` : 'DRIVE THROUGH', 384, 156);
    tex.needsUpdate = true;
  };
  drawSpeed(null, false);

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 3.2, 14.2),
    new THREE.MeshStandardMaterial({ map: tex, emissive: 0x0f172a, roughness: 0.3 })
  );
  board.position.set(x, 6.2, z);
  board.castShadow = true;
  scene.add(board);

  return {
    x,
    z,
    halfWidth: 7.0,
    cooldown: 0,
    updateReadout: (kmh: number, isRecord: boolean) => drawSpeed(kmh, isRecord)
  };
}

function buildD20Monument(
  scene: THREE.Scene,
  propWorld: PropWorld,
  spinners: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[]
): void {
  const x = -36;
  const z = 66;
  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(2.4, 3.0, 1.9, 8),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
  );
  ped.position.set(x, 0.95, z);
  ped.castShadow = true;
  scene.add(ped);

  const d20 = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.2, 0),
    new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.35,
      flatShading: true,
      roughness: 0.3,
      metalness: 0.3
    })
  );
  d20.position.set(x, 4.3, z);
  d20.castShadow = true;
  scene.add(d20);
  spinners.push({ obj: d20, axis: 'y', speed: 0.75 });
  propWorld.addStaticCircle(x, z, 3.1);
}

function buildScenicPond(scene: THREE.Scene, propWorld: PropWorld): void {
  const x = 42;
  const z = -32;

  const water = new THREE.Mesh(
    new THREE.CircleGeometry(9.5, 36).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      roughness: 0.15,
      metalness: 0.25
    })
  );
  water.position.set(x, 0.04, z);
  scene.add(water);

  const dock = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.3, 6.8),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
  );
  dock.position.set(x, 0.22, z + 7.4);
  dock.castShadow = true;
  scene.add(dock);

  const lilyMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7 });
  for (const [lx, lz] of [
    [-3.4, -2.2],
    [3.8, 1.8],
    [-2.2, 3.5]
  ]) {
    const lily = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 12), lilyMat);
    lily.position.set(x + lx, 0.08, z + lz);
    scene.add(lily);
  }

  const duckBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.65, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfacc15 })
  );
  duckBody.position.set(x - 0.8, 0.52, z - 0.8);
  scene.add(duckBody);

  propWorld.addStaticCircle(x, z, 8.8);
}

function buildSocialSignposts(
  scene: THREE.Scene,
  propWorld: PropWorld,
  socialPads: SocialPadVisual[],
  maxAnisotropy: number
): void {
  for (const sign of SOCIAL_SIGNS) {
    const pad = new THREE.Mesh(
      new THREE.RingGeometry(2.3, 2.9, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(sign.colorHex),
        transparent: true,
        opacity: 0.88
      })
    );
    pad.position.set(sign.pos.x, 0.055, sign.pos.z);
    scene.add(pad);

    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 2.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155 })
    );
    post.position.set(sign.pos.x, 1.15, sign.pos.z - 3.6);
    post.castShadow = true;
    scene.add(post);

    const tex = createBannerTexture(sign.label, sign.subtitle, '#0f172a', sign.colorHex, maxAnisotropy);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 2.3, 0.25),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 })
    );
    board.position.set(sign.pos.x, 3.4, sign.pos.z - 3.35);
    board.castShadow = true;
    scene.add(board);

    propWorld.addStaticBox(sign.pos.x, sign.pos.z - 3.6, 3.1, 0.35);
    socialPads.push({ sign, padMesh: pad });
  }
}

function buildPerimeterDecor(
  scene: THREE.Scene,
  propWorld: PropWorld,
  spinners: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[],
  clouds: THREE.Group[]
): void {
  // Visible Perimeter Fence Posts around WORLD_ARENA_LIMIT
  const fenceLimit = WORLD_ARENA_LIMIT + 1.5;
  const fencePostGeo = new THREE.BoxGeometry(0.55, 1.6, 0.55);
  const fencePostMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });

  for (let p = -fenceLimit; p <= fenceLimit; p += 14) {
    for (const [fx, fz] of [
      [p, -fenceLimit],
      [p, fenceLimit],
      [-fenceLimit, p],
      [fenceLimit, p]
    ]) {
      const post = new THREE.Mesh(fencePostGeo, fencePostMat);
      post.position.set(fx, 0.8, fz);
      scene.add(post);
    }
  }
  for (const [rx, rz, rw, rd] of [
    [0, -fenceLimit, fenceLimit * 2, 0.35],
    [0, fenceLimit, fenceLimit * 2, 0.35],
    [-fenceLimit, 0, 0.35, fenceLimit * 2],
    [fenceLimit, 0, 0.35, fenceLimit * 2]
  ]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.28, rd), railMat);
    rail.position.set(rx, 1.25, rz);
    scene.add(rail);
  }

  // Pine Trees (pine_tree_single_01.glb) placed strictly around the outer edge of the map (none on track area)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });

  const turbineCoords: [number, number][] = [
    [-138, -134],
    [138, -134],
    [140, 132],
    [-138, 132]
  ];
  const treeCoords: [number, number][] = [];
  const tryAddEdgeTree = (x: number, z: number): void => {
    for (const [wx, wz] of turbineCoords) {
      if (Math.hypot(x - wx, z - wz) < 10.5) return;
    }
    // Keep clear behind RocketFlair (-108, -28) and ESO (108, -20) outer landmarks
    if (x < -126 && z > -46 && z < -8 && x > -142) return;
    if (x > 126 && z > -42 && z < 4 && x < 142) return;
    for (const [ex, ez] of treeCoords) {
      if (Math.hypot(x - ex, z - ez) < 7.5) return;
    }
    treeCoords.push([x, z]);
  };

  // Outer perimeter ring (x or z near ±148)
  for (let p = -146; p <= 146; p += 14) {
    const j1 = Math.sin(p * 0.37) * 2.2;
    const j2 = Math.cos(p * 0.43) * 2.2;
    tryAddEdgeTree(p + j1, -148 + j2);
    tryAddEdgeTree(p - j2, 148 + j1);
    tryAddEdgeTree(-148 + j1, p - j2);
    tryAddEdgeTree(148 + j2, p + j1);
  }

  // Second staggered perimeter row (x or z near ±137)
  for (let p = -132; p <= 132; p += 18) {
    const j1 = Math.cos(p * 0.29) * 2.4;
    const j2 = Math.sin(p * 0.51) * 2.4;
    tryAddEdgeTree(p + 6 + j1, -137 + j2);
    tryAddEdgeTree(p - 6 - j2, 137 + j1);
    tryAddEdgeTree(-137 + j1, p + 6 - j2);
    tryAddEdgeTree(137 + j2, p - 6 + j1);
  }

  const treeSlots: { group: THREE.Group; placeholder: THREE.Group; targetHeight: number; yaw: number }[] = [];

  for (let i = 0; i < treeCoords.length; i++) {
    const [tx, tz] = treeCoords[i];
    const scale = 1.25 + (i % 3) * 0.3;
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);

    const placeholder = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.38 * scale, 0.55 * scale, 2.2 * scale, 7), trunkMat);
    trunk.position.y = 1.1 * scale;
    trunk.castShadow = true;
    placeholder.add(trunk);

    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(2.0 * scale, 4.6 * scale, 7),
      i % 2 === 0 ? leafMat1 : leafMat2
    );
    crown.position.y = 3.9 * scale;
    crown.castShadow = true;
    placeholder.add(crown);

    tree.add(placeholder);
    scene.add(tree);
    propWorld.addStaticCircle(tx, tz, 1.15);

    treeSlots.push({
      group: tree,
      placeholder,
      targetHeight: 10.5 + (i % 4) * 1.4,
      yaw: (i * 1.37) % (Math.PI * 2)
    });
  }

  const treeLoader = new GLTFLoader();
  treeLoader.load('models/pine_tree_single_01.glb', (gltf) => {
    const template = gltf.scene;
    template.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(template);
    const size = new THREE.Vector3();
    box.getSize(size);
    const unitScale = 1.0 / Math.max(size.y, 0.001);
    template.scale.setScalar(unitScale);

    template.updateMatrixWorld(true);
    const normBox = new THREE.Box3().setFromObject(template);
    const center = new THREE.Vector3();
    normBox.getCenter(center);
    template.position.x -= center.x;
    template.position.z -= center.z;
    template.position.y -= normBox.min.y;

    template.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && (m as THREE.MeshStandardMaterial).map) {
            (m as THREE.MeshStandardMaterial).alphaTest = 0.4;
            m.side = THREE.DoubleSide;
          }
        }
      }
    });

    const normalizedTemplate = new THREE.Group();
    normalizedTemplate.add(template);

    for (const slot of treeSlots) {
      slot.group.remove(slot.placeholder);
      slot.placeholder.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry?.dispose();
        }
      });

      const clone = normalizedTemplate.clone();
      clone.scale.setScalar(slot.targetHeight);
      clone.rotation.y = slot.yaw;
      slot.group.add(clone);
    }
  });

  // Rotating Wind Turbines on Outer Ridges
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const bladeGeo = new THREE.BoxGeometry(0.5, 5.2, 0.16);
  for (const [wx, wz] of turbineCoords) {
    const turbine = new THREE.Group();
    turbine.position.set(wx, 0, wz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.72, 15, 10), towerMat);
    pole.position.y = 7.5;
    pole.castShadow = true;
    turbine.add(pole);

    const hub = new THREE.Group();
    hub.position.set(0, 14.6, 0.6);
    for (let b = 0; b < 3; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(bladeGeo, towerMat);
      blade.position.y = 2.6;
      bladeWrap.add(blade);
      hub.add(bladeWrap);
    }
    turbine.add(hub);
    scene.add(turbine);
    spinners.push({ obj: hub, axis: 'z', speed: 1.5 });
    propWorld.addStaticCircle(wx, wz, 1.0);
  }

  // Knockable Traffic Cones around Central Roundabout diagonal quadrants (clear of spokes)
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
  const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 });
  const coneAngles = [
    Math.PI * 0.25 - 0.16,
    Math.PI * 0.25 + 0.16,
    Math.PI * 0.75 - 0.16,
    Math.PI * 0.75 + 0.16,
    Math.PI * 1.25 - 0.16,
    Math.PI * 1.25 + 0.16,
    Math.PI * 1.75 - 0.16,
    Math.PI * 1.75 + 0.16
  ];
  for (const angle of coneAngles) {
    const cx = Math.cos(angle) * 30.5;
    const cz = Math.sin(angle) * 30.5;
    const coneGroup = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 1.1), coneMat);
    base.position.y = -0.46;
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 10), coneMat);
    body.position.y = 0.14;
    body.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.26, 10), coneBaseMat);
    stripe.position.y = 0.16;
    coneGroup.add(base, body, stripe);
    coneGroup.position.set(cx, 0.6, cz);
    scene.add(coneGroup);

    propWorld.addDynamicProp(coneGroup, {
      radius: 0.62,
      halfHeight: 0.6,
      mass: 0.4,
      restitution: 0.5,
      kind: 'cone'
    });
  }

  // Drifting Low-Poly Clouds
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    transparent: true,
    opacity: 0.85
  });
  for (let c = 0; c < 10; c++) {
    const cg = new THREE.Group();
    cg.position.set(-165 + c * 36, 36 + (c % 3) * 6, -115 + (c % 5) * 55);
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(3.8 - p * 0.5, 10, 8), cloudMat);
      puff.position.set((p - 1) * 3.0, p === 1 ? 1.0 : 0, 0);
      puff.scale.set(1.4, 0.7, 1);
      cg.add(puff);
    }
    scene.add(cg);
    clouds.push(cg);
  }
}

function createBannerTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 288;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 1024, 288);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, 1010, 274);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 72px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 512, 108, 940);

    ctx.fillStyle = accentColor;
    ctx.font = '700 34px Inter, system-ui, sans-serif';
    ctx.fillText(subtitle, 512, 202, 940);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrateTexture(
  label: string,
  bgColor: string,
  textColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 14;
    ctx.strokeRect(10, 10, 236, 236);

    ctx.fillStyle = textColor;
    ctx.font = label.length > 4 ? '800 48px Inter, system-ui, sans-serif' : '800 84px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, 132, 210);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRampChevronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#facc15';
    for (let y = 0; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(20, y + 48);
      ctx.lineTo(128, y + 10);
      ctx.lineTo(236, y + 48);
      ctx.lineTo(236, y + 62);
      ctx.lineTo(128, y + 24);
      ctx.lineTo(20, y + 62);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoccerBallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 128);
    ctx.fillStyle = '#0f172a';
    for (let x = 16; x < 256; x += 64) {
      for (let y = 24; y < 128; y += 64) {
        ctx.beginPath();
        ctx.arc(x + ((y / 64) % 2) * 24, y, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
