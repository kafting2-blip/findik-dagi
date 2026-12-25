import * as THREE from 'three';
import { getTextures } from './textures';
import { TOTAL_HAZELNUTS } from './types';

export const MOUNTAIN_POS = new THREE.Vector3(0, 0, -14.2);
export const MOUNTAIN_BASE_RADIUS = 6.9;
export const MOUNTAIN_BASE_HEIGHT = 5.4;

export const ANVIL_POS = new THREE.Vector3(-3.3, 0, -3.4);
export const ANVIL_RADIUS = 0.72;

export const STALL_POS = new THREE.Vector3(5.4, 0, -2.6);
export const STALL_RADIUS = 2.05;

export const YARD_BOUND_RADIUS = 24.5;

/** Realistic pointed-tip hazelnut LatheGeometry (small: ~0.045m radius) */
export function createHazelnutGeometry(scale = 1.0): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.042 * scale),
    new THREE.Vector2(0.026 * scale, -0.040 * scale),
    new THREE.Vector2(0.042 * scale, -0.026 * scale),
    new THREE.Vector2(0.047 * scale, -0.005 * scale),
    new THREE.Vector2(0.044 * scale, 0.018 * scale),
    new THREE.Vector2(0.032 * scale, 0.036 * scale),
    new THREE.Vector2(0.014 * scale, 0.050 * scale),
    new THREE.Vector2(0.002 * scale, 0.056 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  isKernel: boolean;
}

export class WorldScene {
  public readonly group = new THREE.Group();
  public mountainGroup = new THREE.Group();
  public mountainCore!: THREE.Mesh;
  public mountainInstanced!: THREE.InstancedMesh;
  public mountainScale = 1.0;
  public currentMountainRadius = MOUNTAIN_BASE_RADIUS;
  public currentMountainHeight = MOUNTAIN_BASE_HEIGHT;

  public anvilTopY = 0.94;
  private anvilNutsGroup = new THREE.Group();
  private anvilNutMeshes: THREE.Mesh[] = [];

  private merchantGroup = new THREE.Group();
  private truckGroup = new THREE.Group();
  private truckActive = false;

  private grassInstanced: THREE.InstancedMesh | null = null;
  private grassCount = 0;
  private grassBaseMatrices: THREE.Matrix4[] = [];
  private clouds: THREE.Mesh[] = [];
  private swayingTrees: THREE.Object3D[] = [];

  private particles: BurstParticle[] = [];
  private shellGeo = new THREE.TetrahedronGeometry(0.024, 0);
  private kernelGeo = new THREE.SphereGeometry(0.023, 7, 7);
  private shellMat: THREE.MeshStandardMaterial;
  private kernelMat: THREE.MeshStandardMaterial;
  private shakeTimer = 0;

  private surfaceNutBase: { pos: THREE.Vector3; quat: THREE.Quaternion; sc: number }[] = [];
  private quality: 'low' | 'medium' | 'high' = 'high';
  private maxSurfaceNuts = 2600;
  private dummy = new THREE.Object3D();

  constructor(private scene: THREE.Scene, quality: 'low' | 'medium' | 'high') {
    this.quality = quality;
    const tex = getTextures();
    this.shellMat = new THREE.MeshStandardMaterial({
      color: '#7c431c',
      roughness: 0.72,
      metalness: 0.04,
      map: tex.hazelnutShell,
    });
    this.kernelMat = new THREE.MeshStandardMaterial({
      color: '#f2ca74',
      roughness: 0.42,
      metalness: 0.05,
      map: tex.kernel,
      emissive: '#3d2400',
      emissiveIntensity: 0.14,
    });

    this.buildSkyAndMountains();
    this.buildGroundAndPaths();
    this.buildHazelnutMountain();
    this.buildStumpAnvil();
    this.buildRedMarketStall();
    this.buildMerchantTruck();
    this.buildOrchardPerimeter();
    this.buildGrass(quality);
    this.buildParticles();

    this.scene.add(this.group);
  }

