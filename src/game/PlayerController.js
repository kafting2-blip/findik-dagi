import * as THREE from 'three';
import { WORLD_POS } from './SceneManager.js';
import { MACHINE_TYPES } from './Economy.js';

export class PlayerController {
  constructor(camera, domElement, state, mountain) {
    this.camera = camera;
    this.dom = domElement;
    this.state = state;
    this.mountain = mountain;

    this.position = new THREE.Vector3(0, 1.72, 12.2);
    this.yaw = 0; // looking toward -Z (mountain!)
    this.pitch = -0.06;
    this.eyeHeight = 1.72;
    this.moveSpeed = 6.2;
    this.bobTime = 0;
    this.isMoving = false;
    this.enabled = false;

    this.keys = new Set();
    this.joyVec = { x: 0, y: 0 };
    this.dragging = false;
    this.lastPointer = { x: 0, y: 0 };
    this.pointerLocked = false;
    this.actionHeld = false;

    this.onInteractOnce = null;
    this.onHireShortcut = null;
    this.onToggleShop = null;
    this.onRotateGhost = null;
    this.onCancelGhost = null;
    this.onSelectToolIndex = null;
    this.onStep = null;

    this._bindEvents();
    this.applyCamera();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const code = e.code;
      this.keys.add(code);

      if (!this.enabled) return;

      if (code === 'KeyE' || code === 'Space') {
        if (!e.repeat) {
          this.actionHeld = true;
          this.onInteractOnce?.();
        }
        if (code === 'Space') e.preventDefault();
      } else if (code === 'KeyF' && !e.repeat) {
        this.onHireShortcut?.();
      } else if (code === 'KeyB' && !e.repeat) {
        this.onToggleShop?.();
      } else if (code === 'KeyR' && !e.repeat) {
        this.onRotateGhost?.();
      } else if (code === 'Escape') {
        this.onCancelGhost?.();
      } else if (code.startsWith('Digit') && !e.repeat) {
        const idx = parseInt(code.replace('Digit', ''), 10) - 1;
        if (idx >= 0 && idx < 6) this.onSelectToolIndex?.(idx);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE' || e.code === 'Space') {
        if (!this.keys.has('KeyE') && !this.keys.has('Space')) {
          this.actionHeld = false;
        }
      }
    });

    // Pointer Lock safety (NEVER throws if sandbox/browser blocks pointer lock)
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.dom;
    });

    this.dom.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      this.dragging = true;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
      // Optional pointer lock for smooth FPS on desktop
      if (!this.pointerLocked && this.dom.requestPointerLock) {
        try {
          const p = this.dom.requestPointerLock();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // ignore; drag look always works as fallback
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      const sens = 0.0028;
      if (this.pointerLocked) {
        this.yaw -= e.movementX * sens;
        this.pitch -= e.movementY * sens;
      } else if (this.dragging) {
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        this.lastPointer.x = e.clientX;
        this.lastPointer.y = e.clientY;
        this.yaw -= dx * sens * 1.4;
        this.pitch -= dy * sens * 1.4;
      }
      this.pitch = Math.max(-1.05, Math.min(1.0, this.pitch));
    });
  }

  addLookDelta(dx, dy) {
    this.yaw -= dx * 0.0046;
    this.pitch = Math.max(-1.05, Math.min(1.0, this.pitch - dy * 0.0042));
  }

  resetPose() {
    this.position.set(0, this.eyeHeight, 12.2);
    this.yaw = 0;
    this.pitch = -0.06;
    this.applyCamera();
  }

  applyCamera() {
    const bobOffset = this.isMoving ? Math.sin(this.bobTime * 2) * 0.045 : 0;
    this.camera.position.set(this.position.x, this.eyeHeight + bobOffset, this.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  update(dt) {
    if (!this.enabled) return;

    let forwardIn = 0;
    let rightIn = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardIn += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardIn -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rightIn += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rightIn -= 1;

    forwardIn += this.joyVec.y;
    rightIn += this.joyVec.x;

    const len = Math.hypot(forwardIn, rightIn);
    this.isMoving = len > 0.05;

    if (this.isMoving) {
      if (len > 1) {
        forwardIn /= len;
        rightIn /= len;
      }
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.48 : 1.0;
      const spd = this.moveSpeed * sprint;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const moveX = (-sinY * forwardIn + cosY * rightIn) * spd * dt;
      const moveZ = (-cosY * forwardIn - sinY * rightIn) * spd * dt;

      this.position.x += moveX;
      this.position.z += moveZ;

      this.bobTime += dt * 4.8 * sprint;
      this.onStep?.();
    }

    this._resolveCollisions();
    this.applyCamera();
  }

  _resolveCollisions() {
    const lim = WORLD_POS.fenceLimit - 0.8;
    this.position.x = Math.max(-lim, Math.min(lim, this.position.x));
    this.position.z = Math.max(-lim, Math.min(lim, this.position.z));

    const pushOut = (cx, cz, minR) => {
      const dx = this.position.x - cx;
      const dz = this.position.z - cz;
      const d = Math.hypot(dx, dz);
      if (d < minR) {
        const nx = d > 0.001 ? dx / d : 0;
        const nz = d > 0.001 ? dz / d : 1;
        this.position.x = cx + nx * minR;
        this.position.z = cz + nz * minR;
      }
    };

    pushOut(WORLD_POS.mountain.x, WORLD_POS.mountain.z, this.mountain.currentRadius + 0.85);
    pushOut(WORLD_POS.anvil.x, WORLD_POS.anvil.z, 1.5);
    pushOut(WORLD_POS.stall.x, WORLD_POS.stall.z, 2.75);

    for (const m of this.state.machines) {
      const mr = MACHINE_TYPES[m.type]?.radius || 1.6;
      pushOut(m.x, m.z, mr + 0.65);
    }
  }

  // Context-sensitive interactable target based on proximity & look direction
  getCurrentTarget() {
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();

    const candidates = [];

    const checkPoint = (kind, pos, reach, extra = null) => {
      const dx = pos.x - this.position.x;
      const dz = pos.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) return;
      const dot = dist > 0.1 ? (dx / dist) * forward.x + (dz / dist) * forward.z : 1;
      if (dot < 0.25 && dist > reach * 0.65) return;
      const score = (1 - dot) * 2.2 + dist * 0.35;
      candidates.push({ kind, dist, score, machine: extra });
    };

    // Mountain edge distance
    const mdx = WORLD_POS.mountain.x - this.position.x;
    const mdz = WORLD_POS.mountain.z - this.position.z;
    const mCenterDist = Math.hypot(mdx, mdz);
    const mEdgeDist = mCenterDist - this.mountain.currentRadius;
    if (mEdgeDist < 4.5 && this.state.mountainRemaining > 0) {
      const dot = mCenterDist > 0.1 ? (mdx / mCenterDist) * forward.x + (mdz / mCenterDist) * forward.z : 1;
      if (dot > 0.2) {
        candidates.push({ kind: 'mountain', dist: Math.max(0, mEdgeDist), score: (1 - dot) * 1.8 + mEdgeDist * 0.25 });
      }
    }

    checkPoint('anvil', WORLD_POS.anvil, 4.4);
    checkPoint('stall', WORLD_POS.stall, 5.2);

    for (const m of this.state.machines) {
      const spec = MACHINE_TYPES[m.type];
      checkPoint('machine', m, (spec?.radius || 2) + 3.6, m);
    }

    if (!candidates.length) return null;
    candidates.sort((a, b) => a.score - b.score);
    return candidates[0];
  }
}
