import * as THREE from 'three';
import { getTextures } from './textures';
import { ToolId } from './types';

function buildHandWithFingers(skinMat: THREE.Material, sleeveMat: THREE.Material, isLeft: boolean): THREE.Group {
  const handGroup = new THREE.Group();
  const sign = isLeft ? -1 : 1;

  // Rolled-up Karadeniz plaid shirt sleeve (forearm upper)
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.24, 12), sleeveMat);
  sleeve.rotation.x = Math.PI / 2;
  sleeve.position.set(0, -0.008, 0.13);
  handGroup.add(sleeve);

  // Rolled shirt cuff ring
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 16), sleeveMat);
  cuff.position.set(0, -0.005, 0.025);
  handGroup.add(cuff);

  // Bare tanned forearm wrist
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.09, 12), skinMat);
  forearm.rotation.x = Math.PI / 2;
  forearm.position.set(0, -0.004, -0.005);
  handGroup.add(forearm);

  // Palm
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.046, 0.095), skinMat);
  palm.position.set(0, 0, -0.035);
  handGroup.add(palm);

  // 4 curled articulated fingers gripping handle
  for (let i = 0; i < 4; i++) {
    const fGroup = new THREE.Group();
    const xOff = (i - 1.5) * 0.022 * sign;
    const len = i === 1 || i === 2 ? 0.046 : 0.039;
    fGroup.position.set(xOff, 0.006, -0.075);

    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0105, len, 7), skinMat);
    seg1.rotation.x = Math.PI / 2 + 0.85;
    seg1.position.set(0, -0.016, -0.018);
    fGroup.add(seg1);

    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0095, len * 0.82, 7), skinMat);
    seg2.rotation.x = Math.PI + 0.25;
    seg2.position.set(0, -0.038, -0.012);
    fGroup.add(seg2);

    handGroup.add(fGroup);
  }

  // Thumb wrapping opposite side of grip
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.054, 7), skinMat);
  thumb.position.set(-0.042 * sign, 0.024, -0.052);
  thumb.rotation.set(0.65, 0, -0.65 * sign);
  handGroup.add(thumb);

  return handGroup;
}

export class ViewModel {
  public readonly root = new THREE.Group();
  private rightRig = new THREE.Group();
  private leftRig = new THREE.Group();
  private toolMeshes: Record<ToolId, THREE.Group>;
  private sackMesh!: THREE.Mesh;
  private sackNutsTop!: THREE.Mesh;
  private currentTool: ToolId = 'tokmak';

  private swingProgress = 0; // 0 = idle, >0 = swinging
  private activeTimer = 0;
  private continuousSpin = 0;
  private placementMode = false;

