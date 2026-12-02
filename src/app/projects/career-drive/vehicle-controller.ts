import * as THREE from 'three';
import { CAR_PRESETS, CarHandlingConfig, WORLD_ARENA_LIMIT } from './career-data';
import { CarRig } from './car-model';
import { PropWorld } from './physics-props';

export type CameraMode = 'isometric' | 'chase';

/** 1.0 (100% default) corresponds to 0.7x original camera distance (30% zoomed in). */
export const DEFAULT_ISO_ZOOM = 1.0;
export const MIN_ISO_ZOOM = 0.45;
export const MAX_ISO_ZOOM = 2.0;

const BASE_ISO_X = 19;
const BASE_ISO_Y = 21;
const BASE_ISO_Z = 24;
const BASE_ISO_HORIZ = Math.hypot(BASE_ISO_X, BASE_ISO_Z);
const BASE_ISO_RADIUS = Math.hypot(BASE_ISO_HORIZ, BASE_ISO_Y);
const DEFAULT_ISO_PITCH = Math.atan2(BASE_ISO_Y, BASE_ISO_HORIZ);
const MIN_ISO_PITCH = 0.22;
const MAX_ISO_PITCH = 1.32;

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boost: boolean;
  drift: boolean;
  jump: boolean;
}

export interface VehicleTelemetry {
  x: number;
  z: number;
  yaw: number;
  kmh: number;
  boostPct: number;
  airborne: boolean;
}

export class VehicleController {
  readonly pos = new THREE.Vector3(0, 0, 62);
  readonly vel = new THREE.Vector3();
  yaw = Math.PI; // Facing North (-Z) toward "BARRY HARGAN" 3D letters & Roundabout
  speed = 0;

  boostFuel = 100;
  private boostDepletedLock = false;
  private verticalVel = 0;
  private airborne = false;
  private squishY = 1;
  private steerAngle = 0;
  private hornPulse = 0;
  private skidCooldown = 0;
  private dustCooldown = 0;

  private handling: CarHandlingConfig = { ...CAR_PRESETS[0].handling };

  cameraMode: CameraMode = 'isometric';
  private isoZoom = DEFAULT_ISO_ZOOM;
  private targetIsoYawOffset = 0;
  private isoYawOffset = 0;
  private targetIsoPitch = DEFAULT_ISO_PITCH;
  private isoPitch = DEFAULT_ISO_PITCH;
  private readonly camPos = new THREE.Vector3(13.3, 15.7, 78.8);
  private readonly camLookAt = new THREE.Vector3(0, 0, 62);

