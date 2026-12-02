import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CAR_PRESETS, CarPreset } from './career-data';

export interface WheelPivot {
  spinPivot: THREE.Group;
  steerPivot?: THREE.Group;
  radius: number;
}

export interface CarRig {
  root: THREE.Group;
  chassis: THREE.Group;
  switchCar: (preset: CarPreset) => void;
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
  initialPreset: CarPreset = CAR_PRESETS[0],
  onModelLoaded?: (preset: CarPreset) => void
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
  const headlightBeams: THREE.Mesh[] = [];
  const antennaPivot = new THREE.Group();

  const proceduralWheels = buildProceduralCar(
    proceduralBody,
    brakeMaterials,
    boostFlames,
    antennaPivot
  );
  let wheelPivots: WheelPivot[] = proceduralWheels;

  // Shared headlight ground cones & boost/horn effects attached to chassis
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
    headlightBeams.push(beam);
  }

  const hornRingGeo = new THREE.RingGeometry(1.6, 2.0, 32);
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

  const loadPreset = (preset: CarPreset): void => {
    const seq = ++loadSeq;
    loader.load(
      preset.modelUrl,
      (gltf) => {
        if (seq !== loadSeq) return;

        // Dispose and clear previous GLB model & split wheel pivots
        while (glbContainer.children.length > 0) {
          const child = glbContainer.children[0];
          glbContainer.remove(child);
          disposeObject3D(child);
        }

        const model = gltf.scene;
        const helperNodes: THREE.Object3D[] = [];
        model.traverse((obj) => {
          if (obj !== model && /colider|collider/i.test(obj.name)) {
            helperNodes.push(obj);
          }
        });
        for (const helper of helperNodes) {
          helper.removeFromParent();
          disposeObject3D(helper);
        }
        model.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);

        const maxHoriz = Math.max(size.x, size.z, 0.001);
        const scale = preset.targetLength / maxHoriz;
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

        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
          }
        });

        glbContainer.add(model);
        glbContainer.updateMatrixWorld(true);

        const glbWheels = rigWheelsForModel(model, glbContainer);

        glbContainer.visible = true;
        proceduralBody.visible = false;
        wheelPivots = glbWheels.length > 0 ? glbWheels : [];

        // Align headlight cones and twin exhaust boost flames to active car bumpers
        const alignedBox = new THREE.Box3().setFromObject(glbContainer);
        for (let i = 0; i < headlightBeams.length; i++) {
          const side = i === 0 ? -0.68 : 0.68;
          headlightBeams[i].position.set(side, 0.48, alignedBox.max.z + 1.9);
        }
        for (let i = 0; i < boostFlames.length; i++) {
          const flame = boostFlames[i];
          const side = i === 0 ? -0.34 : 0.34;
          flame.position.set(side, 0.32, alignedBox.min.z - 0.18);
          chassis.add(flame);
        }

        onModelLoaded?.(preset);
      },
      undefined,
      () => {
        if (seq !== loadSeq) return;
        glbContainer.visible = false;
        proceduralBody.visible = true;
        wheelPivots = proceduralWheels;
      }
    );
  };

  loadPreset(initialPreset);

  let wheelAngle = 0;
  let flameTime = 0;
  let currentSteerVisual = 0;

  return {
    root,
    chassis,
    switchCar: (preset) => loadPreset(preset),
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
      chassis.rotation.x = THREE.MathUtils.lerp(chassis.rotation.x, pitch, Math.min(1, dt * 12));
      chassis.rotation.z = THREE.MathUtils.lerp(chassis.rotation.z, roll, Math.min(1, dt * 12));
      chassis.scale.set(
        1 + (1 - squishY) * 0.35,
        squishY,
        1 + (1 - squishY) * 0.25
      );

      antennaPivot.rotation.x = THREE.MathUtils.clamp(-speed * 0.025, -0.55, 0.35);
      antennaPivot.rotation.z = THREE.MathUtils.clamp(roll * 2.2, -0.5, 0.5);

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

      const brakeIntensity = isBraking ? 2.4 : 0.45;
      for (const mat of brakeMaterials) {
        mat.emissiveIntensity = brakeIntensity;
      }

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

function isWheelNodeName(name: string): boolean {
  if (!name || /stwheel|steering/i.test(name)) return false;
  return (
    /wheel_tire/i.test(name) ||
    /^circle\.?\d+/i.test(name) ||
    /^body_unref_unblend\.?00[1-4]$/i.test(name) ||
    /^(FL|FR|RL|RR)$/i.test(name) ||
    /wheel/i.test(name)
  );
}

function isRb22WheelMaterialMesh(obj: THREE.Object3D): boolean {
  if (!(obj as THREE.Mesh).isMesh) return false;
  const mesh = obj as THREE.Mesh;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return mats.some((m) => !!m && /wheel_hub|sidewall/i.test(m.name));
}

function rigWheelsForModel(model: THREE.Group, glbContainer: THREE.Group): WheelPivot[] {
  const wheelCandidates: THREE.Object3D[] = [];
  const collect = (node: THREE.Object3D): void => {
    if (node !== model && (isWheelNodeName(node.name) || isRb22WheelMaterialMesh(node))) {
      wheelCandidates.push(node);
      return;
    }
    for (const child of node.children) {
      collect(child);
    }
  };
  collect(model);

  const singleWheels: THREE.Object3D[] = [];
  const quadrantBuckets = new Map<string, THREE.Group>();
  const containerInv = glbContainer.matrixWorld.clone().invert();

  for (const candidate of wheelCandidates) {
    const box = new THREE.Box3().setFromObject(candidate);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const splitX = size.x > 0.95;
    const splitZ = size.z > 1.25;

    if (!splitX && !splitZ) {
      singleWheels.push(candidate);
    } else {
      const localCenter = glbContainer.worldToLocal(center.clone());
      splitMergedWheelNode(
        candidate,
        glbContainer,
        containerInv,
        splitX,
        splitZ,
        localCenter.z >= 0 ? 'F' : 'B',
        quadrantBuckets
      );
      candidate.removeFromParent();
    }
  }

  const allWheelGroups: THREE.Object3D[] = [...singleWheels, ...quadrantBuckets.values()];
  const pivots: WheelPivot[] = [];

  for (const wheelObj of allWheelGroups) {
    glbContainer.updateMatrixWorld(true);
    const wBox = new THREE.Box3().setFromObject(wheelObj);
    if (wBox.isEmpty()) continue;

    const wCenter = new THREE.Vector3();
    const wSize = new THREE.Vector3();
    wBox.getCenter(wCenter);
    wBox.getSize(wSize);

    const localCenter = glbContainer.worldToLocal(wCenter.clone());

    const steerPivot = new THREE.Group();
    steerPivot.position.copy(localCenter);
    glbContainer.add(steerPivot);

    const spinPivot = new THREE.Group();
    steerPivot.add(spinPivot);

    spinPivot.attach(wheelObj);

    const isFront = localCenter.z > 0;
    pivots.push({
      spinPivot,
      steerPivot: isFront ? steerPivot : undefined,
      radius: Math.max(0.28, wSize.y * 0.5)
    });
  }

  return pivots;
}

function splitMergedWheelNode(
  rootNode: THREE.Object3D,
  glbContainer: THREE.Group,
  containerInv: THREE.Matrix4,
  splitX: boolean,
  splitZ: boolean,
  defaultAxle: 'F' | 'B',
  buckets: Map<string, THREE.Group>
): void {
  const meshes: THREE.Mesh[] = [];
  rootNode.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshes.push(obj as THREE.Mesh);
    }
  });

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const centroid = new THREE.Vector3();

  for (const mesh of meshes) {
    const geom = mesh.geometry;
    const posAttr = geom.getAttribute('position');
    if (!posAttr) continue;

    const toContainer = containerInv.clone().multiply(mesh.matrixWorld);
    const indexAttr = geom.getIndex();
    const triCount = indexAttr ? indexAttr.count / 3 : posAttr.count / 3;

    const bucketIndices = new Map<string, number[]>();

    for (let t = 0; t < triCount; t++) {
      const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
      const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(toContainer);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(toContainer);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(toContainer);
      centroid.copy(vA).add(vB).add(vC).divideScalar(3);

      const side = splitX ? (centroid.x >= 0 ? 'L' : 'R') : 'C';
      const axle = splitZ ? (centroid.z >= 0 ? 'F' : 'B') : defaultAxle;
      const key = `${axle}${side}`;

      let arr = bucketIndices.get(key);
      if (!arr) {
        arr = [];
        bucketIndices.set(key, arr);
      }
      arr.push(i0, i1, i2);
    }

    const parent = mesh.parent;
    if (!parent) continue;

    for (const [key, vertIds] of bucketIndices.entries()) {
      const subGeo = buildSubGeometry(geom, vertIds);
      const subMesh = new THREE.Mesh(subGeo, mesh.material);
      subMesh.position.copy(mesh.position);
      subMesh.quaternion.copy(mesh.quaternion);
      subMesh.scale.copy(mesh.scale);
      subMesh.castShadow = true;
      subMesh.receiveShadow = true;

      parent.add(subMesh);
      subMesh.updateMatrixWorld(true);

      let group = buckets.get(key);
      if (!group) {
        group = new THREE.Group();
        glbContainer.add(group);
        buckets.set(key, group);
      }
      group.attach(subMesh);
    }
  }
}

