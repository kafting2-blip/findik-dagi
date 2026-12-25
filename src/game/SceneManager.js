import * as THREE from 'three';
import { createSignTexture, updateSignTexture } from './Textures.js';
import { formatNum } from './Economy.js';

export const WORLD_POS = {
  mountain: new THREE.Vector3(0, 0, -14),
  anvil: new THREE.Vector3(-4.2, 0, 5.5),
  stall: new THREE.Vector3(9.5, 0, 5.5),
  fenceLimit: 30.5
};

export class SceneManager {
  constructor(container, textures, quality = 'high') {
    this.container = container;
    this.textures = textures;
    this.quality = quality;

    this.renderer = new THREE.WebGLRenderer({
      antialias: quality !== 'mobile',
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'mobile' ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    container.appendChild(this.renderer.domElement);

    // Main world scene + camera
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xd8e8ee, 0.0095);
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.12, 260);
    this.camera.rotation.order = 'YXZ';

    // Dedicated viewmodel scene + camera (prevents first-person hand clipping!)
    this.viewmodelScene = new THREE.Scene();
    this.viewmodelCamera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.04, 10);

    this.swayObjects = [];
    this.clouds = [];
    this.steamParticles = [];
    this.grassMesh = null;
    this.grassBaseMatrices = [];
    this.merchantGroup = null;
    this.stallSignObj = null;
    this.anvilTeaPos = new THREE.Vector3();

    this._setupLights();
    this._buildSky();
    this._buildGroundAndPaths();
    this._buildHillsAndTrees();
    this._buildFenceAndBarn();
    this._buildGrass();
    this._buildAnvil();
    this._buildMarketStall();
    this._buildParticles();

