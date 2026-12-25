import * as THREE from 'three';
import { createHazelnutLatheGeometry } from './Mountain.js';

export class FirstPersonArms {
  constructor(viewmodelScene, textures) {
    this.textures = textures;
    this.root = new THREE.Group();
    viewmodelScene.add(this.root);

    this.skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b38d, roughness: 0.72, metalness: 0.02 });
    this.nailMat = new THREE.MeshStandardMaterial({ color: 0xf0d2bc, roughness: 0.45 });
    this.sleeveMat = new THREE.MeshStandardMaterial({ map: textures.flannel, roughness: 0.9 });
    this.cuffMat = new THREE.MeshStandardMaterial({ color: 0x7c1d1b, roughness: 0.88 });
    this.woodMat = new THREE.MeshStandardMaterial({ map: textures.planks, roughness: 0.82 });
    this.burlapMat = new THREE.MeshStandardMaterial({ map: textures.burlap, roughness: 0.95 });

    this.rightPivot = new THREE.Group();
    this.rightPivot.position.set(0.42, -0.34, -0.58);
    this.root.add(this.rightPivot);

    this.leftPivot = new THREE.Group();
    this.leftPivot.position.set(-0.44, -0.44, -0.56);
    this.root.add(this.leftPivot);

    this.toolContainer = new THREE.Group();
    this.toolMeshes = {};
    this.pneumaticPiston = null;
    this.electricBit = null;
    this.ultrasonicRings = [];

    this._buildRightArm();
    this._buildLeftArm();
    this._buildTools();
    this.setTool('wood_hammer');

    this.swingProgress = 0; // 0 idle, >0 animating
    this.swingDuration = 0.28;
    this.swingMode = 'hammer'; // 'hammer' | 'scoop' | 'pour' | 'vibrate'
    this.vibrateTime = 0;
    this.bobPhase = 0;
    this.leftMode = 'idle'; // 'idle' | 'nut' | 'sack' | 'blueprint'
  }

  _buildArticulatedHand(isRight) {
    const hand = new THREE.Group();
    const s = isRight ? 1 : -1;

    // Palm
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.055, 0.125), this.skinMat);
    palm.position.set(0, 0, -0.02);
    hand.add(palm);

    // 4 articulated 2-segment fingers wrapped around grip
    const fSpacing = [-0.04, -0.013, 0.013, 0.04];
    const fLens = [0.052, 0.062, 0.058, 0.046];
    for (let i = 0; i < 4; i++) {
      const fBase = new THREE.Group();
      fBase.position.set(fSpacing[i], 0.018, -0.075);
      fBase.rotation.x = isRight ? -0.95 : -0.65;
      const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.014, fLens[i], 7), this.skinMat);
      seg1.position.y = fLens[i] * 0.5;
      fBase.add(seg1);
      const knuckle = new THREE.Mesh(new THREE.SphereGeometry(0.014, 7, 6), this.skinMat);
      fBase.add(knuckle);

      const fTip = new THREE.Group();
      fTip.position.y = fLens[i];
      fTip.rotation.x = isRight ? -0.95 : -0.55;
      const joint = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 7, 6), this.skinMat);
      fTip.add(joint);
      const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0105, 0.012, fLens[i] * 0.85, 7), this.skinMat);
      seg2.position.y = fLens[i] * 0.42;
      fTip.add(seg2);
      const nail = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.004), this.nailMat);
      nail.position.set(0, fLens[i] * 0.72, 0.01);
      fTip.add(nail);
      fBase.add(fTip);
      hand.add(fBase);
    }

    // Articulated 2-segment Thumb
    const thumb = new THREE.Group();
    thumb.position.set(-0.058 * s, 0.02, -0.01);
    thumb.rotation.set(-0.4, 0.45 * s, 0.8 * s);
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.048, 7), this.skinMat);
    t1.position.y = 0.024;
    thumb.add(t1);
    const t2 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.0135, 0.042, 7), this.skinMat);
    t2.position.set(0, 0.058, -0.012);
    t2.rotation.x = -0.55;
    thumb.add(t2);
    hand.add(thumb);

    return hand;
  }

  _buildRightArm() {
    // Flannel rolled sleeve upper forearm
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.34, 10), this.sleeveMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0.06, -0.05, 0.36);
    this.rightPivot.add(sleeve);

    // Rolled cuff ring
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 12), this.cuffMat);
    cuff.position.set(0.04, -0.04, 0.19);
    this.rightPivot.add(cuff);

    // Bare forearm
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.24, 10), this.skinMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0.015, -0.02, 0.10);
    this.rightPivot.add(forearm);

    // Hand
    const hand = this._buildArticulatedHand(true);
    hand.rotation.set(0.35, -0.25, -1.25);
    hand.position.set(0.0, 0.0, -0.02);
    this.rightPivot.add(hand);

    // Held tool anchor
    this.toolContainer.position.set(-0.02, 0.04, -0.04);
    this.toolContainer.rotation.set(0.18, 0.06, 0.08);
    this.rightPivot.add(this.toolContainer);
  }

  _buildLeftArm() {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.34, 10), this.sleeveMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(-0.06, -0.05, 0.36);
    this.leftPivot.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.015, 8, 12), this.cuffMat);
    cuff.position.set(-0.04, -0.04, 0.19);
    this.leftPivot.add(cuff);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.24, 10), this.skinMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(-0.015, -0.02, 0.10);
    this.leftPivot.add(forearm);

    const hand = this._buildArticulatedHand(false);
    hand.rotation.set(0.3, 0.3, 0.65);
    this.leftPivot.add(hand);

    // Contextual props in left hand
    const nutMat = new THREE.MeshStandardMaterial({
      map: this.textures.hazelnutAlbedo,
      bumpMap: this.textures.hazelnutBump,
      bumpScale: 0.02,
      roughness: 0.55
    });
    this.propNut = new THREE.Mesh(createHazelnutLatheGeometry(12), nutMat);
    this.propNut.scale.setScalar(0.065);
    this.propNut.position.set(0.03, 0.05, -0.07);
    this.propNut.visible = false;
    this.leftPivot.add(this.propNut);

    this.propSack = new THREE.Group();
    const sackBody = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), this.burlapMat);
    sackBody.scale.set(0.95, 1.35, 0.85);
    sackBody.position.set(0.04, -0.05, -0.10);
    this.propSack.add(sackBody);
    this.propSack.visible = false;
    this.leftPivot.add(this.propSack);

    const bpGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.28, 10);
    const bpMat = new THREE.MeshStandardMaterial({ color: 0xe6effa, roughness: 0.7 });
    this.propBlueprint = new THREE.Mesh(bpGeo, bpMat);
    this.propBlueprint.rotation.z = Math.PI / 2.6;
    this.propBlueprint.position.set(0.06, 0.02, -0.08);
    this.propBlueprint.visible = false;
    this.leftPivot.add(this.propBlueprint);
  }

  _buildTools() {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x8f99a3, metalness: 0.85, roughness: 0.28 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x3b4046, metalness: 0.78, roughness: 0.36 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe8a822, metalness: 0.25, roughness: 0.42 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x2a69a8, metalness: 0.35, roughness: 0.38 });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x52f2ff,
      emissive: 0x24d2ee,
      emissiveIntensity: 0.9,
      roughness: 0.2
    });

    // 1. Ahşap Çekiç
    const t1 = new THREE.Group();
    const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.46, 8), this.woodMat);
    h1.position.y = 0.14;
    t1.add(h1);
    const head1 = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.18, 12), this.woodMat);
    head1.rotation.x = Math.PI / 2;
    head1.position.y = 0.35;
    t1.add(head1);
    this.toolMeshes.wood_hammer = t1;

    // 2. Demir Çekiç
    const t2 = new THREE.Group();
    const h2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.48, 8), this.woodMat);
    h2.position.y = 0.15;
    t2.add(h2);
    const head2 = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.088, 0.22), steelMat);
    head2.position.y = 0.36;
    t2.add(head2);
    this.toolMeshes.iron_hammer = t2;

    // 3. Ağır Tokmak
    const t3 = new THREE.Group();
    const h3 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.56, 8), this.woodMat);
    h3.position.y = 0.18;
    t3.add(h3);
    const head3 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.28), darkSteel);
    head3.position.y = 0.44;
    t3.add(head3);
    this.toolMeshes.heavy_mallet = t3;

    // 4. Havalı Çekiç (Pneumatic Jackhammer)
    const t4 = new THREE.Group();
    const body4 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.14), yellowMat);
    body4.position.set(0, 0.12, -0.08);
    body4.rotation.x = 0.65;
    t4.add(body4);
    const handle4 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.04), darkSteel);
    handle4.position.set(0, 0.24, 0.02);
    t4.add(handle4);
    this.pneumaticPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.008, 0.28, 8), steelMat);
    this.pneumaticPiston.position.set(0, 0.02, -0.24);
    this.pneumaticPiston.rotation.x = 0.65 + Math.PI / 2;
    t4.add(this.pneumaticPiston);
    this.toolMeshes.pneumatic = t4;

    // 5. Elektrikli Kırıcı
    const t5 = new THREE.Group();
    const body5 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.36), blueMat);
    body5.position.set(0, 0.14, -0.10);
    t5.add(body5);
    const led5 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), cyanGlow);
    led5.position.set(0, 0.22, -0.06);
    t5.add(led5);
    this.electricBit = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.018, 0.24, 6), steelMat);
    this.electricBit.rotation.x = Math.PI / 2;
    this.electricBit.position.set(0, 0.14, -0.38);
    t5.add(this.electricBit);
    this.toolMeshes.electric_breaker = t5;

    // 6. Ultrasonik Kırıcı
    const t6 = new THREE.Group();
    const barrel6 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.42, 14), darkSteel);
    barrel6.rotation.x = Math.PI / 2;
    barrel6.position.set(0, 0.14, -0.14);
    t6.add(barrel6);
    this.ultrasonicRings = [];
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.075 + i * 0.016, 0.012, 8, 18), cyanGlow);
      r.position.set(0, 0.14, -0.24 - i * 0.09);
      t6.add(r);
      this.ultrasonicRings.push(r);
    }
    this.toolMeshes.ultrasonic = t6;

    for (const key of Object.keys(this.toolMeshes)) {
      this.toolMeshes[key].visible = false;
      this.toolContainer.add(this.toolMeshes[key]);
    }
  }

  setTool(toolId) {
    this.activeTool = toolId;
    for (const [key, mesh] of Object.entries(this.toolMeshes)) {
      mesh.visible = key === toolId;
    }
  }

  setLeftProp(mode) {
    this.leftMode = mode;
    this.propNut.visible = mode === 'nut';
    this.propSack.visible = mode === 'sack';
    this.propBlueprint.visible = mode === 'blueprint';
  }

  triggerSwing(mode = 'hammer', duration = 0.28) {
    this.swingMode = mode;
    this.swingDuration = Math.max(0.12, duration);
    this.swingProgress = 1.0;
    if (mode === 'vibrate') {
      this.vibrateTime = 0.22;
    }
  }

  update(dt, elapsed, isMoving, visible = true) {
    this.root.visible = visible;
    if (!visible) return;

    // Walking Lissajous bob
    if (isMoving) {
      this.bobPhase += dt * 9.5;
    }
    const bobAmp = isMoving ? 0.018 : 0.004;
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobPhase)) * bobAmp * 1.15 + Math.sin(elapsed * 1.8) * 0.004;

    // Right arm animation
    let rx = 0;
    let ry = 0;
    let rz = 0;
    let rPosZ = -0.58;
    if (this.swingProgress > 0) {
      this.swingProgress = Math.max(0, this.swingProgress - dt / this.swingDuration);
      const p = 1 - this.swingProgress; // 0 -> 1
      if (this.swingMode === 'hammer') {
        const arc = p < 0.3 ? (p / 0.3) * 0.45 : p < 0.55 ? 0.45 - ((p - 0.3) / 0.25) * 1.55 : -1.1 + ((p - 0.55) / 0.45) * 1.1;
        rx = arc;
        rPosZ = -0.58 - Math.sin(p * Math.PI) * 0.08;
      } else if (this.swingMode === 'scoop') {
        rx = -Math.sin(p * Math.PI) * 0.5;
        ry = Math.sin(p * Math.PI) * 0.22;
      } else if (this.swingMode === 'pour') {
        rz = Math.sin(p * Math.PI) * 0.55;
      }
    }

    // Power tool animations
    if (this.vibrateTime > 0) {
      this.vibrateTime -= dt;
      rx += (Math.random() - 0.5) * 0.06;
      rPosZ += Math.sin(elapsed * 65) * 0.025;
      if (this.pneumaticPiston) {
        this.pneumaticPiston.position.z = -0.24 - Math.abs(Math.sin(elapsed * 60)) * 0.07;
      }
    }
    if (this.electricBit && this.activeTool === 'electric_breaker') {
      this.electricBit.rotation.y += dt * (this.vibrateTime > 0 ? 28 : 4);
    }
    if (this.ultrasonicRings.length && this.activeTool === 'ultrasonic') {
      this.ultrasonicRings.forEach((r, idx) => {
        const pulse = 1 + Math.sin(elapsed * 12 + idx * 1.3) * 0.14;
        r.scale.setScalar(pulse);
      });
    }

    // Adapt arm X position on narrow portrait mobile screens so hands & hammer stay visible
    const isPortrait = window.innerHeight > window.innerWidth;
    const armScaleX = isPortrait ? 0.36 : 1.0;

    this.rightPivot.position.set(0.42 * armScaleX + bobX, -0.34 + bobY, rPosZ);
    this.rightPivot.rotation.set(rx, ry, rz);

    // Left arm animation
    const targetLeftY = this.leftMode === 'idle' ? -0.44 : -0.34;
    this.leftPivot.position.x = -0.44 * armScaleX - bobX * 0.8;
    this.leftPivot.position.y += (targetLeftY + bobY - this.leftPivot.position.y) * Math.min(1, dt * 10);
    if (this.leftMode === 'sack' && this.swingMode === 'pour' && this.swingProgress > 0) {
      this.leftPivot.rotation.x = Math.sin((1 - this.swingProgress) * Math.PI) * -0.45;
      this.leftPivot.rotation.z = Math.sin((1 - this.swingProgress) * Math.PI) * -0.5;
    } else if (this.leftMode === 'nut' && this.swingProgress > 0 && this.swingMode === 'hammer') {
      this.leftPivot.rotation.x = -0.15;
      this.leftPivot.rotation.z = 0;
    } else {
      this.leftPivot.rotation.x += (0 - this.leftPivot.rotation.x) * Math.min(1, dt * 10);
      this.leftPivot.rotation.z += (0 - this.leftPivot.rotation.z) * Math.min(1, dt * 10);
    }
  }
}
