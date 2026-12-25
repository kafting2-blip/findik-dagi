import * as THREE from 'three';
import { WORLD_POS } from './SceneManager.js';
import { createSignTexture, updateSignTexture } from './Textures.js';
import { formatNum, getMountainVisualRatio } from './Economy.js';

export function createHazelnutLatheGeometry(segments = 10) {
  // Teardrop hazelnut profile: flat pale hilum base (y=0) -> plump belly -> pointed dark tip (y=1.18)
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.32, 0.02),
    new THREE.Vector2(0.47, 0.16),
    new THREE.Vector2(0.50, 0.42),
    new THREE.Vector2(0.42, 0.72),
    new THREE.Vector2(0.24, 0.96),
    new THREE.Vector2(0.06, 1.12),
    new THREE.Vector2(0.0, 1.18)
  ];
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.center();
  return geo;
}

export class Mountain {
  constructor(scene, textures, quality = 'high') {
    this.scene = scene;
    this.textures = textures;
    this.center = WORLD_POS.mountain.clone();

    this.baseRadius = 12.2;
    this.baseHeight = 10.6;
    this.currentScale = 1.0;
    this.targetScale = 1.0;
    this.currentRadius = this.baseRadius;
    this.shakeAmount = 0;

    this.group = new THREE.Group();
    this.group.position.copy(this.center);
    this.scene.add(this.group);

    this.coreGroup = new THREE.Group();
    this.group.add(this.coreGroup);

    this._buildCoreMound();
    this._buildInstancedHazelnuts(quality);
    this._buildGoldenTrophy();
    this._buildSignpost();

    this.lastSignText = '';
  }

  _moundHeightAt(x, z) {
    const r = Math.hypot(x, z) / this.baseRadius;
    if (r >= 1) return 0;
    const angle = Math.atan2(z, x);
    // Natural multi-lobe organic poured mountain profile
    const lobe = 1.0 + 0.06 * Math.sin(angle * 3.0 + 0.4) + 0.04 * Math.cos(angle * 5.0 - 0.8);
    const rr = Math.min(1, r / lobe);
    const baseShape = Math.pow(1 - rr * rr, 1.15);
    const ripple = 0.22 * Math.sin(x * 0.7 + z * 0.5) * (1 - rr) * rr;
    return Math.max(0, (baseShape * this.baseHeight) + ripple);
  }

  _buildCoreMound() {
    const radialSegs = 40;
    const ringSegs = 22;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let ir = 0; ir <= ringSegs; ir++) {
      const rf = ir / ringSegs;
      for (let ia = 0; ia <= radialSegs; ia++) {
        const af = ia / radialSegs;
        const a = af * Math.PI * 2;
        const rad = rf * this.baseRadius;
        const x = Math.cos(a) * rad;
        const z = Math.sin(a) * rad;
        const y = this._moundHeightAt(x, z);
        positions.push(x, y, z);
        uvs.push(af * 3.5, rf * 2.5);
      }
    }

    const row = radialSegs + 1;
    for (let ir = 0; ir < ringSegs; ir++) {
      for (let ia = 0; ia < radialSegs; ia++) {
        const a = ir * row + ia;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: this.textures.mountainCore,
      bumpMap: this.textures.mountainBump,
      bumpScale: 0.14,
      roughness: 0.72,
      metalness: 0.04
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.coreGroup.add(mesh);
  }

  _buildInstancedHazelnuts(quality) {
    // Small, densely packed realistic hazelnuts blanketing the entire mountain surface!
    const count = quality === 'high' ? 5200 : quality === 'medium' ? 3200 : 1850;
    const nutGeo = createHazelnutLatheGeometry(8);
    // Keep base color 0xffffff so setColorAt multiplies cleanly!
    const nutMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.hazelnutAlbedo,
      bumpMap: this.textures.hazelnutBump,
      bumpScale: 0.03,
      roughness: 0.56,
      metalness: 0.05
    });

    const inst = new THREE.InstancedMesh(nutGeo, nutMat, count);
    inst.castShadow = false;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const jitterPalette = [0xffffff, 0xf2dfc6, 0xdfc1a0, 0xecd0b0, 0xcba884, 0xf7e7cf];

