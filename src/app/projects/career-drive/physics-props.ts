import * as THREE from 'three';
import { WORLD_ARENA_LIMIT } from './career-data';

export type PropKind = 'pin' | 'ball' | 'crate' | 'cone' | 'letter' | 'dice' | 'tire';

export interface DynamicProp {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
  radius: number;
  halfHeight: number;
  mass: number;
  restitution: number;
  kind: PropKind;
  initialPos: THREE.Vector3;
  initialQuat: THREE.Quaternion;
  knocked: boolean;
}

export interface StaticCollider {
  type: 'circle' | 'box' | 'obb';
  x: number;
  z: number;
  radius?: number;
  halfW?: number;
  halfD?: number;
  cosYaw?: number;
  sinYaw?: number;
}

export interface RampDef {
  x: number;
  z: number;
  width: number;
  length: number;
  height: number;
  /** Direction vector angle (radians) along which the ramp rises from 0 to height */
  yaw: number;
}

export interface GoalBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface PropWorldCallbacks {
  onBowlingUpdate?: (knocked: number, total: number, isNewStrike: boolean) => void;
  onGoalScored?: (totalGoals: number, goalPosition: THREE.Vector3) => void;
  onPropHit?: (impactSpeed: number, kind: PropKind) => void;
}

export class PropWorld {
  readonly dynamicProps: DynamicProp[] = [];
  readonly staticColliders: StaticCollider[] = [];
  readonly ramps: RampDef[] = [];

  private bowlingPins: DynamicProp[] = [];
  private bowlingBall: DynamicProp | null = null;
  private lastKnockedPins = 0;
  private strikeAnnounced = false;

  private soccerBall: DynamicProp | null = null;
  private soccerGoals: GoalBox[] = [];
  private soccerGoalCooldown = 0;
  private goalsScored = 0;

  private readonly arenaLimit = WORLD_ARENA_LIMIT;
  private readonly gravity = 28;
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpAxis = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3(0, 1, 0);

  constructor(private readonly callbacks: PropWorldCallbacks = {}) {}

  addDynamicProp(
    mesh: THREE.Object3D,
    options: {
      radius: number;
      halfHeight: number;
      mass?: number;
      restitution?: number;
      kind: PropKind;
    }
  ): DynamicProp {
    const prop: DynamicProp = {
      mesh,
      pos: mesh.position.clone(),
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      radius: options.radius,
      halfHeight: options.halfHeight,
      mass: options.mass ?? 1,
      restitution: options.restitution ?? 0.45,
      kind: options.kind,
      initialPos: mesh.position.clone(),
      initialQuat: mesh.quaternion.clone(),
      knocked: false
    };
    this.dynamicProps.push(prop);
    return prop;
  }

  addStaticCircle(x: number, z: number, radius: number): void {
    this.staticColliders.push({ type: 'circle', x, z, radius });
  }

  addStaticBox(x: number, z: number, halfW: number, halfD: number): void {
    this.staticColliders.push({ type: 'box', x, z, halfW, halfD });
  }

  addStaticOBB(x: number, z: number, halfW: number, halfD: number, yaw: number): void {
    this.staticColliders.push({
      type: 'obb',
      x,
      z,
      halfW,
      halfD,
      cosYaw: Math.cos(yaw),
      sinYaw: Math.sin(yaw)
    });
  }

  addRamp(ramp: RampDef): void {
    this.ramps.push(ramp);
  }

  registerBowling(pins: DynamicProp[], ball: DynamicProp): void {
    this.bowlingPins = pins;
    this.bowlingBall = ball;
  }

  registerSoccer(ball: DynamicProp, goals: GoalBox[]): void {
    this.soccerBall = ball;
    this.soccerGoals = goals;
  }

  getGroundHeightAndSlope(
    x: number,
    z: number,
    carForwardX: number,
    carForwardZ: number,
    carY = 0
  ): { height: number; slopePitch: number; onRamp: boolean } {
    let bestHeight = 0;
    let bestPitch = 0;
    let onRamp = false;

    for (const ramp of this.ramps) {
      const dx = x - ramp.x;
      const dz = z - ramp.z;
      const dirX = Math.sin(ramp.yaw);
      const dirZ = Math.cos(ramp.yaw);
      const rightX = dirZ;
      const rightZ = -dirX;

      const localAlong = dx * dirX + dz * dirZ;
      const localAcross = dx * rightX + dz * rightZ;

      const halfLen = ramp.length * 0.5;
      const halfWid = ramp.width * 0.5;

      if (Math.abs(localAcross) <= halfWid && Math.abs(localAlong) <= halfLen) {
        const t = THREE.MathUtils.clamp((localAlong + halfLen) / ramp.length, 0, 1);
        const h = t * ramp.height;
        // Prevent snapping from ground onto the tall back/side of a ramp
        if (h - carY <= 0.9 && h >= bestHeight) {
          bestHeight = h;
          const rampSlopeAngle = Math.atan2(ramp.height, ramp.length);
          const alignment = dirX * carForwardX + dirZ * carForwardZ;
          bestPitch = rampSlopeAngle * alignment;
          onRamp = true;
        }
      }
    }

    return { height: bestHeight, slopePitch: bestPitch, onRamp };
  }

