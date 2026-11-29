import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface WheelPivot {
  spinPivot: THREE.Group;
  steerPivot?: THREE.Group;
  radius: number;
}

export interface CarRig {
  root: THREE.Group;
  chassis: THREE.Group;
  switchModel: (kind: 'car' | 'race') => void;
  updateVisuals: (params: {
    dt: number;
    speed: number;
    steerAngle: number;
    isBraking: boolean;
    isBoosting: boolean;
    pitch: number;
    roll: number;
    squishY: number;
    hornPulse: number;
  }) => void;
}

export function createCarRig(
  scene: THREE.Scene,
  onModelLoaded?: (modelName: string) => void
): CarRig {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  scene.add(root);

  const proceduralBody = new THREE.Group();
  chassis.add(proceduralBody);

  const glbContainer = new THREE.Group();
  glbContainer.visible = false;
  chassis.add(glbContainer);

  const brakeMaterials: THREE.MeshStandardMaterial[] = [];
  const boostFlames: THREE.Mesh[] = [];
  let wheelPivots: WheelPivot[] = [];
  let antennaPivot = new THREE.Group();

  // Build crisp, Red Bull Racing-inspired stylized 3D car as immediate fallback
  const proceduralWheels = buildProceduralCar(
    proceduralBody,
    brakeMaterials,
    boostFlames,
    antennaPivot
  );
  wheelPivots = proceduralWheels;

  // Shared lights & boost/horn effects attached to chassis
  const headlightBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const beamGeo = new THREE.ConeGeometry(0.95, 4.2, 16, 1, true);
  beamGeo.rotateX(-Math.PI / 2);
  for (const side of [-0.62, 0.62]) {
    const beam = new THREE.Mesh(beamGeo, headlightBeamMat);
    beam.position.set(side, 0.45, 3.8);
    beam.scale.set(1, 0.35, 1);
    chassis.add(beam);
  }

  // Visual horn ring around car
  const hornRingGeo = new THREE.RingGeometry(1.5, 1.85, 32);
  hornRingGeo.rotateX(-Math.PI / 2);
  const hornRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const hornRing = new THREE.Mesh(hornRingGeo, hornRingMat);
  hornRing.position.y = 0.12;
  root.add(hornRing);

  const loader = new GLTFLoader();
  let loadSeq = 0;

  const loadGlbModel = (kind: 'car' | 'race'): void => {
    const seq = ++loadSeq;
    const url = kind === 'race' ? 'models/race.glb' : 'models/car.glb';
    loader.load(
      url,
      (gltf) => {
        if (seq !== loadSeq) return;

        // Clear any previous GLB children
        while (glbContainer.children.length > 0) {
          glbContainer.remove(glbContainer.children[0]);
        }

        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);

        const maxHoriz = Math.max(size.x, size.z, 0.001);
        const targetLength = kind === 'race' ? 3.8 : 3.5;
        const scale = targetLength / maxHoriz;
        model.scale.setScalar(scale);

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledSize = new THREE.Vector3();
        scaledBox.getSize(scaledSize);

        if (scaledSize.x > scaledSize.z * 1.1) {
          model.rotation.y = Math.PI / 2;
          model.updateMatrixWorld(true);
        }

        const finalBox = new THREE.Box3().setFromObject(model);
        const finalCenter = new THREE.Vector3();
        finalBox.getCenter(finalCenter);
        model.position.x -= finalCenter.x;
        model.position.z -= finalCenter.z;
        model.position.y -= finalBox.min.y;

        const glbWheels: WheelPivot[] = [];
        const wheelCandidates: THREE.Object3D[] = [];

        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          }
          if (obj.name.toLowerCase().includes('wheel')) {
            wheelCandidates.push(obj);
          }
        });

        for (const wheelObj of wheelCandidates) {
          const parent = wheelObj.parent;
          if (!parent) continue;
          const wBox = new THREE.Box3().setFromObject(wheelObj);
          const wCenter = new THREE.Vector3();
          const wSize = new THREE.Vector3();
          wBox.getCenter(wCenter);
          wBox.getSize(wSize);

          parent.updateMatrixWorld(true);
          const localCenter = parent.worldToLocal(wCenter.clone());

          const steerPivot = new THREE.Group();
          steerPivot.position.copy(localCenter);

          const spinPivot = new THREE.Group();
          steerPivot.add(spinPivot);

          wheelObj.position.sub(localCenter);
          parent.add(steerPivot);
          spinPivot.add(wheelObj);

          const isFront =
            wheelObj.name.toLowerCase().includes('front') || localCenter.z > 0;
          glbWheels.push({
            spinPivot,
            steerPivot: isFront ? steerPivot : undefined,
            radius: Math.max(0.28, wSize.y * 0.5)
          });
        }

        glbContainer.add(model);
        glbContainer.visible = true;
        proceduralBody.visible = false;

        if (glbWheels.length > 0) {
          wheelPivots = glbWheels;
        }

        const alignedBox = new THREE.Box3().setFromObject(glbContainer);
        for (let i = 0; i < boostFlames.length; i++) {
          const flame = boostFlames[i];
          const side = i === 0 ? -0.32 : 0.32;
          flame.position.set(side, 0.34, alignedBox.min.z - 0.18);
          chassis.add(flame);
        }

        onModelLoaded?.(kind === 'race' ? 'F1 Racer' : 'Sports Sedan');
      },
      undefined,
      () => {
        if (seq !== loadSeq) return;
        glbContainer.visible = false;
        proceduralBody.visible = true;
        wheelPivots = proceduralWheels;
        onModelLoaded?.('Stylized 3D Racer');
      }
    );
  };

  loadGlbModel('car');

  let wheelAngle = 0;
  let flameTime = 0;
  let currentSteerVisual = 0;

  return {
    root,
    chassis,
    switchModel: (kind) => loadGlbModel(kind),
    updateVisuals: ({
      dt,
      speed,
      steerAngle,
      isBraking,
      isBoosting,
      pitch,
      roll,
      squishY,
      hornPulse
    }) => {
      // Smooth body roll, pitch & landing squish
      chassis.rotation.x = THREE.MathUtils.lerp(chassis.rotation.x, pitch, Math.min(1, dt * 12));
      chassis.rotation.z = THREE.MathUtils.lerp(chassis.rotation.z, roll, Math.min(1, dt * 12));
      chassis.scale.set(
        1 + (1 - squishY) * 0.35,
        squishY,
        1 + (1 - squishY) * 0.25
      );

      // Antenna sway
      antennaPivot.rotation.x = THREE.MathUtils.clamp(-speed * 0.025, -0.55, 0.35);
      antennaPivot.rotation.z = THREE.MathUtils.clamp(roll * 2.2, -0.5, 0.5);

      // Wheel rotation & front steering
      currentSteerVisual = THREE.MathUtils.lerp(
        currentSteerVisual,
        steerAngle,
        Math.min(1, dt * 14)
      );
      wheelAngle += speed * dt * 1.35;
      for (const w of wheelPivots) {
        w.spinPivot.rotation.x = wheelAngle;
        if (w.steerPivot) {
          w.steerPivot.rotation.y = currentSteerVisual;
        }
      }

      // Brake lights
      const brakeIntensity = isBraking ? 2.4 : 0.45;
      for (const mat of brakeMaterials) {
        mat.emissiveIntensity = brakeIntensity;
      }

      // Boost flames
      flameTime += dt * 32;
      for (const flame of boostFlames) {
        if (isBoosting) {
          flame.visible = true;
          const flicker = 0.85 + Math.sin(flameTime) * 0.28;
          flame.scale.set(0.9 + Math.cos(flameTime) * 0.1, 0.9, 1.3 * flicker);
        } else {
          flame.visible = false;
        }
      }

      // Horn pulse visual ring
      if (hornPulse > 0.01) {
        const expand = 1 + (1 - hornPulse) * 3.5;
        hornRing.scale.set(expand, 1, expand);
        hornRingMat.opacity = hornPulse * 0.65;
      } else {
        hornRingMat.opacity = 0;
      }
    }
  };
}