    for (let i = 0; i < count; i++) {
      // Bias slightly toward outer & lower visible slope for rich foreground detail
      const u = Math.random();
      const rad = Math.pow(u, 0.56) * (this.baseRadius - 0.15);
      const a = Math.random() * Math.PI * 2;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      const y = this._moundHeightAt(x, z);

      // Small scale: 0.12 - 0.18m visually crisp & crowded
      const s = 0.19 + Math.random() * 0.10;
      dummy.position.set(x, y + 0.03, z);
      dummy.rotation.set(Math.random() * Math.PI * 2, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2);
      dummy.scale.set(s * 0.94, s * 1.05, s * 0.94);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      color.setHex(jitterPalette[i % jitterPalette.length]);
      inst.setColorAt(i, color);
    }

    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.coreGroup.add(inst);
    this.nutInstancedMesh = inst;
  }

  _buildGoldenTrophy() {
    const tGrp = new THREE.Group();
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.35, 1.1, 16),
      new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.6, metalness: 0.2 })
    );
    pedestal.position.y = 0.55;
    tGrp.add(pedestal);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xf6c343,
      metalness: 0.88,
      roughness: 0.18,
      emissive: 0x5c3e04,
      emissiveIntensity: 0.35
    });
    const giantNut = new THREE.Mesh(createHazelnutLatheGeometry(18), goldMat);
    giantNut.scale.setScalar(1.65);
    giantNut.position.y = 2.4;
    tGrp.add(giantNut);

    this.trophyGroup = tGrp;
    this.trophyNut = giantNut;
    this.trophyGroup.visible = false;
    this.group.add(tGrp);
  }

  _buildSignpost() {
    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.planks, roughness: 0.9 });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 0.18), woodMat);
    post.position.set(5.4, 1.25, 10.46);
    post.castShadow = true;
    this.group.add(post);

    this.signObj = createSignTexture('FINDIK DAĞI', '1.000.000.000', '#382213', '#e0a943', '#fff5dc');
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.15, 0.12),
      [
        woodMat, woodMat, woodMat, woodMat,
        new THREE.MeshBasicMaterial({ map: this.signObj.tex }),
        woodMat
      ]
    );
    board.position.set(5.4, 2.55, 10.6);
    board.rotation.y = -0.26;
    board.castShadow = true;
    this.group.add(board);
  }

  triggerHit(strength = 1) {
    this.shakeAmount = Math.min(0.16, this.shakeAmount + 0.06 * strength);
  }

  getApproachPoint(fromPos, extraPad = 1.15) {
    const dx = fromPos.x - this.center.x;
    const dz = fromPos.z - this.center.z;
    const len = Math.hypot(dx, dz) || 1;
    const r = Math.max(2.0, this.currentRadius + extraPad);
    return new THREE.Vector3(this.center.x + (dx / len) * r, 0, this.center.z + (dz / len) * r);
  }

  update(dt, elapsed, remaining) {
    this.targetScale = getMountainVisualRatio(remaining);
    this.currentScale += (this.targetScale - this.currentScale) * Math.min(1, dt * 3.5);

    if (remaining <= 0 && this.currentScale < 0.08) {
      this.coreGroup.visible = false;
      this.trophyGroup.visible = true;
      this.trophyNut.rotation.y += dt * 1.1;
      this.trophyNut.position.y = 2.4 + Math.sin(elapsed * 2.2) * 0.16;
      this.currentRadius = 1.6;
    } else {
      this.coreGroup.visible = true;
      this.trophyGroup.visible = false;
      const sx = this.currentScale;
      const sy = this.currentScale;
      this.coreGroup.scale.set(sx, sy, sx);
      this.currentRadius = Math.max(1.2, this.baseRadius * this.currentScale);
    }

    // Subtle shake feedback when struck/scooped
    if (this.shakeAmount > 0.001) {
      this.coreGroup.position.x = (Math.random() - 0.5) * this.shakeAmount;
      this.coreGroup.position.z = (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 0.5);
    } else {
      this.coreGroup.position.set(0, 0, 0);
    }

    // Update signpost periodically
    const txt = remaining <= 0 ? 'TAMAMLANDI!' : formatNum(remaining);
    if (txt !== this.lastSignText) {
      this.lastSignText = txt;
      updateSignTexture(this.signObj, 'FINDIK DAĞI', txt, '#382213', '#e0a943', '#fff5dc');
    }
  }
}