    window.addEventListener('resize', () => this.onResize());
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xd9f0ff, 0x6c8044, 0.92);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1cf, 2.25);
    this.sunLight.position.set(36, 48, 28);
    this.sunLight.castShadow = true;
    const shadowSize = this.quality === 'high' ? 2048 : 1024;
    this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 140;
    const d = 38;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    // Matching viewmodel lighting
    const vHemi = new THREE.HemisphereLight(0xeef6ff, 0x7a6a50, 1.05);
    const vSun = new THREE.DirectionalLight(0xfff3d8, 1.85);
    vSun.position.set(4, 6, 5);
    const vRim = new THREE.DirectionalLight(0xc2e2ff, 0.55);
    vRim.position.set(-4, 2, -2);
    this.viewmodelScene.add(vHemi, vSun, vRim);
  }

  _buildSky() {
    const skyGeo = new THREE.SphereGeometry(180, 32, 18);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x3a88d6) },
        midColor: { value: new THREE.Color(0x9fd0ee) },
        horizonColor: { value: new THREE.Color(0xfde8c4) },
        sunDir: { value: new THREE.Vector3(36, 48, 28).normalize() }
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
          col = mix(col, topColor, smoothstep(0.24, 0.85, h));
          float sunDot = max(dot(dir, sunDir), 0.0);
          col += vec3(1.0, 0.94, 0.76) * pow(sunDot, 160.0) * 1.4;
          col += vec3(1.0, 0.86, 0.62) * pow(sunDot, 18.0) * 0.22;
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Fluffy drifting clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.92
    });
    for (let i = 0; i < 12; i++) {
      const grp = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const s = 3 + Math.random() * 3.5;
        const m = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), cloudMat);
        m.scale.set(1.4, 0.6, 1.1);
        m.position.set((p - puffs / 2) * 3.8, Math.random() * 1.4, (Math.random() - 0.5) * 2.5);
        grp.add(m);
      }
      const angle = (i / 12) * Math.PI * 2;
      const dist = 55 + Math.random() * 55;
      grp.position.set(Math.cos(angle) * dist, 34 + Math.random() * 16, Math.sin(angle) * dist);
      grp.userData.speed = 0.6 + Math.random() * 0.8;
      this.clouds.push(grp);
      this.scene.add(grp);
    }
  }

  _buildGroundAndPaths() {
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.grass,
      roughness: 0.95,
      metalness: 0.0
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Packed dirt footpaths connecting mountain, anvil, and stall
    const pathMat = new THREE.MeshStandardMaterial({
      map: this.textures.dirtPath,
      roughness: 0.94,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });

    const addPath = (a, b, width = 2.6) => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, len), pathMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = Math.atan2(dx, dz);
      mesh.position.set((a.x + b.x) / 2, 0.025, (a.z + b.z) / 2);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };

    const mFront = new THREE.Vector3(0, 0, -2.5);
    addPath(mFront, WORLD_POS.anvil, 2.5);
    addPath(mFront, WORLD_POS.stall, 2.5);
    addPath(WORLD_POS.anvil, WORLD_POS.stall, 2.8);
    addPath(new THREE.Vector3(0, 0, 12), mFront, 3.2);

    // Subtle packed dirt pads under anvil & stall
    const padGeo = new THREE.CircleGeometry(3.2, 24);
    const padA = new THREE.Mesh(padGeo, pathMat);
    padA.rotation.x = -Math.PI / 2;
    padA.position.set(WORLD_POS.anvil.x, 0.022, WORLD_POS.anvil.z);
    padA.receiveShadow = true;
    this.scene.add(padA);

    const padS = new THREE.Mesh(new THREE.CircleGeometry(4.0, 24), pathMat);
    padS.rotation.x = -Math.PI / 2;
    padS.position.set(WORLD_POS.stall.x, 0.022, WORLD_POS.stall.z);
    padS.receiveShadow = true;
    this.scene.add(padS);
  }

  _buildHillsAndTrees() {
    const hillMat1 = new THREE.MeshStandardMaterial({ color: 0x3f6e2d, roughness: 0.96 });
    const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x4f7f38, roughness: 0.96 });

    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 58 + Math.random() * 44;
      const radius = 22 + Math.random() * 20;
      const height = 10 + Math.random() * 18;
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        i % 2 === 0 ? hillMat1 : hillMat2
      );
      hill.scale.set(1.25, height / radius, 1.0);
      hill.position.set(Math.cos(a) * dist, -1.2, Math.sin(a) * dist);
      hill.receiveShadow = true;
      this.scene.add(hill);
    }

    // Hazelnut & Black Sea pine trees around the yard
    const trunkMat = new THREE.MeshStandardMaterial({
      map: this.textures.bark,
      bumpMap: this.textures.barkBump,
      bumpScale: 0.05,
      roughness: 0.92
    });
    const leafColors = [0x356b26, 0x417c2f, 0x2c5c20, 0x4f8c35];
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x214f2a, roughness: 0.9 });

    const treeCount = this.quality === 'mobile' ? 28 : 48;
    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const dist = 36 + Math.random() * 26;
      const tx = Math.cos(a) * dist;
      const tz = Math.sin(a) * dist;

      const tree = new THREE.Group();
      tree.position.set(tx, 0, tz);
      const scale = 0.85 + Math.random() * 0.65;
      tree.scale.setScalar(scale);

      if (i % 3 === 0) {
        // Pine tree
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.6, 8), trunkMat);
        trunk.position.y = 1.8;
        trunk.castShadow = true;
        tree.add(trunk);
        for (let k = 0; k < 3; k++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6 - k * 0.55, 3.4, 8), pineMat);
          cone.position.y = 3.6 + k * 2.0;
          cone.castShadow = true;
          tree.add(cone);
        }
      } else {
        // Multi-stem hazelnut / leafy orchard tree
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.8, 7), trunkMat);
        trunk.position.y = 1.4;
        trunk.castShadow = true;
        tree.add(trunk);
        const lMat = new THREE.MeshStandardMaterial({
          color: leafColors[i % leafColors.length],
          roughness: 0.86
        });
        for (let p = 0; p < 4; p++) {
          const r = 1.65 + Math.random() * 0.65;
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), lMat);
          puff.position.set(
            (Math.random() - 0.5) * 1.9,
            3.2 + Math.random() * 1.4,
            (Math.random() - 0.5) * 1.9
          );
          puff.scale.y = 0.8;
          puff.castShadow = true;
          tree.add(puff);
        }
      }
      tree.userData.phase = Math.random() * Math.PI * 2;
      this.swayObjects.push(tree);
      this.scene.add(tree);
    }

    // Scattered mossy yard boulders outside paths
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a7e78, roughness: 0.92 });
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 32.5 + Math.random() * 10;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + Math.random() * 0.7, 0), rockMat);
      rock.scale.set(1.2, 0.65, 1.0);
      rock.position.set(Math.cos(a) * dist, 0.25, Math.sin(a) * dist);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
    }
  }

  _buildFenceAndBarn() {
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.textures.planks,
      roughness: 0.9
    });
    const f = 32;
    const step = 4;
    const postGeo = new THREE.BoxGeometry(0.22, 1.35, 0.22);
    const railGeo = new THREE.BoxGeometry(step + 0.1, 0.12, 0.08);

    const buildSide = (x1, z1, x2, z2, count, rotY) => {
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        const post = new THREE.Mesh(postGeo, woodMat);
        post.position.set(px, 0.67, pz);
        post.castShadow = true;
        this.scene.add(post);

        if (i < count) {
          const nx = x1 + (x2 - x1) * ((i + 0.5) / count);
          const nz = z1 + (z2 - z1) * ((i + 0.5) / count);
          for (const ry of [0.45, 0.95]) {
            const rail = new THREE.Mesh(railGeo, woodMat);
            rail.position.set(nx, ry, nz);
            rail.rotation.y = rotY;
            rail.castShadow = true;
            this.scene.add(rail);
          }
        }
      }
    };

    const segs = (f * 2) / step;
    buildSide(-f, -f, f, -f, segs, 0);
    buildSide(-f, f, f, f, segs, 0);
    buildSide(-f, -f, -f, f, segs, Math.PI / 2);
    buildSide(f, -f, f, f, segs, Math.PI / 2);

    // Rustic Karadeniz wooden farm depot / barn at (-23, 0, -22)
    const barn = new THREE.Group();
    barn.position.set(-23, 0, -22);
    barn.rotation.y = Math.PI * 0.22;

    const body = new THREE.Mesh(new THREE.BoxGeometry(9.5, 5.2, 7.2), woodMat);
    body.position.y = 2.6;
    body.castShadow = true;
    body.receiveShadow = true;
    barn.add(body);

    const roofMat = new THREE.MeshStandardMaterial({ color: 0x8f3426, roughness: 0.78 });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 3.2, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.15, 1, 0.88);
    roof.position.y = 6.6;
    roof.castShadow = true;
    barn.add(roof);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 3.4, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x4b2e19, roughness: 0.9 })
    );
    door.position.set(0, 1.7, 3.62);
    barn.add(door);
    this.scene.add(barn);
  }

  _buildGrass() {
    const count = this.quality === 'high' ? 1800 : this.quality === 'medium' ? 950 : 450;
    const bladeGeo = new THREE.ConeGeometry(0.06, 0.34, 4);
    bladeGeo.translate(0, 0.17, 0);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0
    });
    const mesh = new THREE.InstancedMesh(bladeGeo, bladeMat, count);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const palette = [0x4c8230, 0x5c9638, 0x3e6d26, 0x6ea641];

    const distToSeg = (px, pz, ax, az, bx, bz) => {
      const abx = bx - ax, abz = bz - az;
      const lenSq = abx * abx + abz * abz || 1;
      const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
      return Math.hypot(px - (ax + t * abx), pz - (az + t * abz));
    };

    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 5) {
      tries++;
      const x = (Math.random() - 0.5) * 60;
      const z = (Math.random() - 0.5) * 60;
      // keep clear of mountain center, anvil, stall, and gravel paths
      if (Math.hypot(x - WORLD_POS.mountain.x, z - WORLD_POS.mountain.z) < 12.6) continue;
      if (Math.hypot(x - WORLD_POS.anvil.x, z - WORLD_POS.anvil.z) < 3.4) continue;
      if (Math.hypot(x - WORLD_POS.stall.x, z - WORLD_POS.stall.z) < 4.2) continue;
      if (distToSeg(x, z, 0, -2.5, WORLD_POS.anvil.x, WORLD_POS.anvil.z) < 1.65) continue;
      if (distToSeg(x, z, 0, -2.5, WORLD_POS.stall.x, WORLD_POS.stall.z) < 1.65) continue;
      if (distToSeg(x, z, WORLD_POS.anvil.x, WORLD_POS.anvil.z, WORLD_POS.stall.x, WORLD_POS.stall.z) < 1.8) continue;
      if (distToSeg(x, z, 0, 12, 0, -2.5) < 2.0) continue;

      dummy.position.set(x, 0, z);
      dummy.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.2);
      const s = 0.75 + Math.random() * 0.85;
      dummy.scale.set(s, s * (0.8 + Math.random() * 0.7), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      color.setHex(palette[placed % palette.length]);
      mesh.setColorAt(placed, color);
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.grassMesh = mesh;
    this.scene.add(mesh);
  }

  _buildAnvil() {
    const grp = new THREE.Group();
    grp.position.copy(WORLD_POS.anvil);

    // Big oak stump with bark sides and wood ring top
    const sideMat = new THREE.MeshStandardMaterial({
      map: this.textures.bark,
      bumpMap: this.textures.barkBump,
      bumpScale: 0.06,
      roughness: 0.9
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodRings,
      roughness: 0.8
    });
    const stump = new THREE.Mesh(
      new THREE.CylinderGeometry(0.92, 1.08, 1.02, 18),
      [sideMat, topMat, sideMat]
    );
    stump.position.y = 0.51;
    stump.castShadow = true;
    stump.receiveShadow = true;
    grp.add(stump);

    // Iron reinforcement band around stump
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.96, 0.09, 18),
      new THREE.MeshStandardMaterial({ color: 0x3a3e44, metalness: 0.75, roughness: 0.4 })
    );
    band.position.y = 0.78;
    grp.add(band);

    // Resting hazelnut cluster on top
    const nutMat = new THREE.MeshStandardMaterial({
      map: this.textures.hazelnutAlbedo,
      bumpMap: this.textures.hazelnutBump,
      bumpScale: 0.02,
      roughness: 0.55
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const nut = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), nutMat);
      nut.scale.set(0.95, 1.15, 0.95);
      nut.position.set(Math.cos(a) * 0.25, 1.07, Math.sin(a) * 0.25);
      grp.add(nut);
    }

    // Cracked shell debris pile around base
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x7a4220, roughness: 0.88 });
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.05 + Math.random() * 0.6;
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4, 0, Math.PI), shellMat);
      sh.position.set(Math.cos(a) * r, 0.03, Math.sin(a) * r);
      sh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      grp.add(sh);
    }

    // Leaning burlap sack next to stump
    const sackMat = new THREE.MeshStandardMaterial({ map: this.textures.burlap, roughness: 0.95 });
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), sackMat);
    sack.scale.set(0.9, 1.35, 0.82);
    sack.position.set(-1.35, 0.48, 0.15);
    sack.rotation.z = -0.22;
    sack.castShadow = true;
    grp.add(sack);

    // Small wooden stool with Turkish tulip tea glass ("ince belli çay")
    const stoolMat = new THREE.MeshStandardMaterial({ map: this.textures.planks, roughness: 0.88 });
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 12), stoolMat);
    stoolTop.position.set(1.28, 0.56, 0.2);
    stoolTop.castShadow = true;
    grp.add(stoolTop);
    for (let l = 0; l < 3; l++) {
      const a = (l / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.56, 6), stoolMat);
      leg.position.set(1.28 + Math.cos(a) * 0.18, 0.28, 0.2 + Math.sin(a) * 0.18);
      leg.castShadow = true;
      grp.add(leg);
    }
    // Saucer + Tea glass
    const saucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.07, 0.02, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4eee6, roughness: 0.3 })
    );
    saucer.position.set(1.28, 0.6, 0.2);
    grp.add(saucer);
    const teaMat = new THREE.MeshStandardMaterial({
      color: 0x99240c,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.9
    });
    const teaGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.12, 10), teaMat);
    teaGlass.position.set(1.28, 0.67, 0.2);
    grp.add(teaGlass);

    this.anvilTeaPos.set(WORLD_POS.anvil.x + 1.28, 0.78, WORLD_POS.anvil.z + 0.2);

    // Floating wooden sign
    const signObj = createSignTexture('KÜTÜK ÖRS', 'Fındık Kır [E]', '#3a2618', '#d9a44a', '#fff5dc');
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.68),
      new THREE.MeshBasicMaterial({ map: signObj.tex })
    );
    sign.position.set(0, 2.35, 0);
    sign.userData.billboard = true;
    grp.add(sign);
    this.anvilSign = sign;

    this.scene.add(grp);
    this.anvilGroup = grp;
  }

  _buildMarketStall() {
    const grp = new THREE.Group();
    grp.position.copy(WORLD_POS.stall);
    grp.rotation.y = -0.35;

    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.planks, roughness: 0.88 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb62722, roughness: 0.65 });

    // Counter base
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.05, 1.75), redMat);
    base.position.y = 0.525;
    base.castShadow = true;
    base.receiveShadow = true;
    grp.add(base);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.12, 1.98), woodMat);
    counterTop.position.y = 1.09;
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    grp.add(counterTop);

    // 4 Support Posts
    for (const px of [-2.1, 2.1]) {
      for (const pz of [-0.78, 0.78]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.9, 0.14), woodMat);
        post.position.set(px, 1.45, pz);
        post.castShadow = true;
        grp.add(post);
      }
    }

    // Striped Red & White Awning
    const awningMat = new THREE.MeshStandardMaterial({ map: this.textures.awning, roughness: 0.8, side: THREE.DoubleSide });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.12, 2.65), awningMat);
    awning.position.set(0, 2.98, 0.12);
    awning.rotation.x = 0.22;
    awning.castShadow = true;
    grp.add(awning);

    // 3 Woven baskets filled with golden hazelnut kernels
    const basketMat = new THREE.MeshStandardMaterial({ map: this.textures.burlap, roughness: 0.9 });
    const kernelMat = new THREE.MeshStandardMaterial({ color: 0xe6b45a, roughness: 0.55 });
    for (let i = -1; i <= 1; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.32, 14), basketMat);
      b.position.set(i * 1.15, 1.3, 0.15);
      b.castShadow = true;
      grp.add(b);
      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), kernelMat);
      pile.position.set(i * 1.15, 1.42, 0.15);
      grp.add(pile);
    }

    // Brass hanging kantar scale
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a841, metalness: 0.8, roughness: 0.3 });
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.75, 6), brassMat);
    chain.position.set(1.65, 2.45, 0.7);
    grp.add(chain);
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.07, 12), brassMat);
    pan.position.set(1.65, 2.04, 0.7);
    grp.add(pan);

    // Dynamic Chalkboard Price Sign
    this.stallSignObj = createSignTexture('FINDIK ALIM TEZGÂHI', 'İç Fiyatı: 2 ₺', '#1e2c24', '#c99b44', '#fff7e2');
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 1.15),
      new THREE.MeshBasicMaterial({ map: this.stallSignObj.tex })
    );
    signBoard.position.set(0, 3.62, 0.45);
    grp.add(signBoard);

    // Auto-Merchant Clerk + Parked Rustic Pickup Truck (shown when upgrade purchased!)
    const mGrp = new THREE.Group();
    mGrp.visible = false;

    // Merchant clerk behind counter
    const clerk = new THREE.Group();
    clerk.position.set(0, 0, -0.35);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.72, 0.32), new THREE.MeshStandardMaterial({ color: 0x2a5c8f }));
    torso.position.y = 1.32;
    clerk.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe6b993 }));
    head.position.y = 1.88;
    clerk.add(head);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0x2b3036 }));
    cap.position.y = 2.02;
    clerk.add(cap);
    mGrp.add(clerk);

    // Rustic Blue Pickup Truck loaded with sacks beside stall
    const truck = new THREE.Group();
    truck.position.set(4.5, 0, -0.2);
    truck.rotation.y = 0.2;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x38668f, roughness: 0.45, metalness: 0.3 });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.75, 2.7), bodyMat);
    bed.position.set(0, 0.9, -0.8);
    bed.castShadow = true;
    truck.add(bed);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.35, 1.6), bodyMat);
    cab.position.set(0, 1.25, 1.3);
    cab.castShadow = true;
    truck.add(cab);
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.55, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x99cfe6, roughness: 0.15, metalness: 0.4 })
    );
    windshield.position.set(0, 1.5, 2.08);
    truck.add(windshield);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 });
    for (const wx of [-0.96, 0.96]) {
      for (const wz of [-1.4, 1.2]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 12), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.42, wz);
        w.castShadow = true;
        truck.add(w);
      }
    }
    // Sacks in truck bed
    for (let s = 0; s < 5; s++) {
      const sk = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), basketMat);
      sk.scale.set(1.0, 0.85, 1.2);
      sk.position.set((s % 2 === 0 ? -0.45 : 0.45), 1.35 + (s > 2 ? 0.35 : 0), -1.4 + Math.floor(s / 2) * 0.7);
      truck.add(sk);
    }
    mGrp.add(truck);

    grp.add(mGrp);
    this.merchantGroup = mGrp;

    this.scene.add(grp);
    this.stallGroup = grp;
  }

  updateStallPrice(pricePerKernel, hasAutoMerchant) {
    if (!this.stallSignObj) return;
    const priceStr = pricePerKernel % 1 === 0 ? formatNum(pricePerKernel) : pricePerKernel.toFixed(1).replace('.', ',');
    updateSignTexture(
      this.stallSignObj,
      'FINDIK ALIM TEZGÂHI',
      `İç Fiyatı: ${priceStr} ₺${hasAutoMerchant ? ' (+%10 El)' : ''}`,
      '#1e2c24',
      '#c99b44',
      '#fff7e2'
    );
    if (this.merchantGroup) {
      this.merchantGroup.visible = Boolean(hasAutoMerchant);
    }
  }

  _buildParticles() {
    this.particles = [];
    this.shellGeo = new THREE.SphereGeometry(0.065, 6, 4, 0, Math.PI);
    this.shellMat = new THREE.MeshStandardMaterial({ color: 0x763e1e, roughness: 0.82, side: THREE.DoubleSide });
    this.kernelGeo = new THREE.SphereGeometry(0.048, 6, 6);
    this.kernelMat = new THREE.MeshStandardMaterial({ color: 0xf1c263, roughness: 0.42 });
    this.smokeGeo = new THREE.SphereGeometry(0.28, 7, 6);
    this.smokeMat = new THREE.MeshStandardMaterial({ color: 0xe6e6e6, transparent: true, opacity: 0.55, roughness: 1 });
    this.nutDropGeo = new THREE.SphereGeometry(0.065, 6, 6);
    this.nutDropMat = new THREE.MeshStandardMaterial({ color: 0x824722, roughness: 0.65 });
  }

  spawnCrackBurst(origin, count = 10) {
    const capped = Math.min(count, 22);
    for (let i = 0; i < capped; i++) {
      const isKernel = i < 3;
      const m = new THREE.Mesh(isKernel ? this.kernelGeo : this.shellGeo, isKernel ? this.kernelMat : this.shellMat);
      m.position.copy(origin);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.0;
      const vel = new THREE.Vector3(Math.cos(a) * spd, 2.4 + Math.random() * 2.8, Math.sin(a) * spd);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel,
        rot: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        life: 0.8 + Math.random() * 0.55,
        maxLife: 1.35,
        gravity: 9.8,
        bounce: true
      });
    }
  }

  spawnNutCascade(origin, target, count = 8) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.nutDropGeo, this.nutDropMat);
      m.position.set(
        origin.x + (Math.random() - 0.5) * 0.35,
        origin.y + Math.random() * 0.25,
        origin.z + (Math.random() - 0.5) * 0.35
      );
      const dir = new THREE.Vector3().subVectors(target, m.position);
      const vel = dir.multiplyScalar(1.8 + Math.random() * 0.9);
      vel.y += 1.4;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel,
        rot: new THREE.Vector3(6, 6, 0),
        life: 0.52,
        maxLife: 0.52,
        gravity: 8.5,
        bounce: false
      });
    }
  }

  spawnSmoke(origin, scale = 1, tint = 0xe8e8e8) {
    if (this.particles.length > 160) return;
    const mat = tint === 0xe8e8e8
      ? this.smokeMat
      : new THREE.MeshStandardMaterial({ color: tint, transparent: true, opacity: 0.52, roughness: 1 });
    const m = new THREE.Mesh(this.smokeGeo, mat);
    m.position.copy(origin);
    m.scale.setScalar(scale);
    this.scene.add(m);
    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.5 + 0.35, 1.35 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3),
      rot: new THREE.Vector3(0, 0, 0),
      life: 1.9,
      maxLife: 1.9,
      gravity: -0.25,
      isSmoke: true,
      baseScale: scale
    });
  }

  update(dt, elapsed) {
    // Billboard anvil sign toward camera
    if (this.anvilSign) {
      this.anvilSign.lookAt(this.camera.position);
    }

    // Drifting clouds
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 130) c.position.x = -130;
    }

    // Gentle tree sway
    for (const tr of this.swayObjects) {
      const ph = tr.userData.phase;
      tr.rotation.z = Math.sin(elapsed * 0.9 + ph) * 0.018;
    }

    // Tea steam puffs above Turkish tea glass
    if (Math.random() < dt * 2.2) {
      this.spawnSmoke(this.anvilTeaPos, 0.22, 0xffffff);
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        if (p.isSmoke && p.mesh.material !== this.smokeMat) {
          p.mesh.material.dispose();
        }
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rot.x * dt;
      p.mesh.rotation.y += p.rot.y * dt;

      if (p.bounce && p.mesh.position.y < 0.04) {
        p.mesh.position.y = 0.04;
        p.vel.y *= -0.35;
        p.vel.x *= 0.65;
        p.vel.z *= 0.65;
      }
      if (p.isSmoke) {
        const t = 1 - p.life / p.maxLife;
        p.mesh.scale.setScalar(p.baseScale * (1 + t * 2.2));
      }
    }
  }

  render() {
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(this.viewmodelScene, this.viewmodelCamera);
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewmodelCamera.aspect = w / h;
    this.viewmodelCamera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  setQuality(quality) {
    this.quality = quality;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'mobile' ? 1.5 : 2));
    const shadowSize = quality === 'high' ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== shadowSize) {
      this.sunLight.shadow.mapSize.set(shadowSize, shadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }
}