  constructor(camera: THREE.PerspectiveCamera) {
    const tex = getTextures();
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d8a67b', roughness: 0.68, metalness: 0.02 });
    const sleeveMat = new THREE.MeshStandardMaterial({ map: tex.plaidShirt, roughness: 0.88 });

    // Mount viewmodel onto the camera safely ahead of near plane
    this.root.position.set(0, -0.26, -0.46);
    camera.add(this.root);

    // Right hand holding tool
    this.rightRig.position.set(0.28, -0.04, 0.0);
    const rightHand = buildHandWithFingers(skinMat, sleeveMat, false);
    rightHand.rotation.set(0.25, -0.15, -0.35);
    this.rightRig.add(rightHand);

    // Build all 7 tool meshes attached to the right hand grip
    const woodMat = new THREE.MeshStandardMaterial({ map: tex.woodPlank, color: '#9c6a3c', roughness: 0.82 });
    const ironMat = new THREE.MeshStandardMaterial({ map: tex.brushedMetal, color: '#58626e', roughness: 0.36, metalness: 0.82 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.45, metalness: 0.72 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#d99a26', roughness: 0.42, metalness: 0.25 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#c43228', roughness: 0.45, metalness: 0.2 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#2e8b57', roughness: 0.48, metalness: 0.2 });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: '#1ae4ff',
      emissive: '#00a8c7',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    this.toolMeshes = {
      tokmak: this.makeTokmak(woodMat),
      demir_cekic: this.makeHammer(woodMat, ironMat),
      balyoz: this.makeBalyoz(woodMat, darkMetal),
      el_degirmeni: this.makeMill(woodMat, yellowMat, ironMat),
      havali_cekic: this.makeJackhammer(redMat, ironMat, darkMetal),
      sirt_patozu: this.makeBackPatoz(greenMat, ironMat, darkMetal),
      plazma_kirici: this.makePlasmaCracker(darkMetal, ironMat, cyanGlow),
    };

    (Object.keys(this.toolMeshes) as ToolId[]).forEach((id) => {
      const m = this.toolMeshes[id];
      m.visible = id === this.currentTool;
      this.rightRig.add(m);
    });

    this.root.add(this.rightRig);

    // Left hand holding visible burlap sack (çuval)
    this.leftRig.position.set(-0.30, -0.09, -0.02);
    const leftHand = buildHandWithFingers(skinMat, sleeveMat, true);
    leftHand.rotation.set(0.2, 0.22, 0.35);
    this.leftRig.add(leftHand);

    this.sackMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.115, 0.22, 12),
      new THREE.MeshStandardMaterial({ map: tex.burlap, roughness: 0.94 })
    );
    this.sackMesh.position.set(0.02, -0.08, -0.11);
    this.sackMesh.rotation.z = -0.12;
    this.leftRig.add(this.sackMesh);

    this.sackNutsTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.078, 10, 8),
      new THREE.MeshStandardMaterial({ map: tex.mountainSurface, roughness: 0.72 })
    );
    this.sackNutsTop.scale.set(1, 0.45, 1);
    this.sackNutsTop.position.set(0.02, 0.03, -0.11);
    this.sackNutsTop.visible = false;
    this.leftRig.add(this.sackNutsTop);

    this.root.add(this.leftRig);
  }

  private makeTokmak(woodMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, 0.36, 10), woodMat);
    handle.position.set(0, 0.07, -0.08);
    handle.rotation.x = -0.12;
    g.add(handle);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.16, 12), woodMat);
    head.rotation.z = Math.PI / 2;
    head.position.set(0, 0.25, -0.11);
    g.add(head);
    return g;
  }

  private makeHammer(woodMat: THREE.Material, ironMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.4, 10), woodMat);
    handle.position.set(0, 0.09, -0.08);
    g.add(handle);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.056, 0.06), ironMat);
    head.position.set(0, 0.28, -0.08);
    g.add(head);
    const peen = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.06, 6), ironMat);
    peen.rotation.z = Math.PI / 2;
    peen.position.set(-0.095, 0.28, -0.08);
    g.add(peen);
    return g;
  }

  private makeBalyoz(woodMat: THREE.Material, darkMetal: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.023, 0.62, 10), woodMat);
    handle.position.set(0, 0.16, -0.1);
    g.add(handle);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.095, 0.095), darkMetal);
    head.position.set(0, 0.46, -0.1);
    g.add(head);
    return g;
  }

  private makeMill(woodMat: THREE.Material, yellowMat: THREE.Material, ironMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.22, 12), yellowMat);
    body.position.set(-0.04, 0.06, -0.18);
    g.add(body);
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.08, 0.12, 12), ironMat);
    hopper.position.set(-0.04, 0.22, -0.18);
    g.add(hopper);
    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.15, 0.022), ironMat);
    crank.position.set(0.08, 0.09, -0.18);
    crank.name = 'spinner';
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 8), woodMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(0.04, 0.06, 0);
    crank.add(grip);
    g.add(crank);
    return g;
  }

  private makeJackhammer(redMat: THREE.Material, ironMat: THREE.Material, darkMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.34, 12), redMat);
    body.position.set(-0.05, 0.04, -0.2);
    body.rotation.x = 0.65;
    g.add(body);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.03), darkMat);
    grip.position.set(-0.05, 0.16, -0.09);
    g.add(grip);
    const bit = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.28, 8), ironMat);
    bit.position.set(-0.05, -0.12, -0.34);
    bit.rotation.x = -Math.PI + 0.65;
    bit.name = 'spinner';
    g.add(bit);
    return g;
  }

  private makeBackPatoz(greenMat: THREE.Material, ironMat: THREE.Material, darkMat: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.56, 12), ironMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(-0.06, -0.02, -0.28);
    g.add(tube);
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.22), greenMat);
    engine.position.set(-0.06, 0.06, -0.1);
    g.add(engine);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.062, 0.12, 12), darkMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(-0.06, -0.02, -0.58);
    nozzle.name = 'spinner';
    g.add(nozzle);
    return g;
  }

  private makePlasmaCracker(darkMat: THREE.Material, ironMat: THREE.Material, cyanGlow: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.48), darkMat);
    frame.position.set(-0.06, 0.01, -0.26);
    g.add(frame);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.36, 12), cyanGlow);
    core.rotation.x = Math.PI / 2;
    core.position.set(-0.06, 0.02, -0.3);
    g.add(core);
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 8, 20), ironMat);
      ring.position.set(-0.06, 0.01, -0.36 - i * 0.12);
      ring.name = 'spinner';
      g.add(ring);
    }
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), cyanGlow);
    muzzle.position.set(-0.06, 0.01, -0.54);
    g.add(muzzle);
    return g;
  }

  public setTool(id: ToolId): void {
    this.currentTool = id;
    (Object.keys(this.toolMeshes) as ToolId[]).forEach((k) => {
      this.toolMeshes[k].visible = k === id;
    });
  }

  public setPlacementMode(active: boolean): void {
    this.placementMode = active;
    this.rightRig.visible = !active;
  }

  public triggerSwing(): void {
    this.swingProgress = 1.0;
    this.activeTimer = 0.28;
  }

  public triggerContinuousPulse(): void {
    this.activeTimer = 0.16;
  }

  public update(
    dt: number,
    elapsed: number,
    movingSpeed: number,
    sackFillRatio: number,
    hasRawOrKernel: boolean
  ): void {
    // Walking head-bob & gentle breathing sway
    const bobAmp = movingSpeed > 0.2 ? 0.018 : 0.004;
    const bobFreq = movingSpeed > 0.2 ? 9.5 : 2.1;
    const bobX = Math.cos(elapsed * bobFreq * 0.5) * bobAmp * 0.8;
    const bobY = Math.abs(Math.sin(elapsed * bobFreq)) * bobAmp;

    this.root.position.set(bobX, -0.26 + bobY, -0.46);

    // Sack swells visibly as it fills
    const sackScale = 0.72 + sackFillRatio * 0.58;
    this.sackMesh.scale.set(sackScale, 0.8 + sackFillRatio * 0.38, sackScale);
    this.sackNutsTop.visible = hasRawOrKernel && sackFillRatio > 0.04;
    this.sackNutsTop.position.y = -0.08 + 0.11 * (0.8 + sackFillRatio * 0.38);

    // Tool swing animation
    let swingAngle = 0;
    if (this.swingProgress > 0) {
      this.swingProgress = Math.max(0, this.swingProgress - dt * 4.4);
      const t = 1 - this.swingProgress;
      // Quick wind-up, forceful downward strike, recover
      swingAngle = t < 0.28 ? -t * 1.6 : t < 0.52 ? -0.45 + (t - 0.28) * 6.8 : 1.18 * (1 - (t - 0.52) / 0.48);
    }

    const isActive = this.activeTimer > 0;
    if (isActive) {
      this.activeTimer = Math.max(0, this.activeTimer - dt);
      this.continuousSpin += dt * 16;
    }

    // Vibration for power tools while active
    const vib =
      isActive &&
      (this.currentTool === 'havali_cekic' ||
        this.currentTool === 'sirt_patozu' ||
        this.currentTool === 'plazma_kirici')
        ? (Math.random() - 0.5) * 0.022
        : 0;

    this.rightRig.position.set(0.28 + vib, -0.04 + vib * 0.8, 0.0 - swingAngle * 0.08);
    this.rightRig.rotation.set(-swingAngle * 0.92, vib * 0.8, vib * 0.6);

    // Spin crank/bit/nozzle when active
    const activeToolMesh = this.toolMeshes[this.currentTool];
    activeToolMesh.traverse((child) => {
      if (child.name === 'spinner') {
        if (this.currentTool === 'el_degirmeni') {
          child.rotation.z = this.continuousSpin * 0.6;
        } else if (this.currentTool === 'havali_cekic') {
          child.position.y = -0.12 + (isActive ? Math.sin(this.continuousSpin * 3) * 0.028 : 0);
        } else {
          child.rotation.z = this.continuousSpin;
        }
      }
    });

    // Bring left hand closer when holding two-handed tools or placing
    const isTwoHand =
      this.placementMode ||
      this.currentTool === 'balyoz' ||
      this.currentTool === 'el_degirmeni' ||
      this.currentTool === 'havali_cekic' ||
      this.currentTool === 'sirt_patozu' ||
      this.currentTool === 'plazma_kirici';
    const targetLX = isTwoHand ? -0.22 : -0.30;
    const targetLY = isTwoHand ? -0.08 : -0.09;
    this.leftRig.position.x += (targetLX - this.leftRig.position.x) * 0.12;
    this.leftRig.position.y += (targetLY - this.leftRig.position.y) * 0.12;
    this.sackMesh.visible = !this.placementMode;
    if (this.placementMode) this.sackNutsTop.visible = false;
  }
}