function buildSubGeometry(
  source: THREE.BufferGeometry,
  vertexIndices: number[]
): THREE.BufferGeometry {
  const target = new THREE.BufferGeometry();
  const count = vertexIndices.length;

  for (const attrName of Object.keys(source.attributes)) {
    const srcAttr = source.getAttribute(attrName);
    if (!srcAttr) continue;
    const itemSize = srcAttr.itemSize;
    const outArray = new Float32Array(count * itemSize);

    for (let i = 0; i < count; i++) {
      const srcIdx = vertexIndices[i];
      outArray[i * itemSize] = srcAttr.getX(srcIdx);
      if (itemSize > 1) outArray[i * itemSize + 1] = srcAttr.getY(srcIdx);
      if (itemSize > 2) outArray[i * itemSize + 2] = srcAttr.getZ(srcIdx);
      if (itemSize > 3) outArray[i * itemSize + 3] = srcAttr.getW(srcIdx);
    }
    target.setAttribute(attrName, new THREE.BufferAttribute(outArray, itemSize));
  }

  return target;
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        m?.dispose();
      }
    }
  });
}

function buildProceduralCar(
  parent: THREE.Group,
  brakeMaterials: THREE.MeshStandardMaterial[],
  boostFlames: THREE.Mesh[],
  antennaPivot: THREE.Group
): WheelPivot[] {
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x162447,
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

  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.52, 3.55), bodyMat);
  lowerBody.position.set(0, 0.56, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  parent.add(lowerBody);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 0.45), accentRedMat);
  splitter.position.set(0, 0.32, 1.72);
  splitter.castShadow = true;
  parent.add(splitter);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 1.4), goldMat);
  stripe.position.set(0, 0.83, 1.05);
  parent.add(stripe);

  for (const sx of [-0.95, 0.95]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 2.2), accentSkyMat);
    skirt.position.set(sx, 0.34, 0);
    parent.add(skirt);
  }

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 1.65), bodyMat);
  cabin.position.set(0, 1.06, -0.22);
  cabin.castShadow = true;
  parent.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.44, 0.08), glassMat);
  windshield.position.set(0, 1.05, 0.62);
  windshield.rotation.x = -0.35;
  parent.add(windshield);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 1.2), glassMat);
  sideWindows.position.set(0, 1.08, -0.22);
  parent.add(sideWindows);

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

  antennaPivot.position.set(-0.4, 1.34, -0.75);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.65, 6), darkTrimMat);
  mast.position.y = 0.32;
  antennaPivot.add(mast);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), accentSkyMat);
  tip.position.y = 0.66;
  antennaPivot.add(tip);
  parent.add(antennaPivot);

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
