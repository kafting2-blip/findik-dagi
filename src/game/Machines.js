import * as THREE from 'three';
import {
  MACHINE_TYPES,
  formatCompact,
  getMachineRateMultiplier
} from './Economy.js';
import {
  createSignTexture,
  createWorldBadge,
  updateWorldBadge
} from './Textures.js';
import { WORLD_POS } from './SceneManager.js';

export class MachineManager {
  constructor(sceneManager, textures, state) {
    this.sm = sceneManager;
    this.scene = sceneManager.scene;
    this.textures = textures;
    this.state = state;
    this.entries = new Map(); // id -> { data, group, parts, badge, hopperPile, crackAccum, smokeTimer }

    // Placement ghost preview
    this.placingType = null;
    this.ghostRotation = 0;
    this.ghostGroup = null;
    this.ghostValid = false;
    this.ghostPos = new THREE.Vector3();

    this.restoreAll();
  }

  restoreAll() {
    for (const entry of this.entries.values()) {
      this.scene.remove(entry.group);
    }
    this.entries.clear();
    for (const data of this.state.machines) {
      if (MACHINE_TYPES[data.type]) {
        this._spawnVisual(data);
      }
    }
  }

  _buildMachineMesh(typeId, isGhost = false) {
    const group = new THREE.Group();
    const parts = {
      spinners: [],
      shakers: [],
      beaconMat: null,
      hopperPile: null,
      hopperBaseY: 0,
      hopperMaxScale: 1,
      hopperWorldOffset: new THREE.Vector3(0, 1.5, 0),
      smokeOffset: null,
      chocolateMat: null
    };

    const woodMat = new THREE.MeshStandardMaterial({ map: this.textures.planks, roughness: 0.88 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x6f7a84, metalness: 0.72, roughness: 0.38 });
    const darkIron = new THREE.MeshStandardMaterial({ color: 0x2c3238, metalness: 0.75, roughness: 0.44 });
    const greenMat = new THREE.MeshStandardMaterial({ map: this.textures.metalGreen, metalness: 0.35, roughness: 0.45 });
    const blueMat = new THREE.MeshStandardMaterial({ map: this.textures.metalBlue, metalness: 0.35, roughness: 0.45 });
    const corrMat = new THREE.MeshStandardMaterial({
      map: this.textures.corrugatedSteel,
      bumpMap: this.textures.corrugatedBump,
      bumpScale: 0.04,
      metalness: 0.45,
      roughness: 0.52
    });
    const copperMat = new THREE.MeshStandardMaterial({ map: this.textures.copper, metalness: 0.68, roughness: 0.34 });
    const nutPileMat = new THREE.MeshStandardMaterial({
      map: this.textures.mountainCore,
      bumpMap: this.textures.mountainBump,
      bumpScale: 0.08,
      roughness: 0.78
    });
    const kernelMat = new THREE.MeshStandardMaterial({ color: 0xe6b45a, roughness: 0.52 });
    const hazardMat = new THREE.MeshStandardMaterial({ map: this.textures.hazard, roughness: 0.6 });
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xff4433,
      emissive: 0xff2211,
      emissiveIntensity: 0.9,
      roughness: 0.25
    });
    parts.beaconMat = beaconMat;

    if (typeId === 'apprentice') {
      // Wooden workbench & stool for apprentice
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 1.05), woodMat);
      top.position.y = 0.88;
      top.castShadow = true;
      top.receiveShadow = true;
      group.add(top);

      for (const lx of [-0.74, 0.74]) {
        for (const lz of [-0.4, 0.4]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.88, 0.11), woodMat);
          leg.position.set(lx, 0.44, lz);
          leg.castShadow = true;
          group.add(leg);
        }
      }

      // Raw hazelnut tray on table (scales dynamically with tableRaw!)
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.1, 0.68), darkIron);
      tray.position.set(-0.42, 0.98, 0);
      group.add(tray);

      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), nutPileMat);
      pile.position.set(-0.42, 1.02, 0);
      group.add(pile);
      parts.hopperPile = pile;
      parts.hopperBaseY = 1.02;
      parts.hopperMaxScale = 1.05;
      parts.hopperWorldOffset.set(-0.42, 1.2, 0);

      // Golden kernel basket
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.22, 12), woodMat);
      basket.position.set(0.45, 1.06, 0);
      group.add(basket);
      const kPile = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), kernelMat);
      kPile.position.set(0.45, 1.15, 0);
      group.add(kPile);

      // Little stool behind table
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.5, 10), woodMat);
      stool.position.set(0, 0.25, -0.82);
      stool.castShadow = true;
      group.add(stool);

      // Small lantern post
      const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.9, 6), darkIron);
      lPost.position.set(0.78, 0.95, -0.45);
      group.add(lPost);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), beaconMat);
      lamp.position.set(0.78, 1.95, -0.45);
      group.add(lamp);
    } else if (typeId === 'roller_cracker') {
      // Base platform
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 2.2), hazardMat);
      plinth.position.y = 0.12;
      plinth.receiveShadow = true;
      group.add(plinth);

      // Main green cast-iron frame
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.45, 1.7), greenMat);
      body.position.y = 0.95;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      // Open top steel hopper + visible raw hazelnut pile
      const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.52, 0.92, 4), steelMat);
      hopper.rotation.y = Math.PI / 4;
      hopper.position.set(0, 2.1, 0);
      hopper.castShadow = true;
      group.add(hopper);

      const pile = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.58, 10), nutPileMat);
      pile.position.set(0, 2.22, 0);
      group.add(pile);
      parts.hopperPile = pile;
      parts.hopperBaseY = 1.95;
      parts.hopperMaxScale = 1.05;
      parts.hopperWorldOffset.set(0, 2.5, 0);

      // Twin counter-rotating roller drums visible on front
      for (const rx of [-0.32, 0.32]) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.92, 10), darkIron);
        roller.rotation.x = Math.PI / 2;
        roller.position.set(rx, 1.15, 0.88);
        group.add(roller);
        parts.spinners.push({ mesh: roller, axis: 'y', speed: rx < 0 ? 5.5 : -5.5 });
      }

      // Big side flywheel
      const flywheel = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 8, 16), darkIron);
      flywheel.rotation.y = Math.PI / 2;
      flywheel.position.set(1.12, 1.1, 0);
      group.add(flywheel);
      parts.spinners.push({ mesh: flywheel, axis: 'x', speed: 4.0 });

      // Exit chute with golden kernels
      const chute = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.22, 0.72), steelMat);
      chute.position.set(0, 0.52, 1.12);
      chute.rotation.x = 0.28;
      group.add(chute);

      // Status beacon pole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), darkIron);
      pole.position.set(-0.9, 2.1, -0.7);
      group.add(pole);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), beaconMat);
      beacon.position.set(-0.9, 2.6, -0.7);
      group.add(beacon);
    } else if (typeId === 'sorter_unit') {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.26, 2.8), hazardMat);
      plinth.position.y = 0.13;
      plinth.receiveShadow = true;
      group.add(plinth);

      // Industrial blue housing
      const mainBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.1, 2.2), blueMat);
      mainBox.position.y = 1.3;
      mainBox.castShadow = true;
      mainBox.receiveShadow = true;
      group.add(mainBox);

      // Loading hopper on left
      const hopper = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.6, 1.1, 4), steelMat);
      hopper.rotation.y = Math.PI / 4;
      hopper.position.set(-0.95, 2.85, 0);
      hopper.castShadow = true;
      group.add(hopper);

      const pile = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.68, 12), nutPileMat);
      pile.position.set(-0.95, 3.05, 0);
      group.add(pile);
      parts.hopperPile = pile;
      parts.hopperBaseY = 2.75;
      parts.hopperMaxScale = 1.05;
      parts.hopperWorldOffset.set(-0.95, 3.4, 0);

      // Vibrating sieve deck on right
      const sieve = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.28, 1.8), darkIron);
      sieve.position.set(0.85, 2.48, 0.1);
      sieve.rotation.z = -0.14;
      group.add(sieve);
      parts.shakers.push({ mesh: sieve, baseX: 0.85, amp: 0.06 });

      // Side conveyor ramp
      const conv = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.65), steelMat);
      conv.position.set(2.05, 1.15, 0.65);
      conv.rotation.z = -0.35;
      conv.castShadow = true;
      group.add(conv);

      // Exhaust pipe + beacon
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.8, 10), darkIron);
      pipe.position.set(1.1, 3.1, -0.7);
      group.add(pipe);
      parts.smokeOffset = new THREE.Vector3(1.1, 4.05, -0.7);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), beaconMat);
      beacon.position.set(-1.45, 2.75, 1.05);
      group.add(beacon);
    } else if (typeId === 'factory') {
      // Concrete slab
      const slab = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.3, 6.2), new THREE.MeshStandardMaterial({ color: 0x868c92, roughness: 0.92 }));
      slab.position.y = 0.15;
      slab.receiveShadow = true;
      group.add(slab);

      // Main corrugated steel hall
      const hall = new THREE.Mesh(new THREE.BoxGeometry(6.2, 4.4, 4.8), corrMat);
      hall.position.set(0, 2.5, -0.4);
      hall.castShadow = true;
      hall.receiveShadow = true;
      group.add(hall);

      // Warm glowing factory windows
      const winMat = new THREE.MeshStandardMaterial({ color: 0xffe49c, emissive: 0xd99b2a, emissiveIntensity: 0.55 });
      for (let i = -2; i <= 2; i += 2) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.12), winMat);
        w.position.set(i * 0.95, 3.1, 2.02);
        group.add(w);
      }

      // Signboard
      const sign = createSignTexture('FINDIK FABRİKASI', 'Otomatik Kırım', '#242c33', '#f2b838', '#fff5dc');
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 1.1),
        new THREE.MeshBasicMaterial({ map: sign.tex })
      );
      board.position.set(0, 5.15, 2.06);
      group.add(board);

      // Front Loading Hopper Bay + rising hazelnut mound
      const bay = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 1.75), hazardMat);
      bay.position.set(-1.5, 0.98, 2.65);
      bay.castShadow = true;
      group.add(bay);

      const pile = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), nutPileMat);
      pile.scale.set(1.12, 0.72, 0.78);
      pile.position.set(-1.5, 1.55, 2.65);
      group.add(pile);
      parts.hopperPile = pile;
      parts.hopperBaseY = 1.45;
      parts.hopperMaxScale = 1.05;
      parts.hopperWorldOffset.set(-1.5, 2.2, 2.65);

      // Roof twin turbine vents
      for (const vx of [-1.4, 1.4]) {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.55, 8), darkIron);
        vent.position.set(vx, 4.98, -0.4);
        group.add(vent);
        parts.spinners.push({ mesh: vent, axis: 'y', speed: 3.8 });
      }

      // Tall smokestack
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.52, 4.6, 12), darkIron);
      chimney.position.set(2.35, 5.6, -1.6);
      chimney.castShadow = true;
      group.add(chimney);
      parts.smokeOffset = new THREE.Vector3(2.35, 8.0, -1.6);

      // Status beacon
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), beaconMat);
      beacon.position.set(2.6, 5.05, 2.0);
      group.add(beacon);
    } else if (typeId === 'chocolate_plant') {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.34, 7.6), new THREE.MeshStandardMaterial({ color: 0x6f6860, roughness: 0.9 }));
      slab.position.y = 0.17;
      slab.receiveShadow = true;
      group.add(slab);

      // Flagship terracotta & copper plant building
      const hall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 5.0, 5.2), copperMat);
      hall.position.set(0, 2.8, -0.6);
      hall.castShadow = true;
      hall.receiveShadow = true;
      group.add(hall);

      // Giant Loading Silo on left with visible hazelnut pile
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.45, 4.2, 16), steelMat);
      silo.position.set(-3.1, 2.4, 2.25);
      silo.castShadow = true;
      group.add(silo);
      const pile = new THREE.Mesh(new THREE.ConeGeometry(1.58, 1.15, 14), nutPileMat);
      pile.position.set(-3.1, 4.65, 2.25);
      group.add(pile);
      parts.hopperPile = pile;
      parts.hopperBaseY = 4.15;
      parts.hopperMaxScale = 1.05;
      parts.hopperWorldOffset.set(-3.1, 5.1, 2.25);

      // Rotating Copper Roasting Drum
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.4, 14), copperMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0, 2.3, 2.45);
      drum.castShadow = true;
      group.add(drum);
      parts.spinners.push({ mesh: drum, axis: 'x', speed: 2.2 });

      // Glass Tank with swirling chocolate cream
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xdff2ff,
        transparent: true,
        opacity: 0.34,
        roughness: 0.08,
        metalness: 0.1
      });
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 3.2, 16), glassMat);
      tank.position.set(2.9, 2.1, 2.2);
      group.add(tank);

      const chocoMat = new THREE.MeshStandardMaterial({ color: 0x452212, roughness: 0.18, metalness: 0.1 });
      const chocoCore = new THREE.Mesh(new THREE.CylinderGeometry(1.14, 1.14, 2.45, 14), chocoMat);
      chocoCore.position.set(2.9, 1.75, 2.2);
      group.add(chocoCore);
      parts.chocolateMat = chocoCore;

      // Marquee Sign
      const sign = createSignTexture('FINDIK A.Ş. ÇİKOLATA', 'Ezme & İhracat Tesisi', '#3b1e10', '#f4bd46', '#fff6df');
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 1.45),
        new THREE.MeshBasicMaterial({ map: sign.tex })
      );
      board.position.set(0, 6.1, 2.08);
      group.add(board);

      // Twin steam stacks
      for (const sx of [-1.8, 1.8]) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 3.8, 12), darkIron);
        st.position.set(sx, 6.6, -1.8);
        st.castShadow = true;
        group.add(st);
      }
      parts.smokeOffset = new THREE.Vector3(1.8, 8.6, -1.8);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), beaconMat);
      beacon.position.set(3.2, 5.75, 2.05);
      group.add(beacon);
    }

    if (isGhost) {
      group.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = false;
          obj.material = new THREE.MeshBasicMaterial({
            color: 0x4dff88,
            transparent: true,
            opacity: 0.46,
            wireframe: false
          });
        }
      });
    }

    return { group, parts };
  }

  _spawnVisual(data) {
    const spec = MACHINE_TYPES[data.type];
    const { group, parts } = this._buildMachineMesh(data.type, false);
    group.position.set(data.x, 0, data.z);
    group.rotation.y = data.rotation || 0;

    // Floating 3D status badge
    const badge = createWorldBadge();
    const badgeH = data.type === 'chocolate_plant' ? 7.9 : data.type === 'factory' ? 6.8 : data.type === 'sorter_unit' ? 4.8 : data.type === 'roller_cracker' ? 3.8 : 2.95;
    badge.sprite.position.set(0, badgeH, 0);
    group.add(badge.sprite);

    this.scene.add(group);
    this.entries.set(data.id, {
      data,
      spec,
      group,
      parts,
      badge,
      crackAccum: 0,
      smokeTimer: Math.random() * 1.2
    });
  }

  addMachine(typeId, x, z, rotation = 0) {
    const data = {
      id: this.state.nextMachineId++,
      type: typeId,
      x,
      z,
      rotation,
      hopperRaw: 0,
      tableRaw: 0,
      workerCount: 0,
      totalCracked: 0
    };
    this.state.machines.push(data);
    this._spawnVisual(data);
    return data;
  }

  removeMachine(id) {
    const idx = this.state.machines.findIndex(m => m.id === id);
    if (idx === -1) return null;
    const data = this.state.machines[idx];
    const entry = this.entries.get(id);
    if (entry) {
      this.scene.remove(entry.group);
      this.entries.delete(id);
    }
    this.state.machines.splice(idx, 1);
    return data;
  }

  getHopperWorldPosition(data) {
    const entry = this.entries.get(data.id);
    if (!entry) return new THREE.Vector3(data.x, 1.5, data.z);
    const local = entry.parts.hopperWorldOffset.clone();
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), data.rotation || 0);
    return local.add(entry.group.position);
  }

  // ===== Ghost Placement Mode =====
  startPlacement(typeId) {
    this.cancelPlacement();
    if (!MACHINE_TYPES[typeId]) return;
    this.placingType = typeId;
    this.ghostRotation = 0;
    const { group } = this._buildMachineMesh(typeId, true);
    this.ghostGroup = group;
    this.scene.add(group);
  }

  rotatePlacement() {
    this.ghostRotation += Math.PI / 4;
  }

  cancelPlacement() {
    if (this.ghostGroup) {
      this.scene.remove(this.ghostGroup);
      this.ghostGroup = null;
    }
    this.placingType = null;
    this.ghostValid = false;
  }

  updateGhost(camera, mountainRadius) {
    if (!this.placingType || !this.ghostGroup) return;
    const spec = MACHINE_TYPES[this.placingType];
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
    forward.normalize();

    const dist = Math.max(4.5, spec.radius + 3.2);
    const gx = camera.position.x + forward.x * dist;
    const gz = camera.position.z + forward.z * dist;
    this.ghostPos.set(gx, 0, gz);
    this.ghostGroup.position.set(gx, 0, gz);
    this.ghostGroup.rotation.y = this.ghostRotation;

    this.ghostValid = this.isSpotValid(gx, gz, spec.radius, mountainRadius);
    const tint = this.ghostValid ? 0x4dff88 : 0xff4545;
    this.ghostGroup.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material.color.setHex(tint);
      }
    });
  }

  isSpotValid(x, z, radius, mountainRadius) {
    const lim = WORLD_POS.fenceLimit - radius;
    if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
    if (Math.hypot(x - WORLD_POS.mountain.x, z - WORLD_POS.mountain.z) < mountainRadius + radius + 1.2) return false;
    if (Math.hypot(x - WORLD_POS.anvil.x, z - WORLD_POS.anvil.z) < 2.2 + radius) return false;
    if (Math.hypot(x - WORLD_POS.stall.x, z - WORLD_POS.stall.z) < 3.6 + radius) return false;
    for (const m of this.state.machines) {
      const mr = MACHINE_TYPES[m.type]?.radius || 2;
      if (Math.hypot(x - m.x, z - m.z) < mr + radius + 0.6) return false;
    }
    return true;
  }

  // ===== Strict Zero-Magic Simulation =====
  update(dt, elapsed, playerPos, onCracked) {
    const rateMult = getMachineRateMultiplier(this.state.upgrades);
    let totalRunningIntensity = 0;
    let totalCps = 0;

    for (const entry of this.entries.values()) {
      const { data, spec, parts, badge } = entry;

      if (data.type === 'apprentice') {
        const fill = Math.min(1, data.tableRaw / spec.tableMax);
        const running = data.tableRaw > 0;
        if (parts.hopperPile) {
          parts.hopperPile.visible = data.tableRaw > 0;
          const sc = 0.25 + 0.75 * fill;
          parts.hopperPile.scale.set(sc, sc, sc);
        }
        if (parts.beaconMat) {
          parts.beaconMat.color.setHex(running ? 0x4de67c : 0xffaa33);
          parts.beaconMat.emissive.setHex(running ? 0x1eb052 : 0xc97410);
        }
        updateWorldBadge(
          badge,
          spec.shortName,
          running ? `Kırıyor (${data.tableRaw}/${spec.tableMax})` : 'Dağa gidip alıyor...',
          fill,
          running ? '#52e884' : '#f5b841',
          `${formatCompact(spec.crackRate * rateMult)}/sn`
        );
        if (running) totalCps += spec.crackRate * rateMult;
        continue;
      }

      // Non-apprentice machines ONLY run when hopperRaw > 0!
      const fill = Math.min(1, data.hopperRaw / spec.hopperMax);
      const isRunning = data.hopperRaw > 0;

      if (parts.hopperPile) {
        parts.hopperPile.visible = data.hopperRaw > 0;
        const sc = 0.2 + 0.85 * fill;
        parts.hopperPile.scale.set(parts.hopperMaxScale, sc * parts.hopperMaxScale, parts.hopperMaxScale);
      }

      if (isRunning) {
        const effRate = spec.crackRate * rateMult;
        totalCps += effRate;
        entry.crackAccum += effRate * dt;
        const crackedNow = Math.min(data.hopperRaw, Math.floor(entry.crackAccum));
        if (crackedNow > 0) {
          entry.crackAccum -= crackedNow;
          data.hopperRaw -= crackedNow;
          data.totalCracked = (data.totalCracked || 0) + crackedNow;
          onCracked(crackedNow, data);
        }

        // Moving machinery animations
        for (const sp of parts.spinners) {
          sp.mesh.rotation[sp.axis] += sp.speed * dt;
        }
        for (const sh of parts.shakers) {
          sh.mesh.position.x = sh.baseX + Math.sin(elapsed * 32) * sh.amp;
        }
        if (parts.chocolateMat) {
          parts.chocolateMat.rotation.y += dt * 1.4;
        }
        if (parts.beaconMat) {
          parts.beaconMat.color.setHex(0x3ff079);
          parts.beaconMat.emissive.setHex(0x1cb84e);
          parts.beaconMat.emissiveIntensity = 0.75 + Math.sin(elapsed * 5) * 0.25;
        }
        // Chimney smoke
        if (parts.smokeOffset) {
          entry.smokeTimer -= dt;
          if (entry.smokeTimer <= 0) {
            entry.smokeTimer = 0.65 + Math.random() * 0.4;
            const wp = parts.smokeOffset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), data.rotation || 0).add(entry.group.position);
            this.sm.spawnSmoke(wp, data.type === 'factory' || data.type === 'chocolate_plant' ? 1.0 : 0.45);
          }
        }
        const dist = Math.hypot(playerPos.x - data.x, playerPos.z - data.z);
        totalRunningIntensity += Math.max(0, 1 - dist / 28);
      } else {
        // Blink red/amber when empty
        entry.crackAccum = 0;
        if (parts.beaconMat) {
          const blink = Math.sin(elapsed * 7) > 0;
          parts.beaconMat.color.setHex(blink ? 0xff4238 : 0x5c1814);
          parts.beaconMat.emissive.setHex(blink ? 0xff2218 : 0x240705);
          parts.beaconMat.emissiveIntensity = blink ? 1.1 : 0.2;
        }
      }

      const workerLabel = spec.maxWorkers > 0 ? `İşçi: ${data.workerCount || 0}/${spec.maxWorkers}` : '';
      updateWorldBadge(
        badge,
        spec.shortName,
        isRunning ? `Çalışıyor • ${formatCompact(data.hopperRaw)}` : 'BOŞ! Fındık Doldur',
        fill,
        isRunning ? '#52e884' : '#ff6454',
        workerLabel ? `${workerLabel} • ${formatCompact(spec.crackRate * rateMult)}/sn` : ''
      );
    }

    return { totalRunningIntensity, totalCps };
  }
}