function buildProceduralCar(
  parent: THREE.Group,
  brakeMaterials: THREE.MeshStandardMaterial[],
  boostFlames: THREE.Mesh[],
  antennaPivot: THREE.Group
): WheelPivot[] {
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x162447, // Deep Red Bull Racing navy
    roughness: 0.35,
    metalness: 0.35
  });
  const accentSkyMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.3,
    metalness: 0.25
  });
  const accentRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.35,
    metalness: 0.2
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.3,
    metalness: 0.4
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.8
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.7
  });

  // Lower chassis tub
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.52, 3.55), bodyMat);
  lowerBody.position.set(0, 0.56, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  parent.add(lowerBody);

  // Front nose & racing splitter
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 0.45), accentRedMat);
  splitter.position.set(0, 0.32, 1.72);
  splitter.castShadow = true;
  parent.add(splitter);

  // Racing stripe down hood
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 1.4), goldMat);
  stripe.position.set(0, 0.83, 1.05);
  parent.add(stripe);

  // Side aero skirts
  for (const sx of [-0.95, 0.95]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 2.2), accentSkyMat);
    skirt.position.set(sx, 0.34, 0);
    parent.add(skirt);
  }

  // Cabin / greenhouse
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 1.65), bodyMat);
  cabin.position.set(0, 1.06, -0.22);
  cabin.castShadow = true;
  parent.add(cabin);

  // Windshield & rear window
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.44, 0.08), glassMat);
  windshield.position.set(0, 1.05, 0.62);
  windshield.rotation.x = -0.35;
  parent.add(windshield);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 1.2), glassMat);
  sideWindows.position.set(0, 1.08, -0.22);
  parent.add(sideWindows);

  // Rear wing spoiler
  for (const wx of [-0.62, 0.62]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.2), darkTrimMat);
    strut.position.set(wx, 0.98, -1.52);
    strut.castShadow = true;
    parent.add(strut);
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.08, 0.38), accentRedMat);
  wing.position.set(0, 1.18, -1.56);
  wing.rotation.x = 0.12;
  wing.castShadow = true;
  parent.add(wing);

  // Headlights
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.5
  });
  for (const hx of [-0.64, 0.64]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), headMat);
    hl.position.set(hx, 0.6, 1.78);
    parent.add(hl);
  }

  // Tail / brake lights
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.45
  });
  brakeMaterials.push(tailMat);
  for (const tx of [-0.64, 0.64]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), tailMat);
    tl.position.set(tx, 0.62, -1.78);
    parent.add(tl);
  }

  // Twin exhausts & boost flame cones
  const flameGeo = new THREE.ConeGeometry(0.18, 0.9, 10);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9
  });
  for (const ex of [-0.38, 0.38]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.25, 10), darkTrimMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.35, -1.82);
    parent.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, 0.35, -2.25);
    flame.visible = false;
    parent.add(flame);
    boostFlames.push(flame);
  }

  // Flexible roof antenna
  antennaPivot.position.set(-0.4, 1.34, -0.75);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.65, 6), darkTrimMat);
  mast.position.y = 0.32;
  antennaPivot.add(mast);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), accentSkyMat);
  tip.position.y = 0.66;
  antennaPivot.add(tip);
  parent.add(antennaPivot);

  // 4 Wheels with steering pivots on front
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.25 });
  const tireGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.34, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const wheelPositions: { x: number; z: number; front: boolean }[] = [
    { x: -0.96, z: 1.08, front: true },
    { x: 0.96, z: 1.08, front: true },
    { x: -0.96, z: -1.08, front: false },
    { x: 0.96, z: -1.08, front: false }
  ];

  const wheels: WheelPivot[] = [];
  for (const wp of wheelPositions) {
    const steerPivot = wp.front ? new THREE.Group() : undefined;
    const spinPivot = new THREE.Group();

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinPivot.add(tire, rim);

    if (steerPivot) {
      steerPivot.position.set(wp.x, 0.38, wp.z);
      steerPivot.add(spinPivot);
      parent.add(steerPivot);
    } else {
      spinPivot.position.set(wp.x, 0.38, wp.z);
      parent.add(spinPivot);
    }

    wheels.push({ spinPivot, steerPivot, radius: 0.38 });
  }

  return wheels;
}
