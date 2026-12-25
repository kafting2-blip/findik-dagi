import * as THREE from 'three';

export interface ControlCallbacks {
  onPrimaryStart: () => void;
  onPrimaryEnd: () => void;
  onSecondaryFill: () => void;
  onHireWorker: () => void;
  onToggleShop: () => void;
  onSelectToolIndex: (idx: number) => void;
  onRotatePlacement: () => void;
  onCancelPlacement: () => void;
  onConfirmPlacement: () => void;
  isPlacing: () => boolean;
  isPlaying: () => boolean;
}

export class FPSControls {
  public yaw = 0; // looking toward -Z (mountain!)
  public pitch = -0.06;
  public pos = new THREE.Vector3(0, 1.68, 3.6);
  public velY = 0;
  public grounded = true;
  public currentSpeed = 0;
  public primaryHeld = false;
  public sensitivity = 1.0;

  private keys = new Set<string>();
  private draggingLook = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private pointerLocked = false;

  // Touch state
  private moveTouchId: number | null = null;
  private moveOrigin = { x: 0, y: 0 };
  private moveVec = { x: 0, y: 0 };
  private lookTouchId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private joyBaseEl: HTMLElement | null = null;
  private joyKnobEl: HTMLElement | null = null;

  constructor(private canvas: HTMLCanvasElement, private camera: THREE.PerspectiveCamera, private cb: ControlCallbacks) {
    this.joyBaseEl = document.getElementById('mobile-joy-base');
    this.joyKnobEl = document.getElementById('mobile-joy-knob');
    this.bindEvents();
  }

  public setSensitivity(s: number): void {
    this.sensitivity = s;
  }

  public resetToSpawn(): void {
    this.pos.set(0, 1.68, 3.6);
    this.yaw = 0;
    this.pitch = -0.05;
    this.velY = 0;
    this.grounded = true;
  }