  resolveCarStaticCollisions(
    carPos: THREE.Vector3,
    carVel: THREE.Vector3,
    carRadius: number,
    carYaw = 0
  ): number {
    let maxImpact = 0;
    const fx = Math.sin(carYaw);
    const fz = Math.cos(carYaw);
    const bumperOffset = 0.98;
    const capsuleRadius = Math.max(1.12, carRadius * 0.72);

    // 2 passes across front bumper, rear bumper, and car center
    const offsets = [bumperOffset, -bumperOffset, 0];
    for (let pass = 0; pass < 2; pass++) {
      for (const off of offsets) {
        const r = off === 0 ? carRadius * 0.78 : capsuleRadius;
        const sx = carPos.x + fx * off;
        const sz = carPos.z + fz * off;

        for (const col of this.staticColliders) {
          const hit = this.resolveSphereAgainstCollider(sx, sz, r, col);
          if (hit) {
            carPos.x += hit.pushX;
            carPos.z += hit.pushZ;

            const vn = carVel.x * hit.nx + carVel.z * hit.nz;
            if (vn < 0) {
              maxImpact = Math.max(maxImpact, -vn);
              carVel.x -= 1.32 * vn * hit.nx;
              carVel.z -= 1.32 * vn * hit.nz;
              carVel.multiplyScalar(0.82);
            }
          }
        }
      }

      // Solid collision against vertical side/back faces of stunt ramps
      for (const ramp of this.ramps) {
        const dirX = Math.sin(ramp.yaw);
        const dirZ = Math.cos(ramp.yaw);
        const rightX = dirZ;
        const rightZ = -dirX;

        const dx = carPos.x - ramp.x;
        const dz = carPos.z - ramp.z;
        const localAlong = dx * dirX + dz * dirZ;
        const localAcross = dx * rightX + dz * rightZ;

        const halfLen = ramp.length * 0.5;
        const halfWid = ramp.width * 0.5;
        const closestAlong = THREE.MathUtils.clamp(localAlong, -halfLen, halfLen);
        const closestAcross = THREE.MathUtils.clamp(localAcross, -halfWid, halfWid);

        const diffAlong = localAlong - closestAlong;
        const diffAcross = localAcross - closestAcross;
        const distSq = diffAlong * diffAlong + diffAcross * diffAcross;
        const rampHitR = carRadius * 0.8;

        if (distSq < rampHitR * rampHitR) {
          const t = THREE.MathUtils.clamp((closestAlong + halfLen) / ramp.length, 0, 1);
          const rampHeightAtClosest = t * ramp.height;
          if (rampHeightAtClosest - carPos.y > 0.75) {
            let lnx = 0;
            let lnz = 0;
            let overlap = 0;
            if (distSq > 0.0001) {
              const d = Math.sqrt(distSq);
              lnz = diffAlong / d;
              lnx = diffAcross / d;
              overlap = rampHitR - d;
            } else {
              lnz = 1;
              overlap = rampHitR;
            }
            const wx = rightX * lnx + dirX * lnz;
            const wz = rightZ * lnx + dirZ * lnz;
            carPos.x += wx * overlap;
            carPos.z += wz * overlap;

            const vn = carVel.x * wx + carVel.z * wz;
            if (vn < 0) {
              maxImpact = Math.max(maxImpact, -vn);
              carVel.x -= 1.25 * vn * wx;
              carVel.z -= 1.25 * vn * wz;
              carVel.multiplyScalar(0.8);
            }
          }
        }
      }
    }

    return maxImpact;
  }

  private resolveSphereAgainstCollider(
    sx: number,
    sz: number,
    radius: number,
    col: StaticCollider
  ): { pushX: number; pushZ: number; nx: number; nz: number } | null {
    if (col.type === 'circle' && col.radius !== undefined) {
      const dx = sx - col.x;
      const dz = sz - col.z;
      const minDist = radius + col.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        return { pushX: nx * overlap, pushZ: nz * overlap, nx, nz };
      }
      return null;
    }