  private buildSkyAndMountains(): void {
    // Sky dome shader for crisp Karadeniz sunny morning sky
    const skyGeo = new THREE.SphereGeometry(140, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#2c79c9') },
        midColor: { value: new THREE.Color('#7fc0e8') },
        horizonColor: { value: new THREE.Color('#d9efd8') },
        sunDir: { value: new THREE.Vector3(0.45, 0.55, -0.55).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.28, 0.85, h));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.94, 0.78) * pow(sunDot, 120.0) * 0.95;
          col += vec3(1.0, 0.92, 0.72) * pow(sunDot, 10.0) * 0.22;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.group.add(new THREE.Mesh(skyGeo, skyMat));

    // Distant lush Pontic hills
    const hillMat = new THREE.MeshStandardMaterial({
      color: '#315935',
      roughness: 0.96,
      metalness: 0.0,
    });
    const farHillMat = new THREE.MeshStandardMaterial({
      color: '#466f58',
      roughness: 0.98,
    });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const dist = 58 + (i % 3) * 14;
      const h = 14 + (i % 4) * 5.5;
      const r = 18 + (i % 3) * 8;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), i % 2 === 0 ? hillMat : farHillMat);
      hill.position.set(Math.cos(ang) * dist, h * 0.36 - 2, Math.sin(ang) * dist);
      hill.scale.set(1.3, 0.72, 1.0);
      this.group.add(hill);
    }

    // Soft puffy clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#f8faf8',
      roughness: 0.95,
      emissive: '#dbeaf5',
      emissiveIntensity: 0.25,
    });
    for (let i = 0; i < 10; i++) {
      const cg = new THREE.Group();
      const parts = 3 + (i % 2);
      for (let p = 0; p < parts; p++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(2.6 + (p % 2) * 1.4, 8, 6),
          cloudMat
        );
        puff.position.set((p - 1) * 2.8, (p % 2) * 0.9, (p % 3) * 0.6);
        puff.scale.set(1.3, 0.55, 0.85);
        cg.add(puff);
      }
      const ang = (i / 10) * Math.PI * 2;
      const meshWrap = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), cloudMat);
      meshWrap.visible = true;
      meshWrap.add(cg);
      meshWrap.position.set(Math.cos(ang) * 52, 26 + (i % 3) * 4.5, Math.sin(ang) * 52);
      this.clouds.push(meshWrap);
      this.group.add(meshWrap);
    }
  }

  private buildGroundAndPaths(): void {
    const tex = getTextures();
    // Main green meadow
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(95, 48),
      new THREE.MeshStandardMaterial({
        map: tex.grass,
        roughness: 0.94,
        metalness: 0.0,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Worn dirt harman yard center
    const dirt = new THREE.Mesh(
      new THREE.CircleGeometry(15.5, 40),
      new THREE.MeshStandardMaterial({
        map: tex.dirt,
        roughness: 0.92,
        transparent: true,
        opacity: 0.78,
      })
    );
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.set(0, 0.012, -5.5);
    dirt.receiveShadow = true;
    this.group.add(dirt);

    // Blue woven harman tarp underneath the Hazelnut Mountain
    const tarp = new THREE.Mesh(
      new THREE.CircleGeometry(MOUNTAIN_BASE_RADIUS + 1.15, 36),
      new THREE.MeshStandardMaterial({
        map: tex.tarp,
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    tarp.rotation.x = -Math.PI / 2;
    tarp.position.set(MOUNTAIN_POS.x, 0.025, MOUNTAIN_POS.z);
    tarp.receiveShadow = true;
    this.group.add(tarp);

    // Simple wooden path stepping stones leading from spawn toward yard
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#8d8b85', roughness: 0.88 });
    for (let i = 0; i < 6; i++) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.05, 8), stoneMat);
      st.position.set(Math.sin(i * 0.9) * 0.35, 0.02, 2.2 - i * 1.15);
      st.scale.set(1.2, 1, 0.8);
      st.receiveShadow = true;
      this.group.add(st);
    }
  }

  private buildHazelnutMountain(): void {
    const tex = getTextures();
    this.mountainGroup.position.copy(MOUNTAIN_POS);

    // Sculpted core cone with natural heaped slope (y = 0 at base)
    const radialSeg = 36;
    const heightSeg = 14;
    const geo = new THREE.ConeGeometry(MOUNTAIN_BASE_RADIUS, MOUNTAIN_BASE_HEIGHT, radialSeg, heightSeg, false);
    geo.translate(0, MOUNTAIN_BASE_HEIGHT / 2, 0);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const t = y / MOUNTAIN_BASE_HEIGHT; // 0 bottom -> 1 top
      if (r > 0.01 && t < 0.99) {
        // Organic rounded dome-like heap profile
        const bulge = 1.0 + Math.sin(t * Math.PI) * 0.16;
        const ripple =
          1.0 +
          Math.sin(Math.atan2(z, x) * 5 + t * 4) * 0.045 +
          Math.cos(Math.atan2(z, x) * 3 - t * 3) * 0.035 +
          (rand() - 0.5) * 0.03;
        pos.setX(i, x * bulge * ripple);
        pos.setZ(i, z * bulge * ripple);
        // Slightly round peak
        if (t > 0.82) {
          pos.setY(i, y - (t - 0.82) * 1.15);
        }
      } else if (t >= 0.99) {
        pos.setY(i, MOUNTAIN_BASE_HEIGHT * 0.93);
      }
    }
    geo.computeVertexNormals();

    this.mountainCore = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: tex.mountainSurface,
        bumpMap: tex.mountainBump,
        bumpScale: 0.16,
        roughness: 0.72,
        metalness: 0.04,
      })
    );
    this.mountainCore.castShadow = true;
    this.mountainCore.receiveShadow = true;
    this.mountainGroup.add(this.mountainCore);

    // Dense surface layer of SMALL pointed striped hazelnuts (InstancedMesh)
    this.maxSurfaceNuts = this.quality === 'low' ? 1200 : this.quality === 'medium' ? 2000 : 2800;
    const nutGeo = createHazelnutGeometry(1.0); // ~4.5cm small nuts!
    const nutMat = new THREE.MeshStandardMaterial({
      map: tex.hazelnutShell,
      roughness: 0.62,
      metalness: 0.04,
    });
    this.mountainInstanced = new THREE.InstancedMesh(nutGeo, nutMat, this.maxSurfaceNuts);
    this.mountainInstanced.castShadow = false;
    this.mountainInstanced.receiveShadow = true;

    const palette = [
      new THREE.Color('#b67237'),
      new THREE.Color('#9c5a27'),
      new THREE.Color('#c98542'),
      new THREE.Color('#7f461d'),
      new THREE.Color('#a8662f'),
    ];

    const e = new THREE.Euler();
    for (let i = 0; i < this.maxSurfaceNuts; i++) {
      const isSkirt = i < 360;
      let px: number, py: number, pz: number;
      if (isSkirt) {
        const ang = rand() * Math.PI * 2;
        const dist = MOUNTAIN_BASE_RADIUS * (0.94 + rand() * 0.24);
        px = Math.cos(ang) * dist;
        pz = Math.sin(ang) * dist;
        py = 0.03 + rand() * 0.05;
      } else {
        const ang = rand() * Math.PI * 2;
        // Bias slightly toward lower/middle visible slopes where camera looks
        const t = Math.pow(rand(), 0.78) * 0.92;
        const baseR = (1 - t) * MOUNTAIN_BASE_RADIUS;
        const bulge = 1.0 + Math.sin(t * Math.PI) * 0.16;
        const ripple =
          1.0 +
          Math.sin(ang * 5 + t * 4) * 0.045 +
          Math.cos(ang * 3 - t * 3) * 0.035;
        const r = baseR * bulge * ripple + 0.025;
        px = Math.cos(ang) * r;
        pz = Math.sin(ang) * r;
        py = t * MOUNTAIN_BASE_HEIGHT - (t > 0.82 ? (t - 0.82) * 1.15 : 0) + 0.02;
      }

      e.set(rand() * Math.PI, rand() * Math.PI * 2, rand() * Math.PI);
      const q = new THREE.Quaternion().setFromEuler(e);
      const sc = 0.78 + rand() * 0.42; // genuinely small!
      this.surfaceNutBase.push({ pos: new THREE.Vector3(px, py, pz), quat: q, sc });
      this.dummy.position.set(px, py, pz);
      this.dummy.quaternion.copy(q);
      this.dummy.scale.setScalar(sc * 1.65);
      this.dummy.updateMatrix();
      this.mountainInstanced.setMatrixAt(i, this.dummy.matrix);
      this.mountainInstanced.setColorAt(i, palette[Math.floor(rand() * palette.length)]);
    }
    this.mountainInstanced.instanceMatrix.needsUpdate = true;
    if (this.mountainInstanced.instanceColor) this.mountainInstanced.instanceColor.needsUpdate = true;
    this.mountainGroup.add(this.mountainInstanced);

    this.group.add(this.mountainGroup);
  }

  public triggerMountainShake(): void {
    this.shakeTimer = 0.18;
  }

  public updateMountainScale(remaining: number): void {
    if (remaining <= 0) {
      this.mountainGroup.visible = false;
      this.currentMountainRadius = 0.6;
      this.currentMountainHeight = 0.1;
      return;
    }
    this.mountainGroup.visible = true;
    const ratio = Math.max(0, Math.min(1, remaining / TOTAL_HAZELNUTS));
    const targetScale = Math.max(0.08, Math.pow(ratio, 0.28));
    this.mountainScale += (targetScale - this.mountainScale) * 0.12;

    const jitter = this.shakeTimer > 0 ? Math.sin(this.shakeTimer * 70) * 0.015 : 0;
    this.mountainCore.scale.set(
      this.mountainScale + jitter,
      this.mountainScale - jitter * 0.6,
      this.mountainScale + jitter
    );
    this.mountainInstanced.scale.set(
      this.mountainScale + jitter,
      this.mountainScale - jitter * 0.6,
      this.mountainScale + jitter
    );
    this.currentMountainRadius = MOUNTAIN_BASE_RADIUS * this.mountainScale;
    this.currentMountainHeight = MOUNTAIN_BASE_HEIGHT * this.mountainScale;
  }

  private buildStumpAnvil(): void {
    const tex = getTextures();
    const g = new THREE.Group();
    g.position.copy(ANVIL_POS);

    // Wide sturdy oak stump
    const stump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.68, 0.9, 18),
      [
        new THREE.MeshStandardMaterial({ map: tex.woodBark, roughness: 0.92 }),
        new THREE.MeshStandardMaterial({ map: tex.treeRings, roughness: 0.78 }),
        new THREE.MeshStandardMaterial({ color: '#432d1c', roughness: 0.95 }),
      ]
    );
    stump.position.y = 0.45;
    stump.castShadow = true;
    stump.receiveShadow = true;
    g.add(stump);

    // Forged iron hoop band
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.585, 0.605, 0.11, 20, 1, true),
      new THREE.MeshStandardMaterial({
        map: tex.brushedMetal,
        color: '#3f454d',
        roughness: 0.42,
        metalness: 0.78,
        side: THREE.DoubleSide,
      })
    );
    band.position.y = 0.72;
    g.add(band);

    // Small steel cracking plate on top
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.30, 0.04, 16),
      new THREE.MeshStandardMaterial({
        map: tex.brushedMetal,
        color: '#8f99a3',
        roughness: 0.35,
        metalness: 0.85,
      })
    );
    plate.position.y = 0.91;
    plate.castShadow = true;
    plate.receiveShadow = true;
    g.add(plate);

    // Small resting burlap pouch next to stump
    const pouch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.28, 0.36, 12),
      new THREE.MeshStandardMaterial({ map: tex.burlap, roughness: 0.94 })
    );
    pouch.position.set(-0.62, 0.18, 0.32);
    pouch.rotation.z = 0.12;
    pouch.castShadow = true;
    g.add(pouch);

    // Visible small hazelnuts waiting to be cracked on anvil top
    const miniGeo = createHazelnutGeometry(1.1);
    const miniMat = new THREE.MeshStandardMaterial({
      map: tex.hazelnutShell,
      roughness: 0.62,
    });
    for (let i = 0; i < 12; i++) {
      const nut = new THREE.Mesh(miniGeo, miniMat);
      const a = (i / 12) * Math.PI * 2;
      const r = i === 0 ? 0 : 0.08 + (i % 3) * 0.065;
      nut.position.set(Math.cos(a) * r, 0.955, Math.sin(a) * r);
      nut.rotation.set(0.4 + (i % 4) * 0.3, a, 0.5);
      nut.visible = false;
      this.anvilNutMeshes.push(nut);
      this.anvilNutsGroup.add(nut);
    }
    g.add(this.anvilNutsGroup);

    // Wooden sign post "KÜTÜK ÖRS"
    const sign = this.createWorldSign('KÜTÜK ÖRS', '#5c381a', '#fff0c8');
    sign.position.set(0, 1.55, -0.58);
    g.add(sign);

    this.group.add(g);
  }

  public updateAnvilNuts(rawInSack: number): void {
    const show = Math.min(this.anvilNutMeshes.length, rawInSack);
    for (let i = 0; i < this.anvilNutMeshes.length; i++) {
      this.anvilNutMeshes[i].visible = i < show;
    }
  }

  private buildRedMarketStall(): void {
    const tex = getTextures();
    const g = new THREE.Group();
    g.position.copy(STALL_POS);
    g.rotation.y = -0.35;

    const redMat = new THREE.MeshStandardMaterial({ color: '#b82828', roughness: 0.65 });
    const woodMat = new THREE.MeshStandardMaterial({ map: tex.woodPlank, roughness: 0.8 });

    // Counter base
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.0, 1.4), redMat);
    base.position.y = 0.5;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Wooden countertop
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.1, 1.65), woodMat);
    top.position.y = 1.04;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    // 4 Corner posts
    const postOffsets = [
      [-1.55, -0.6],
      [1.55, -0.6],
      [-1.55, 0.6],
      [1.55, 0.6],
    ];
    postOffsets.forEach(([px, pz]) => {
      const h = pz < 0 ? 2.55 : 2.3;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.12), woodMat);
      post.position.set(px, h / 2, pz);
      post.castShadow = true;
      g.add(post);
    });

    // Red-white striped awning roof
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(3.85, 0.12, 2.2),
      new THREE.MeshStandardMaterial({ map: tex.redAwning, roughness: 0.82 })
    );
    awning.position.set(0, 2.52, 0.08);
    awning.rotation.x = 0.18;
    awning.castShadow = true;
    g.add(awning);

    // Brass balance scale on counter
    const brassMat = new THREE.MeshStandardMaterial({ color: '#cfa03c', roughness: 0.3, metalness: 0.82 });
    const sStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 0.52, 10), brassMat);
    sStand.position.set(-0.75, 1.35, 0.1);
    g.add(sStand);
    const sBar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.03, 0.04), brassMat);
    sBar.position.set(-0.75, 1.56, 0.1);
    g.add(sBar);
    [-1.02, -0.48].forEach((px) => {
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.04, 12), brassMat);
      pan.position.set(px, 1.34, 0.1);
      g.add(pan);
    });

    // Crates filled with golden hazelnut kernels
    for (let i = 0; i < 2; i++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.36, 0.54), woodMat);
      crate.position.set(0.45 + i * 0.78, 1.25, 0.05);
      crate.castShadow = true;
      g.add(crate);
      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), this.kernelMat);
      pile.scale.set(1.0, 0.52, 0.85);
      pile.position.set(0.45 + i * 0.78, 1.4, 0.05);
      g.add(pile);
    }

    // Merchant NPC behind counter
    this.merchantGroup = this.createSimpleHuman('#244f38', '#f1c27d', '#5c2d16', true);
    this.merchantGroup.position.set(0, 0, -1.15);
    g.add(this.merchantGroup);

    // Big sign
    const sign = this.createWorldSign('FINDIK TÜCCARI • SATIŞ', '#a81e1e', '#fff5d6', 2.4, 0.52);
    sign.position.set(0, 2.98, 0.85);
    g.add(sign);

    this.group.add(g);
  }

  private buildMerchantTruck(): void {
    const g = new THREE.Group();
    g.position.set(10.6, 0, -4.5);
    g.rotation.y = -0.5;
    g.visible = false;

    const cabMat = new THREE.MeshStandardMaterial({ color: '#d44c24', roughness: 0.48, metalness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#24272b', roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#78b0cc', roughness: 0.15, metalness: 0.6 });
    const bedMat = new THREE.MeshStandardMaterial({ color: '#755331', roughness: 0.85 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.5, 4.6), darkMat);
    chassis.position.y = 0.65;
    chassis.castShadow = true;
    g.add(chassis);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.35, 1.75), cabMat);
    cab.position.set(0, 1.55, 1.25);
    cab.castShadow = true;
    g.add(cab);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.65, 0.08), glassMat);
    windshield.position.set(0, 1.75, 2.13);
    g.add(windshield);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 2.65), bedMat);
    bed.position.set(0, 1.2, -0.95);
    bed.castShadow = true;
    g.add(bed);

    // Burlap sacks stacked in truck bed
    const sackMat = new THREE.MeshStandardMaterial({ map: getTextures().burlap, roughness: 0.94 });
    for (let i = 0; i < 6; i++) {
      const sack = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), sackMat);
      sack.scale.set(1.0, 0.85, 1.15);
      sack.position.set((i % 2 === 0 ? -0.45 : 0.45), 1.65 + (i >= 4 ? 0.35 : 0), -1.65 + (i % 3) * 0.68);
      g.add(sack);
    }

    // 4 wheels
    const wGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.3, 14);
    wGeo.rotateZ(Math.PI / 2);
    [
      [-1.08, 0.46, 1.4],
      [1.08, 0.46, 1.4],
      [-1.08, 0.46, -1.25],
      [1.08, 0.46, -1.25],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.position.set(wx, wy, wz);
      w.castShadow = true;
      g.add(w);
    });

    this.truckGroup = g;
    this.group.add(g);
  }

  public setTruckVisible(visible: boolean): void {
    this.truckActive = visible;
    this.truckGroup.visible = visible;
  }

  private buildOrchardPerimeter(): void {
    const tex = getTextures();
    const fenceMat = new THREE.MeshStandardMaterial({ map: tex.woodPlank, roughness: 0.88 });

    // Wooden fence ring around yard
    const posts = 32;
    const fenceR = 25.6;
    for (let i = 0; i < posts; i++) {
      const a = (i / posts) * Math.PI * 2;
      const a2 = ((i + 1) / posts) * Math.PI * 2;
      const px = Math.cos(a) * fenceR;
      const pz = Math.sin(a) * fenceR;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 0.18), fenceMat);
      post.position.set(px, 0.62, pz);
      post.castShadow = true;
      this.group.add(post);

      const mx = (px + Math.cos(a2) * fenceR) * 0.5;
      const mz = (pz + Math.sin(a2) * fenceR) * 0.5;
      const len = Math.hypot(Math.cos(a2) * fenceR - px, Math.sin(a2) * fenceR - pz);
      const railAng = Math.atan2(Math.cos(a2) * fenceR - px, Math.sin(a2) * fenceR - pz);
      [0.45, 0.92].forEach((ry) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, len), fenceMat);
        rail.position.set(mx, ry, mz);
        rail.rotation.y = railAng;
        this.group.add(rail);
      });
    }

    // Traditional Karadeniz Serender (elevated wooden granary) in background
    const serender = this.buildSerender();
    serender.position.set(-14.5, 0, -18.5);
    serender.rotation.y = 0.52;
    this.group.add(serender);

    // Multi-stem hazelnut orchard trees ("fındık ocakları") & pines outside fence
    const trunkMat = new THREE.MeshStandardMaterial({ map: tex.woodBark, roughness: 0.94 });
    const leafColors = ['#2f6b29', '#3d7d31', '#275925', '#4c8736'];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + (i % 3) * 0.05;
      const dist = 28.5 + (i % 4) * 5.2;
      const tree = new THREE.Group();
      tree.position.set(Math.cos(a) * dist, 0, Math.sin(a) * dist);
      const s = 0.85 + (i % 5) * 0.16;
      tree.scale.setScalar(s);

      if (i % 3 === 0) {
        // Tall Karadeniz pine
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 4.5, 7), trunkMat);
        tr.position.y = 2.25;
        tr.castShadow = true;
        tree.add(tr);
        const lm = new THREE.MeshStandardMaterial({ color: '#1f4d28', roughness: 0.9 });
        for (let k = 0; k < 3; k++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(2.3 - k * 0.5, 3.0, 7), lm);
          cone.position.y = 3.8 + k * 1.85;
          cone.castShadow = true;
          tree.add(cone);
        }
      } else {
        // Multi-stem hazelnut bush (ocak)
        const lm = new THREE.MeshStandardMaterial({
          color: leafColors[i % leafColors.length],
          roughness: 0.86,
        });
        for (let st = 0; st < 4; st++) {
          const sa = (st / 4) * Math.PI * 2;
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 2.7, 6), trunkMat);
          stem.position.set(Math.cos(sa) * 0.25, 1.3, Math.sin(sa) * 0.25);
          stem.rotation.z = Math.cos(sa) * 0.22;
          stem.rotation.x = Math.sin(sa) * 0.22;
          tree.add(stem);

          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), lm);
          crown.position.set(Math.cos(sa) * 0.72, 2.75 + (st % 2) * 0.3, Math.sin(sa) * 0.72);
          crown.castShadow = true;
          tree.add(crown);
        }
      }
      this.swayingTrees.push(tree);
      this.group.add(tree);
    }

    // Decorative burlap sacks beside the mountain edge
    const sackMat = new THREE.MeshStandardMaterial({ map: tex.burlap, roughness: 0.94 });
    [
      [-7.2, -9.8, 0.2],
      [-7.8, -10.5, 0.6],
      [7.4, -10.2, -0.3],
    ].forEach(([sx, sz, ry]) => {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.78, 12), sackMat);
      s.position.set(sx, 0.39, sz);
      s.rotation.y = ry;
      s.castShadow = true;
      this.group.add(s);
    });
  }

  private buildSerender(): THREE.Group {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ map: getTextures().woodPlank, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: '#452b17', roughness: 0.9 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#8f3923', roughness: 0.82 });

    // 4 elevated wooden stilts with stone rat guards
    [
      [-2.1, -1.6],
      [2.1, -1.6],
      [-2.1, 1.6],
      [2.1, 1.6],
    ].forEach(([px, pz]) => {
      const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.0, 8), dark);
      stilt.position.set(px, 1.0, pz);
      stilt.castShadow = true;
      g.add(stilt);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 10), new THREE.MeshStandardMaterial({ color: '#8b867d', roughness: 0.9 }));
      disc.position.set(px, 1.9, pz);
      g.add(disc);
    });

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.0, 2.5, 4.0), wood);
    cabin.position.y = 3.25;
    cabin.castShadow = true;
    g.add(cabin);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.1, 4), roofMat);
    roof.position.y = 5.55;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(roof);

    return g;
  }

  private buildGrass(quality: 'low' | 'medium' | 'high'): void {
    const count = quality === 'low' ? 350 : quality === 'medium' ? 1400 : 3200;
    this.grassCount = count;
    const bladeGeo = new THREE.ConeGeometry(0.055, 0.34, 3);
    bladeGeo.translate(0, 0.17, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: '#5c9134',
      roughness: 0.88,
      metalness: 0.0,
    });
    const inst = new THREE.InstancedMesh(bladeGeo, mat, count);
    inst.receiveShadow = true;

    const palette = [
      new THREE.Color('#4d7d2c'),
      new THREE.Color('#659c39'),
      new THREE.Color('#77ab41'),
      new THREE.Color('#3f6c25'),
    ];

    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 4) {
      tries++;
      const a = Math.random() * Math.PI * 2;
      const r = 7.5 + Math.random() * 19.5;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      // Keep mountain tarp & anvil clear
      if (Math.hypot(x - MOUNTAIN_POS.x, z - MOUNTAIN_POS.z) < MOUNTAIN_BASE_RADIUS + 1.4) continue;
      if (Math.hypot(x - ANVIL_POS.x, z - ANVIL_POS.z) < 1.35) continue;
      if (Math.hypot(x - STALL_POS.x, z - STALL_POS.z) < 2.6) continue;

      this.dummy.position.set(x, 0, z);
      this.dummy.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.25);
      const sc = 0.75 + Math.random() * 0.85;
      this.dummy.scale.set(sc, sc * (0.8 + Math.random() * 0.5), sc);
      this.dummy.updateMatrix();
      inst.setMatrixAt(placed, this.dummy.matrix);
      inst.setColorAt(placed, palette[placed % palette.length]);
      this.grassBaseMatrices.push(this.dummy.matrix.clone());
      placed++;
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.grassInstanced = inst;
    this.group.add(inst);
  }

  private buildParticles(): void {
    for (let i = 0; i < 90; i++) {
      const isKernel = i % 3 === 0;
      const mesh = new THREE.Mesh(
        isKernel ? this.kernelGeo : this.shellGeo,
        isKernel ? this.kernelMat : this.shellMat
      );
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.8,
        isKernel,
      });
    }
  }

  public spawnCrackBurst(origin: THREE.Vector3, count = 12): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.life = 0.55 + Math.random() * 0.4;
      p.maxLife = p.life;
      p.mesh.visible = true;
      p.mesh.position.copy(origin);
      p.mesh.scale.setScalar(0.85 + Math.random() * 0.65);
      const a = Math.random() * Math.PI * 2;
      const spd = p.isKernel ? 1.1 + Math.random() * 1.6 : 1.8 + Math.random() * 2.8;
      p.vel.set(Math.cos(a) * spd, 2.2 + Math.random() * 2.6, Math.sin(a) * spd);
      p.rotVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      spawned++;
      if (spawned >= count) break;
    }
  }

  private createWorldSign(text: string, bg: string, fg: string, width = 1.4, height = 0.36): THREE.Mesh {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = fg;
    ctx.font = '800 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    );
    return mesh;
  }

  private createSimpleHuman(shirtColor: string, skinColor: string, hatColor: string, apron = false): THREE.Group {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.72 });
    const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.85 });
    const pants = new THREE.MeshStandardMaterial({ color: '#2b313a', roughness: 0.9 });
    const hat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.85 });

    const legGeo = new THREE.BoxGeometry(0.18, 0.72, 0.18);
    [-0.12, 0.12].forEach((lx) => {
      const leg = new THREE.Mesh(legGeo, pants);
      leg.position.set(lx, 0.36, 0);
      leg.castShadow = true;
      g.add(leg);
    });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.28), shirt);
    torso.position.y = 1.03;
    torso.castShadow = true;
    g.add(torso);

    if (apron) {
      const ap = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.56, 0.04),
        new THREE.MeshStandardMaterial({ color: '#f0e6d2', roughness: 0.9 })
      );
      ap.position.set(0, 0.95, 0.155);
      g.add(ap);
    }

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), skin);
    head.position.y = 1.54;
    head.castShadow = true;
    g.add(head);

    // Traditional Karadeniz flat cap (kasket)
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 12), hat);
    cap.position.y = 1.68;
    g.add(cap);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.14), hat);
    visor.position.set(0, 1.65, 0.18);
    g.add(visor);

    return g;
  }

  public update(dt: number, elapsed: number): void {
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Drift clouds gently
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += Math.sin(elapsed * 0.03 + i) * dt * 0.3;
    }

    // Sway distant trees subtly
    for (let i = 0; i < this.swayingTrees.length; i++) {
      this.swayingTrees[i].rotation.z = Math.sin(elapsed * 0.7 + i * 1.1) * 0.015;
    }

    // Gentle idle animation on Merchant NPC
    this.merchantGroup.position.y = Math.abs(Math.sin(elapsed * 2.1)) * 0.025;

    // Subtle idle engine rumble on Tüccar Kamyoneti when unlocked
    if (this.truckActive) {
      this.truckGroup.position.y = Math.sin(elapsed * 24) * 0.008;
    }

    // Update flying shell shards & golden kernels
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.03) {
        p.mesh.position.y = 0.03;
        p.vel.y *= -0.35;
        p.vel.x *= 0.6;
        p.vel.z *= 0.6;
      }
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
    }

    void this.grassCount;
    void this.grassInstanced;
  }
}