  private bindEvents(): void {
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });

    window.addEventListener('keydown', (e) => {
      if (!this.cb.isPlaying()) return;
      const code = e.code;
      this.keys.add(code);

      if (code === 'KeyE') {
        if (!this.primaryHeld) {
          this.primaryHeld = true;
          this.cb.onPrimaryStart();
        }
      } else if (code === 'KeyF') {
        this.cb.onSecondaryFill();
      } else if (code === 'KeyH') {
        this.cb.onHireWorker();
      } else if (code === 'KeyB') {
        this.cb.onToggleShop();
      } else if (code === 'KeyR' && this.cb.isPlacing()) {
        this.cb.onRotatePlacement();
      } else if (code === 'Escape' && this.cb.isPlacing()) {
        this.cb.onCancelPlacement();
      } else if (code === 'Space' && this.grounded) {
        this.velY = 5.4;
        this.grounded = false;
      } else if (code.startsWith('Digit')) {
        const num = parseInt(code.replace('Digit', ''), 10);
        if (num >= 1 && num <= 7) this.cb.onSelectToolIndex(num - 1);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE') {
        this.primaryHeld = false;
        this.cb.onPrimaryEnd();
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.cb.isPlaying()) return;
      if (e.button === 2) {
        if (this.cb.isPlacing()) this.cb.onCancelPlacement();
        return;
      }
      if (e.button === 0) {
        if (this.cb.isPlacing()) {
          this.cb.onConfirmPlacement();
          return;
        }
        // Enable drag-to-look immediately even if PointerLock isn't granted
        this.draggingLook = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.primaryHeld = true;
        this.cb.onPrimaryStart();
        // Attempt pointer lock silently (works on desktop browsers; ignored on restricted embeds)
        if (!this.pointerLocked && this.canvas.requestPointerLock) {
          try {
            this.canvas.requestPointerLock();
          } catch {
            // fallback drag-to-look stays active
          }
        }
      }
    });

    window.addEventListener('mouseup', () => {
      this.draggingLook = false;
      if (this.primaryHeld && !this.keys.has('KeyE')) {
        this.primaryHeld = false;
        this.cb.onPrimaryEnd();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.cb.isPlaying()) return;
      const sens = 0.0024 * this.sensitivity;
      if (this.pointerLocked) {
        this.yaw -= e.movementX * sens;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens, -1.15, 1.15);
      } else if (this.draggingLook) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.yaw -= dx * sens * 1.4;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 1.4, -1.15, 1.15);
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Mobile Touch Controls (Left half = virtual joystick, Right half = drag look)
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        if (!this.cb.isPlaying()) return;
        const halfW = window.innerWidth * 0.48;
        for (const t of Array.from(e.changedTouches)) {
          if (t.clientX < halfW && this.moveTouchId === null) {
            this.moveTouchId = t.identifier;
            this.moveOrigin = { x: t.clientX, y: t.clientY };
            this.moveVec = { x: 0, y: 0 };
            if (this.joyBaseEl) {
              this.joyBaseEl.style.left = `${t.clientX - 44}px`;
              this.joyBaseEl.style.top = `${t.clientY - 44}px`;
              this.joyBaseEl.classList.add('active');
            }
          } else if (this.lookTouchId === null) {
            this.lookTouchId = t.identifier;
            this.lookLast = { x: t.clientX, y: t.clientY };
          }
        }
      },
      { passive: true }
    );

    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        if (!this.cb.isPlaying()) return;
        for (const t of Array.from(e.changedTouches)) {
          if (t.identifier === this.moveTouchId) {
            const dx = t.clientX - this.moveOrigin.x;
            const dy = t.clientY - this.moveOrigin.y;
            const maxR = 42;
            const len = Math.hypot(dx, dy);
            const clamped = Math.min(len, maxR);
            const nx = len > 0.01 ? (dx / len) * (clamped / maxR) : 0;
            const ny = len > 0.01 ? (dy / len) * (clamped / maxR) : 0;
            this.moveVec = { x: nx, y: ny };
            if (this.joyKnobEl) {
              this.joyKnobEl.style.transform = `translate(${nx * 28}px, ${ny * 28}px)`;
            }
          } else if (t.identifier === this.lookTouchId) {
            const dx = t.clientX - this.lookLast.x;
            const dy = t.clientY - this.lookLast.y;
            this.lookLast = { x: t.clientX, y: t.clientY };
            const sens = 0.0052 * this.sensitivity;
            this.yaw -= dx * sens;
            this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.15, 1.15);
          }
        }
      },
      { passive: true }
    );

    const endTouch = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.moveTouchId) {
          this.moveTouchId = null;
          this.moveVec = { x: 0, y: 0 };
          if (this.joyBaseEl) this.joyBaseEl.classList.remove('active');
          if (this.joyKnobEl) this.joyKnobEl.style.transform = `translate(0px, 0px)`;
        } else if (t.identifier === this.lookTouchId) {
          this.lookTouchId = null;
        }
      }
    };
    this.canvas.addEventListener('touchend', endTouch, { passive: true });
    this.canvas.addEventListener('touchcancel', endTouch, { passive: true });
  }

  public update(
    dt: number,
    colliders: { x: number; z: number; r: number }[],
    yardBound: number
  ): void {
    // Apply yaw/pitch to camera
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;

    let forwardInput = 0;
    let rightInput = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardInput -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rightInput += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rightInput -= 1;

    // Combine touch joystick
    rightInput += this.moveVec.x;
    forwardInput -= this.moveVec.y;

    const len = Math.hypot(forwardInput, rightInput);
    if (len > 1) {
      forwardInput /= len;
      rightInput /= len;
    }

    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.55 : 1.0;
    const speed = 5.4 * sprint;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const vx = (-sinY * forwardInput + cosY * rightInput) * speed;
    const vz = (-cosY * forwardInput - sinY * rightInput) * speed;

    this.pos.x += vx * dt;
    this.pos.z += vz * dt;
    this.currentSpeed = Math.hypot(vx, vz);

    // Jump & gravity
    if (!this.grounded) {
      this.velY -= 14.5 * dt;
      this.pos.y += this.velY * dt;
      if (this.pos.y <= 1.68) {
        this.pos.y = 1.68;
        this.velY = 0;
        this.grounded = true;
      }
    }

    // Resolve circle colliders
    for (const c of colliders) {
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const d = Math.hypot(dx, dz);
      const minD = c.r + 0.55;
      if (d < minD && d > 0.001) {
        const push = minD - d;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
      }
    }

    // Stay inside wooden fence yard
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > yardBound) {
      this.pos.x = (this.pos.x / r) * yardBound;
      this.pos.z = (this.pos.z / r) * yardBound;
    }

    this.camera.position.copy(this.pos);
  }
}