    if (col.type === 'box' && col.halfW !== undefined && col.halfD !== undefined) {
      const closestX = THREE.MathUtils.clamp(sx, col.x - col.halfW, col.x + col.halfW);
      const closestZ = THREE.MathUtils.clamp(sz, col.z - col.halfD, col.z + col.halfD);
      const dx = sx - closestX;
      const dz = sz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        let nx = 0;
        let nz = 0;
        let overlap = 0;
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
          overlap = radius - dist;
        } else {
          const penX = col.halfW - Math.abs(sx - col.x);
          const penZ = col.halfD - Math.abs(sz - col.z);
          if (penX < penZ) {
            nx = sx >= col.x ? 1 : -1;
            overlap = penX + radius;
          } else {
            nz = sz >= col.z ? 1 : -1;
            overlap = penZ + radius;
          }
        }
        return { pushX: nx * overlap, pushZ: nz * overlap, nx, nz };
      }
      return null;
    }

    if (
      col.type === 'obb' &&
      col.halfW !== undefined &&
      col.halfD !== undefined &&
      col.cosYaw !== undefined &&
      col.sinYaw !== undefined
    ) {
      const dxWorld = sx - col.x;
      const dzWorld = sz - col.z;
      // Rotate world offset into collider local space (-yaw)
      const lx = dxWorld * col.cosYaw - dzWorld * col.sinYaw;
      const lz = dxWorld * col.sinYaw + dzWorld * col.cosYaw;

      const closestX = THREE.MathUtils.clamp(lx, -col.halfW, col.halfW);
      const closestZ = THREE.MathUtils.clamp(lz, -col.halfD, col.halfD);
      const dlx = lx - closestX;
      const dlz = lz - closestZ;
      const distSq = dlx * dlx + dlz * dlz;

      if (distSq < radius * radius) {
        let lnx = 0;
        let lnz = 0;
        let overlap = 0;
        if (distSq > 0.00001) {
          const d = Math.sqrt(distSq);
          lnx = dlx / d;
          lnz = dlz / d;
          overlap = radius - d;
        } else {
          const penX = col.halfW - Math.abs(lx);
          const penZ = col.halfD - Math.abs(lz);
          if (penX < penZ) {
            lnx = lx >= 0 ? 1 : -1;
            overlap = penX + radius;
          } else {
            lnz = lz >= 0 ? 1 : -1;
            overlap = penZ + radius;
          }
        }

        // Rotate local normal back to world space (+yaw)
        const nx = lnx * col.cosYaw + lnz * col.sinYaw;
        const nz = -lnx * col.sinYaw + lnz * col.cosYaw;
        return { pushX: nx * overlap, pushZ: nz * overlap, nx, nz };
      }
    }

    return null;
  }

  step(
    dt: number,
    carPos: THREE.Vector3,
    carVel: THREE.Vector3,
    carRadius: number,
    carSpeed: number
  ): void {
    const props = this.dynamicProps;
    const count = props.length;

    // 1. Car-to-prop impulses
    for (let i = 0; i < count; i++) {
      const p = props[i];
      const dx = p.pos.x - carPos.x;
      const dz = p.pos.z - carPos.z;
      const dy = p.pos.y - (carPos.y + 0.75);
      const minDist = carRadius + p.radius;

      if (Math.abs(dy) > p.halfHeight + 1.8) continue;

      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;

        p.pos.x += nx * overlap;
        p.pos.z += nz * overlap;

        const relVx = carVel.x - p.vel.x;
        const relVz = carVel.z - p.vel.z;
        const closing = relVx * nx + relVz * nz;
        const boostFactor = p.kind === 'ball' ? 1.55 : 1.15;
        const pushSpeed =
          (Math.max(closing, carSpeed * 0.65, 5.5) * boostFactor) / Math.sqrt(p.mass);

        p.vel.x += nx * pushSpeed + carVel.x * 0.25;
        p.vel.z += nz * pushSpeed + carVel.z * 0.25;
        p.vel.y = Math.max(p.vel.y, Math.min(9.5, 2.4 + pushSpeed * 0.3));

        p.angVel.x += nz * pushSpeed * 0.9;
        p.angVel.z -= nx * pushSpeed * 0.9;
        p.angVel.y += (Math.random() - 0.5) * pushSpeed * 0.6;

        if (!p.knocked && pushSpeed > 3) {
          p.knocked = true;
          this.callbacks.onPropHit?.(pushSpeed, p.kind);
        }
      }
    }

    // 2. Prop-to-prop collisions (2 separation passes so props never clip into each other)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < count; i++) {
        const a = props[i];
        for (let j = i + 1; j < count; j++) {
          const b = props[j];
          const dx = b.pos.x - a.pos.x;
          const dy = b.pos.y - a.pos.y;
          const dz = b.pos.z - a.pos.z;
          if (Math.abs(dy) > a.halfHeight + b.halfHeight + 0.15) continue;

          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dz * dz;
          if (distSq < minDist * minDist) {
            let nx = 1;
            let nz = 0;
            let dist = 0;
            if (distSq > 0.00001) {
              dist = Math.sqrt(distSq);
              nx = dx / dist;
              nz = dz / dist;
            }
            const overlap = minDist - dist;

            const totalMass = a.mass + b.mass;
            a.pos.x -= nx * overlap * (b.mass / totalMass);
            a.pos.z -= nz * overlap * (b.mass / totalMass);
            b.pos.x += nx * overlap * (a.mass / totalMass);
            b.pos.z += nz * overlap * (a.mass / totalMass);

            if (pass === 0) {
              const rvx = b.vel.x - a.vel.x;
              const rvz = b.vel.z - a.vel.z;
              const velAlongNormal = rvx * nx + rvz * nz;
              if (velAlongNormal < 0) {
                const e = Math.min(a.restitution, b.restitution);
                const jImpulse = (-(1 + e) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
                a.vel.x -= (jImpulse / a.mass) * nx;
                a.vel.z -= (jImpulse / a.mass) * nz;
                b.vel.x += (jImpulse / b.mass) * nx;
                b.vel.z += (jImpulse / b.mass) * nz;

                const spinBoost = Math.abs(jImpulse) * 0.9;
                a.angVel.x -= nz * spinBoost;
                a.angVel.z += nx * spinBoost;
                b.angVel.x += nz * spinBoost;
                b.angVel.z -= nx * spinBoost;
              }
            }
            a.mesh.position.copy(a.pos);
            b.mesh.position.copy(b.pos);
          }
        }
      }
    }

    // 3. Integrate prop motion, static obstacle bounce & ground collisions
    for (let i = 0; i < count; i++) {
      const p = props[i];
      const isSleeping =
        p.vel.lengthSq() < 0.0005 &&
        p.angVel.lengthSq() < 0.0005 &&
        p.pos.y <= p.halfHeight + 0.01;
      if (isSleeping) continue;

      p.vel.y -= this.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      // Bounce off static walls, goal nets, alley rails & buildings
      for (const col of this.staticColliders) {
        const hit = this.resolveSphereAgainstCollider(p.pos.x, p.pos.z, p.radius, col);
        if (hit) {
          p.pos.x += hit.pushX;
          p.pos.z += hit.pushZ;
          const vn = p.vel.x * hit.nx + p.vel.z * hit.nz;
          if (vn < 0) {
            p.vel.x -= (1 + p.restitution) * vn * hit.nx;
            p.vel.z -= (1 + p.restitution) * vn * hit.nz;
          }
        }
      }

      // Ground bounce
      if (p.pos.y < p.halfHeight) {
        p.pos.y = p.halfHeight;
        if (p.vel.y < -1.2) {
          p.vel.y = -p.vel.y * p.restitution;
        } else {
          p.vel.y = 0;
        }
        const groundFriction = p.kind === 'ball' ? 0.986 : 0.9;
        const damp = Math.pow(groundFriction, dt * 60);
        p.vel.x *= damp;
        p.vel.z *= damp;
        p.angVel.multiplyScalar(Math.pow(p.kind === 'ball' ? 0.98 : 0.88, dt * 60));
      } else {
        const airDamp = Math.pow(0.992, dt * 60);
        p.vel.x *= airDamp;
        p.vel.z *= airDamp;
      }

      // Arena bounds
      if (Math.abs(p.pos.x) > this.arenaLimit) {
        p.pos.x = Math.sign(p.pos.x) * this.arenaLimit;
        p.vel.x *= -0.6;
      }
      if (Math.abs(p.pos.z) > this.arenaLimit) {
        p.pos.z = Math.sign(p.pos.z) * this.arenaLimit;
        p.vel.z *= -0.6;
      }

      // Apply rotation
      if (p.kind === 'ball') {
        const speedHoriz = Math.hypot(p.vel.x, p.vel.z);
        if (speedHoriz > 0.05) {
          this.tmpAxis.set(p.vel.z, 0, -p.vel.x).normalize();
          this.tmpQuat.setFromAxisAngle(this.tmpAxis, (speedHoriz * dt) / Math.max(0.2, p.radius));
          p.mesh.quaternion.premultiply(this.tmpQuat);
        }
      } else {
        const angSpeed = p.angVel.length();
        if (angSpeed > 0.01) {
          this.tmpAxis.copy(p.angVel).divideScalar(angSpeed);
          this.tmpQuat.setFromAxisAngle(this.tmpAxis, angSpeed * dt);
          p.mesh.quaternion.premultiply(this.tmpQuat);
        }
      }

      p.mesh.position.copy(p.pos);
    }

    // 4. Mini-game checks
    this.checkBowlingState();
    this.checkSoccerGoal(dt);
  }

  private checkBowlingState(): void {
    if (this.bowlingPins.length === 0) return;
    let knocked = 0;
    for (const pin of this.bowlingPins) {
      this.tmpVec.set(0, 1, 0).applyQuaternion(pin.mesh.quaternion);
      const tiltCos = this.tmpVec.dot(this.tmpUp);
      const movedDist = pin.pos.distanceTo(pin.initialPos);
      if (tiltCos < 0.78 || movedDist > 1.1) {
        knocked++;
      }
    }

    if (knocked !== this.lastKnockedPins) {
      this.lastKnockedPins = knocked;
      const isNewStrike = knocked === this.bowlingPins.length && !this.strikeAnnounced;
      if (isNewStrike) {
        this.strikeAnnounced = true;
      }
      this.callbacks.onBowlingUpdate?.(knocked, this.bowlingPins.length, isNewStrike);
    }
  }

  private checkSoccerGoal(dt: number): void {
    if (!this.soccerBall || this.soccerGoals.length === 0) return;
    if (this.soccerGoalCooldown > 0) {
      this.soccerGoalCooldown -= dt;
      if (this.soccerGoalCooldown <= 0) {
        this.soccerBall.pos.copy(this.soccerBall.initialPos);
        this.soccerBall.vel.set(0, 2, 0);
        this.soccerBall.angVel.set(0, 0, 0);
        this.soccerBall.mesh.position.copy(this.soccerBall.pos);
      }
      return;
    }

    const b = this.soccerBall.pos;
    for (const goal of this.soccerGoals) {
      if (
        b.x >= goal.minX &&
        b.x <= goal.maxX &&
        b.z >= goal.minZ &&
        b.z <= goal.maxZ &&
        b.y <= goal.maxY
      ) {
        this.goalsScored++;
        this.soccerGoalCooldown = 2.2;
        this.callbacks.onGoalScored?.(this.goalsScored, b.clone());
        break;
      }
    }
  }

  resetAllProps(): void {
    for (const p of this.dynamicProps) {
      p.pos.copy(p.initialPos);
      p.vel.set(0, 0, 0);
      p.angVel.set(0, 0, 0);
      p.knocked = false;
      p.mesh.position.copy(p.initialPos);
      p.mesh.quaternion.copy(p.initialQuat);
    }
    this.lastKnockedPins = 0;
    this.strikeAnnounced = false;
    this.soccerGoalCooldown = 0;
    if (this.bowlingPins.length > 0) {
      this.callbacks.onBowlingUpdate?.(0, this.bowlingPins.length, false);
    }
  }

  resetBowlingOnly(): void {
    for (const pin of this.bowlingPins) {
      pin.pos.copy(pin.initialPos);
      pin.vel.set(0, 0, 0);
      pin.angVel.set(0, 0, 0);
      pin.knocked = false;
      pin.mesh.position.copy(pin.initialPos);
      pin.mesh.quaternion.copy(pin.initialQuat);
    }
    if (this.bowlingBall) {
      this.bowlingBall.pos.copy(this.bowlingBall.initialPos);
      this.bowlingBall.vel.set(0, 0, 0);
      this.bowlingBall.angVel.set(0, 0, 0);
      this.bowlingBall.mesh.position.copy(this.bowlingBall.initialPos);
      this.bowlingBall.mesh.quaternion.copy(this.bowlingBall.initialQuat);
    }
    this.lastKnockedPins = 0;
    this.strikeAnnounced = false;
    this.callbacks.onBowlingUpdate?.(0, this.bowlingPins.length, false);
  }
}