  private readonly skidPool: THREE.Mesh[] = [];
  private skidIndex = 0;
  private readonly dustPool: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];

  private readonly arenaLimit = WORLD_ARENA_LIMIT;
  private readonly carRadius = 1.72;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly carRig: CarRig,
    private readonly propWorld: PropWorld,
    private readonly sunLight: THREE.DirectionalLight
  ) {
    this.carRig.root.position.copy(this.pos);
    this.carRig.root.rotation.y = this.yaw;

    const skidGeo = new THREE.PlaneGeometry(0.45, 0.9);
    skidGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 160; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2
      });
      const mesh = new THREE.Mesh(skidGeo, mat);
      mesh.position.y = 0.05;
      scene.add(mesh);
      this.skidPool.push(mesh);
    }
  }

  setHandling(config: CarHandlingConfig): void {
    this.handling = { ...config };
  }

  getHandling(): CarHandlingConfig {
    return { ...this.handling };
  }

  teleport(x: number, z: number, yaw: number): void {
    this.pos.set(x, 0.4, z);
    this.vel.set(0, 0, 0);
    this.speed = 0;
    this.verticalVel = 0;
    this.airborne = false;
    this.yaw = yaw;
    this.carRig.root.position.copy(this.pos);
    this.carRig.root.rotation.y = this.yaw;
  }

  triggerHorn(): void {
    this.hornPulse = 1;
  }

  cycleCamera(): CameraMode {
    this.cameraMode = this.cameraMode === 'isometric' ? 'chase' : 'isometric';
    return this.cameraMode;
  }

  setIsoZoom(zoom: number): number {
    this.isoZoom = THREE.MathUtils.clamp(zoom, MIN_ISO_ZOOM, MAX_ISO_ZOOM);
    return this.isoZoom;
  }

  getIsoZoom(): number {
    return this.isoZoom;
  }

  rotateIsoOrbit(deltaX: number, deltaY: number): void {
    if (this.cameraMode !== 'isometric') return;
    this.targetIsoYawOffset -= deltaX * 0.0065;
    while (this.targetIsoYawOffset > Math.PI) {
      this.targetIsoYawOffset -= Math.PI * 2;
      this.isoYawOffset -= Math.PI * 2;
    }
    while (this.targetIsoYawOffset < -Math.PI) {
      this.targetIsoYawOffset += Math.PI * 2;
      this.isoYawOffset += Math.PI * 2;
    }
    this.targetIsoPitch = THREE.MathUtils.clamp(
      this.targetIsoPitch + deltaY * 0.0055,
      MIN_ISO_PITCH,
      MAX_ISO_PITCH
    );
  }

  resetIsoOrbit(): void {
    this.targetIsoYawOffset = 0;
    this.targetIsoPitch = DEFAULT_ISO_PITCH;
  }

  isIsoOrbitRotated(): boolean {
    return (
      Math.abs(this.targetIsoYawOffset) > 0.015 ||
      Math.abs(this.targetIsoPitch - DEFAULT_ISO_PITCH) > 0.015
    );
  }

  step(
    dt: number,
    input: InputState,
    camera: THREE.PerspectiveCamera,
    onCollision?: (impactSpeed: number) => void
  ): VehicleTelemetry {
    const accelInput = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    const wantsBoost =
      input.boost && accelInput > 0 && !this.boostDepletedLock && this.boostFuel > 2;
    if (wantsBoost) {
      this.boostFuel = Math.max(0, this.boostFuel - dt * 28);
      if (this.boostFuel <= 1) {
        this.boostDepletedLock = true;
      }
    } else {
      this.boostFuel = Math.min(100, this.boostFuel + dt * 18);
      if (this.boostFuel > 24) {
        this.boostDepletedLock = false;
      }
    }

    const forwardX = Math.sin(this.yaw);
    const forwardZ = Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const h = this.handling;
    const maxSpeed = wantsBoost ? h.boostSpeed : h.topSpeed;
    const engineAccel = wantsBoost ? h.acceleration * 1.65 : h.acceleration;

    let forwardSpeed = this.vel.x * forwardX + this.vel.z * forwardZ;
    let lateralSpeed = this.vel.x * rightX + this.vel.z * rightZ;

    const isBraking =
      (accelInput < 0 && forwardSpeed > 1.5) || (input.drift && Math.abs(forwardSpeed) > 3);

    if (accelInput !== 0) {
      const accelMult = accelInput > 0 ? 1 : 0.72;
      forwardSpeed += accelInput * engineAccel * accelMult * dt;
    } else {
      forwardSpeed *= Math.pow(0.955, dt * 60);
    }

    forwardSpeed = THREE.MathUtils.clamp(forwardSpeed, -18, maxSpeed);

    // Turning & Drift responsiveness mapped from configurable handling
    const driftNorm = THREE.MathUtils.clamp(h.driftFactor / 100, 0, 1);
    const speedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 7, 0.15, 1);
    const reverseSign = forwardSpeed < -0.5 ? -1 : 1;
    const driftTurnMult = input.drift ? 1.24 + driftNorm * 0.3 : 1.0;
    const turnRate = h.turnSpeed * driftTurnMult;
    if (Math.abs(forwardSpeed) > 0.35 && steerInput !== 0) {
      this.yaw += steerInput * turnRate * speedFactor * reverseSign * dt;
    }

    const targetSteer = steerInput * 0.52;
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, Math.min(1, dt * 14));

    // High driftFactor keeps more lateral velocity so the car slides into drifts easily
    const normalGrip = THREE.MathUtils.lerp(0.76, 0.955, driftNorm);
    const handbrakeGrip = THREE.MathUtils.lerp(0.925, 0.985, driftNorm);
    const grip = input.drift ? handbrakeGrip : normalGrip;
    lateralSpeed *= Math.pow(grip, dt * 60);

    const newForwardX = Math.sin(this.yaw);
    const newForwardZ = Math.cos(this.yaw);
    const newRightX = Math.cos(this.yaw);
    const newRightZ = -Math.sin(this.yaw);

    this.vel.x = newForwardX * forwardSpeed + newRightX * lateralSpeed;
    this.vel.z = newForwardZ * forwardSpeed + newRightZ * lateralSpeed;

    const subSteps = this.speed > 18 ? 2 : 1;
    const subDt = dt / subSteps;
    let maxImpact = 0;

    for (let s = 0; s < subSteps; s++) {
      this.pos.x += this.vel.x * subDt;
      this.pos.z += this.vel.z * subDt;

      if (Math.abs(this.pos.x) > this.arenaLimit) {
        this.pos.x = Math.sign(this.pos.x) * this.arenaLimit;
        this.vel.x *= -0.5;
      }
      if (Math.abs(this.pos.z) > this.arenaLimit) {
        this.pos.z = Math.sign(this.pos.z) * this.arenaLimit;
        this.vel.z *= -0.5;
      }

      const impact = this.propWorld.resolveCarStaticCollisions(
        this.pos,
        this.vel,
        this.carRadius,
        this.yaw
      );
      if (impact > maxImpact) {
        maxImpact = impact;
      }
    }

    if (maxImpact > 3.5) {
      onCollision?.(maxImpact);
    }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.propWorld.step(dt, this.pos, this.vel, this.carRadius, this.speed);

    const groundInfo = this.propWorld.getGroundHeightAndSlope(
      this.pos.x,
      this.pos.z,
      newForwardX,
      newForwardZ,
      this.pos.y
    );

    if (input.jump && !this.airborne) {
      this.verticalVel = 10.5;
      this.airborne = true;
    }

    this.verticalVel -= 26 * dt;
    this.pos.y += this.verticalVel * dt;

    let targetSlopePitch = 0;
    if (this.pos.y <= groundInfo.height) {
      if (this.airborne && this.verticalVel < -5) {
        this.squishY = 0.78;
      }
      if (groundInfo.onRamp && forwardSpeed > 8 && groundInfo.slopePitch > 0.05) {
        this.verticalVel = Math.max(0, forwardSpeed * Math.sin(groundInfo.slopePitch));
      } else {
        this.verticalVel = 0;
      }
      this.pos.y = groundInfo.height;
      this.airborne = false;
      targetSlopePitch = -groundInfo.slopePitch;
    } else if (this.pos.y > groundInfo.height + 0.25) {
      this.airborne = true;
    }

    this.squishY = THREE.MathUtils.lerp(this.squishY, 1, Math.min(1, dt * 10));
    this.hornPulse = Math.max(0, this.hornPulse - dt * 1.9);

    const accelPitch = accelInput * -0.045;
    const cornerRoll = steerInput * THREE.MathUtils.clamp(forwardSpeed / 26, -1, 1) * 0.085;

    this.carRig.root.position.copy(this.pos);
    this.carRig.root.rotation.y = this.yaw;
    this.carRig.updateVisuals({
      dt,
      speed: forwardSpeed,
      steerAngle: this.steerAngle,
      isBraking,
      isBoosting: wantsBoost,
      pitch: targetSlopePitch + accelPitch,
      roll: cornerRoll,
      squishY: this.squishY,
      hornPulse: this.hornPulse
    });

    this.updateSkidsAndDust(
      dt,
      !this.airborne && (input.drift || Math.abs(lateralSpeed) > 2.6 || wantsBoost),
      wantsBoost,
      newForwardX,
      newForwardZ,
      newRightX,
      newRightZ
    );

    this.updateCamera(dt, camera, newForwardX, newForwardZ);
    this.sunLight.position.set(this.pos.x + 36, 54, this.pos.z + 28);
    this.sunLight.target.position.copy(this.pos);
    this.sunLight.target.updateMatrixWorld();

    return {
      x: this.pos.x,
      z: this.pos.z,
      yaw: this.yaw,
      kmh: Math.round(this.speed * 4.2),
      boostPct: Math.round(this.boostFuel),
      airborne: this.airborne
    };
  }

  private updateSkidsAndDust(
    dt: number,
    emitSkids: boolean,
    isBoosting: boolean,
    fx: number,
    fz: number,
    rx: number,
    rz: number
  ): void {
    this.skidCooldown -= dt;
    if (emitSkids && this.speed > 4 && this.skidCooldown <= 0) {
      this.skidCooldown = 0.045;
      for (const side of [-0.95, 0.95]) {
        const mesh = this.skidPool[this.skidIndex];
        this.skidIndex = (this.skidIndex + 1) % this.skidPool.length;
        mesh.position.set(
          this.pos.x - fx * 1.05 + rx * side,
          this.pos.y + 0.055,
          this.pos.z - fz * 1.05 + rz * side
        );
        mesh.rotation.y = this.yaw;
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0.32;
      }
    }

    for (const skid of this.skidPool) {
      const mat = skid.material as THREE.MeshBasicMaterial;
      if (mat.opacity > 0) {
        mat.opacity = Math.max(0, mat.opacity - dt * 0.055);
      }
    }

    this.dustCooldown -= dt;
    if (!this.airborne && this.speed > 7 && this.dustCooldown <= 0) {
      this.dustCooldown = isBoosting ? 0.03 : 0.08;
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(isBoosting ? 0.36 : 0.28, 6, 6),
        new THREE.MeshBasicMaterial({
          color: isBoosting ? 0x38bdf8 : 0xfde68a,
          transparent: true,
          opacity: 0.5
        })
      );
      puff.position.set(
        this.pos.x - fx * 1.7 + (Math.random() - 0.5) * 0.9,
        this.pos.y + 0.28,
        this.pos.z - fz * 1.7 + (Math.random() - 0.5) * 0.9
      );
      this.scene.add(puff);
      this.dustPool.push({
        mesh: puff,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2,
          1.4 + Math.random(),
          (Math.random() - 0.5) * 2
        ),
        life: 0.55
      });
    }

    for (let i = this.dustPool.length - 1; i >= 0; i--) {
      const dp = this.dustPool[i];
      dp.life -= dt;
      dp.mesh.position.addScaledVector(dp.vel, dt);
      dp.mesh.scale.addScalar(dt * 1.8);
      (dp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, dp.life * 0.8);
      if (dp.life <= 0) {
        this.scene.remove(dp.mesh);
        dp.mesh.geometry.dispose();
        (dp.mesh.material as THREE.Material).dispose();
        this.dustPool.splice(i, 1);
      }
    }
  }

  private updateCamera(
    dt: number,
    camera: THREE.PerspectiveCamera,
    fx: number,
    fz: number
  ): void {
    const desiredPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();

    if (this.cameraMode === 'isometric') {
      const orbitSmooth = 1 - Math.exp(-16 * dt);
      this.isoYawOffset = THREE.MathUtils.lerp(
        this.isoYawOffset,
        this.targetIsoYawOffset,
        orbitSmooth
      );
      this.isoPitch = THREE.MathUtils.lerp(this.isoPitch, this.targetIsoPitch, orbitSmooth);

      const distScale = 0.7 / this.isoZoom;
      const horizR = BASE_ISO_RADIUS * Math.cos(this.isoPitch) * distScale;
      const vertH = BASE_ISO_RADIUS * Math.sin(this.isoPitch) * distScale;
      const baseNx = BASE_ISO_X / BASE_ISO_HORIZ;
      const baseNz = BASE_ISO_Z / BASE_ISO_HORIZ;
      const cosY = Math.cos(this.isoYawOffset);
      const sinY = Math.sin(this.isoYawOffset);
      const dirX = baseNx * cosY + baseNz * sinY;
      const dirZ = -baseNx * sinY + baseNz * cosY;

      const lookAhead = Math.min(5.5, this.speed * 0.16) * Math.min(1.15, distScale);
      desiredLook.set(this.pos.x + fx * lookAhead, this.pos.y + 1.0, this.pos.z + fz * lookAhead);
      desiredPos.set(
        this.pos.x + dirX * horizR,
        this.pos.y + 1.0 + vertH,
        this.pos.z + dirZ * horizR
      );
    } else {
      desiredLook.set(this.pos.x + fx * 5.0, this.pos.y + 1.35, this.pos.z + fz * 5.0);
      desiredPos.set(this.pos.x - fx * 8.75, this.pos.y + 3.92, this.pos.z - fz * 8.75);
    }

    const smoothRate = this.cameraMode === 'isometric' ? 9.5 : 6.5;
    const smooth = 1 - Math.exp(-smoothRate * dt);
    this.camPos.lerp(desiredPos, smooth);
    this.camLookAt.lerp(desiredLook, smooth);

    camera.position.copy(this.camPos);
    camera.lookAt(this.camLookAt);
  }
}
