import * as THREE from 'three';
import { getTextures } from './textures';
import {
  AutomationType,
  PlacedUnitState,
  getAutoDef,
} from './types';
import { ANVIL_POS, MOUNTAIN_POS, STALL_POS, YARD_BOUND_RADIUS, createHazelnutGeometry } from './world';

interface NPCEntity {
  group: THREE.Group;
  sack: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  rightArm: THREE.Mesh;
  wheelbarrow?: THREE.Group;
  state: 'to_mountain' | 'loading' | 'to_unit' | 'unloading' | 'working' | 'idle';
  timer: number;
  carrying: number;
  walkPhase: number;
}

export interface LivePlacedUnit {
  data: PlacedUnitState;
  root: THREE.Group;
  hopperFillMesh: THREE.Mesh;
  spinners: THREE.Object3D[];
  statusRing: THREE.Mesh;
  npc: NPCEntity | null;
  crackAccumulator: number;
  smokeTimer: number;
}

function buildWorkerNPC(shirtColor: string, capColor: string, hasWheelbarrow = false): NPCEntity {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: '#d8a67b', roughness: 0.72 });
  const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.9 });
  const cap = new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.86 });
  const burlap = new THREE.MeshStandardMaterial({ map: getTextures().burlap, roughness: 0.95 });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.66, 0.16), pants);
  leftLeg.position.set(-0.11, 0.33, 0);
  leftLeg.castShadow = true;
  g.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.66, 0.16), pants);
  rightLeg.position.set(0.11, 0.33, 0);
  rightLeg.castShadow = true;
  g.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), shirt);
  torso.position.y = 0.94;
  torso.castShadow = true;
  g.add(torso);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.5, 0.13), shirt);
  leftArm.position.set(-0.28, 0.96, 0.08);
  leftArm.rotation.x = -0.35;
  g.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.5, 0.13), shirt);
  rightArm.position.set(0.28, 0.96, 0.08);
  rightArm.rotation.x = -0.35;
  g.add(rightArm);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 10, 10), skin);
  head.position.y = 1.42;
  head.castShadow = true;
  g.add(head);

  const kasket = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.075, 10), cap);
  kasket.position.y = 1.56;
  g.add(kasket);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.12), cap);
  visor.position.set(0, 1.53, 0.16);
  g.add(visor);

  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.24, 9, 8), burlap);
  sack.scale.set(0.9, 1.15, 0.8);
  sack.position.set(0, 1.05, 0.26);
  sack.visible = false;
  g.add(sack);

  let wheelbarrow: THREE.Group | undefined;
  if (hasWheelbarrow) {
    const wb = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ map: getTextures().woodPlank, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.6 });
    const tub = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.78), wood);
    tub.position.set(0, 0.48, 0.85);
    tub.castShadow = true;
    wb.add(tub);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.12, 10), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.22, 1.24);
    wb.add(wheel);
    const load = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 9, 7),
      new THREE.MeshStandardMaterial({ map: getTextures().mountainSurface, roughness: 0.74 })
    );
    load.scale.set(0.9, 0.55, 1.1);
    load.position.set(0, 0.66, 0.85);
    load.name = 'wb_load';
    load.visible = false;
    wb.add(load);
    g.add(wb);
    wheelbarrow = wb;
  }

  return {
    group: g,
    sack,
    leftLeg,
    rightLeg,
    rightArm,
    wheelbarrow,
    state: 'to_mountain',
    timer: 0,
    carrying: 0,
    walkPhase: Math.random() * 6,
  };
}

export class AutomationManager {
  public readonly group = new THREE.Group();
  public units: LivePlacedUnit[] = [];

  // Çavuş Dayı (Foreman NPC patrolling behind the player)
  public foreman: NPCEntity;
  private foremanTarget = new THREE.Vector3(3.5, 0, 8.8);
  private foremanShoutTimer = 0;

  // Ghost placement preview
  public placingType: AutomationType | null = null;
  public ghostRotation = 0;
  public ghostValid = false;
  public ghostPos = new THREE.Vector3();
  private ghostMesh: THREE.Group | null = null;
  private ghostRing: THREE.Mesh;

  private mountainRadiusGetter: () => number;
  private nutGeo = createHazelnutGeometry(0.95);
  private smokePool: { mesh: THREE.Mesh; life: number; maxLife: number }[] = [];

  constructor(private scene: THREE.Scene, mountainRadiusGetter: () => number) {
    this.mountainRadiusGetter = mountainRadiusGetter;

    // Build Çavuş Dayı (distinct olive vest & dark flat cap)
    this.foreman = buildWorkerNPC('#6e5d2c', '#26211c', false);
    this.foreman.group.position.set(0, 0, 9.2);
    this.foreman.group.scale.setScalar(1.06);
    this.group.add(this.foreman.group);

    // Placement ring
    this.ghostRing = new THREE.Mesh(
      new THREE.RingGeometry(1.2, 1.45, 32),
      new THREE.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    this.ghostRing.rotation.x = -Math.PI / 2;
    this.ghostRing.position.y = 0.05;
    this.ghostRing.visible = false;
    this.group.add(this.ghostRing);

    // Smoke puff pool for Patoz / Kavurma / Factory
    const smMat = new THREE.MeshBasicMaterial({ color: '#e6e8eb', transparent: true, opacity: 0.55 });
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), smMat.clone());
      m.visible = false;
      this.group.add(m);
      this.smokePool.push({ mesh: m, life: 0, maxLife: 1.6 });
    }

    this.scene.add(this.group);
  }

  public getForemanPosition(): THREE.Vector3 {
    return this.foreman.group.position;
  }

  public triggerForemanWave(): void {
    this.foremanShoutTimer = 2.6;
  }

  public buildUnitModel(type: AutomationType): { root: THREE.Group; hopperFill: THREE.Mesh; spinners: THREE.Object3D[]; statusRing: THREE.Mesh } {
    const tex = getTextures();
    const def = getAutoDef(type);
    const root = new THREE.Group();
    const spinners: THREE.Object3D[] = [];

    const woodMat = new THREE.MeshStandardMaterial({ map: tex.woodPlank, roughness: 0.84 });
    const metalMat = new THREE.MeshStandardMaterial({ map: tex.brushedMetal, color: '#6b7580', roughness: 0.42, metalness: 0.72 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#2b3036', roughness: 0.55, metalness: 0.6 });
    const accentMat = new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.48, metalness: 0.25 });
    const nutPileMat = new THREE.MeshStandardMaterial({ map: tex.mountainSurface, roughness: 0.72 });

    let hopperFill: THREE.Mesh;

    if (type === 'cirak') {
      // Wooden apprentice cracking table
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 1.05), woodMat);
      top.position.y = 0.88;
      top.castShadow = true;
      top.receiveShadow = true;
      root.add(top);
      [
        [-0.72, -0.4],
        [0.72, -0.4],
        [-0.72, 0.4],
        [0.72, 0.4],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.88, 0.11), woodMat);
        leg.position.set(lx, 0.44, lz);
        leg.castShadow = true;
        root.add(leg);
      });
      // Mini hazelnut pile on table
      hopperFill = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 12), nutPileMat);
      hopperFill.position.set(-0.22, 1.06, 0);
      hopperFill.scale.set(1.2, 0.01, 1.0);
      root.add(hopperFill);
      // Small wooden mallet resting on table
      const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), woodMat);
      mallet.rotation.z = Math.PI / 2;
      mallet.position.set(0.42, 0.98, 0.18);
      root.add(mallet);
    } else if (type === 'kirma_makinesi') {
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.05, 1.45), accentMat);
      base.position.y = 0.525;
      base.castShadow = true;
      root.add(base);
      // Open-top input hopper
      const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.42, 0.65, 4), metalMat);
      hopper.rotation.y = Math.PI / 4;
      hopper.position.set(0, 1.38, 0);
      hopper.castShadow = true;
      root.add(hopper);
      hopperFill = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.48, 0.86), nutPileMat);
      hopperFill.position.set(0, 1.32, 0);
      root.add(hopperFill);
      // Spinning flywheel gear
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 12), darkMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0.92, 0.68, 0);
      root.add(wheel);
      spinners.push(wheel);
      // Chute
      const chute = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.65), metalMat);
      chute.position.set(0, 0.45, 0.95);
      chute.rotation.x = 0.35;
      root.add(chute);
    } else if (type === 'harman_patozu') {
      // Classic green Turkish diesel patoz trailer
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.45, 1.7), accentMat);
      body.position.y = 1.08;
      body.castShadow = true;
      root.add(body);
      // Wheels
      const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.22, 12);
      wGeo.rotateZ(Math.PI / 2);
      [
        [-0.8, 0.38, -0.92],
        [0.8, 0.38, -0.92],
        [-0.8, 0.38, 0.92],
        [0.8, 0.38, 0.92],
      ].forEach(([wx, wy, wz]) => {
        const w = new THREE.Mesh(wGeo, darkMat);
        w.position.set(wx, wy, wz);
        root.add(w);
      });
      // Wide top intake hopper
      const hopper = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 1.2), metalMat);
      hopper.position.set(-0.35, 2.05, 0);
      root.add(hopper);
      hopperFill = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.45, 1.02), nutPileMat);
      hopperFill.position.set(-0.35, 2.05, 0);
      root.add(hopperFill);
      // Blowpipe chimney
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 10), metalMat);
      pipe.position.set(0.85, 2.15, -0.35);
      pipe.rotation.z = -0.38;
      root.add(pipe);
      // Pulley
      const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 12), darkMat);
      pulley.rotation.x = Math.PI / 2;
      pulley.position.set(0.6, 1.0, 0.94);
      root.add(pulley);
      spinners.push(pulley);
    } else if (type === 'kavurma_unitesi') {
      // Industrial roaster drum + twin silos
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.5, 2.2), darkMat);
      base.position.y = 0.25;
      root.add(base);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.1, 16), accentMat);
      drum.rotation.z = Math.PI / 2;
      drum.position.set(0.1, 1.28, 0);
      drum.castShadow = true;
      root.add(drum);
      spinners.push(drum);
      const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.45, 0.85, 12), metalMat);
      hopper.position.set(-0.75, 2.25, 0);
      root.add(hopper);
      hopperFill = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.45, 0.65, 10), nutPileMat);
      hopperFill.position.set(-0.75, 2.22, 0);
      root.add(hopperFill);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 10), darkMat);
      stack.position.set(0.95, 2.3, -0.55);
      root.add(stack);
    } else if (type === 'findik_fabrikasi') {
      // Integrated factory hall with twin smokestacks & silo
      const hall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.5, 3.0), new THREE.MeshStandardMaterial({ color: '#c8cdd1', roughness: 0.75 }));
      hall.position.y = 1.25;
      hall.castShadow = true;
      root.add(hall);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, 3.2), accentMat);
      roof.position.y = 2.6;
      root.add(roof);
      // Side receiving silo
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.8, 14), metalMat);
      silo.position.set(-2.2, 1.4, 0.6);
      silo.castShadow = true;
      root.add(silo);
      hopperFill = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 2.4, 12), nutPileMat);
      hopperFill.position.set(-2.2, 1.55, 0.6);
      root.add(hopperFill);
      // Twin smokestacks
      [-0.8, 0.9].forEach((sx) => {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 2.4, 10), darkMat);
        st.position.set(sx, 3.7, -0.9);
        root.add(st);
      });
      // Rotating turbine fan
      const fan = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.14), accentMat);
      fan.position.set(0.9, 1.6, 1.56);
      root.add(fan);
      spinners.push(fan);
    } else {
      // Karadeniz Çikolata Tesisi
      const main = new THREE.Mesh(new THREE.BoxGeometry(4.9, 2.9, 3.4), new THREE.MeshStandardMaterial({ color: '#5c2c16', roughness: 0.52 }));
      main.position.y = 1.45;
      main.castShadow = true;
      root.add(main);
      const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(5.05, 0.26, 3.55), new THREE.MeshStandardMaterial({ color: '#e0a938', roughness: 0.32, metalness: 0.72 }));
      goldTrim.position.y = 2.95;
      root.add(goldTrim);
      const vat = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 2.6, 16), new THREE.MeshStandardMaterial({ color: '#8f4f24', roughness: 0.35, metalness: 0.4 }));
      vat.position.set(-2.45, 1.3, 0.55);
      vat.castShadow = true;
      root.add(vat);
      hopperFill = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 2.35, 14), nutPileMat);
      hopperFill.position.set(-2.45, 1.45, 0.55);
      root.add(hopperFill);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), new THREE.MeshStandardMaterial({ color: '#f5b842', emissive: '#5c3800', emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.8 }));
      globe.position.set(0, 3.85, 0);
      root.add(globe);
      spinners.push(globe);
    }

    // Status ground ring (green = working, amber = empty/waiting, blue = worker hired)
    const statusRing = new THREE.Mesh(
      new THREE.RingGeometry(def.footprintRadius - 0.14, def.footprintRadius, 28),
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      })
    );
    statusRing.rotation.x = -Math.PI / 2;
    statusRing.position.y = 0.04;
    root.add(statusRing);

    return { root, hopperFill, spinners, statusRing };
  }

  public addPlacedUnit(state: PlacedUnitState): LivePlacedUnit {
    const def = getAutoDef(state.type);
    const { root, hopperFill, spinners, statusRing } = this.buildUnitModel(state.type);
    root.position.set(state.x, 0, state.z);
    root.rotation.y = state.rotation;
    this.group.add(root);

    let npc: NPCEntity | null = null;
    if (def.isApprentice) {
      npc = buildWorkerNPC('#d97d2e', '#3a2d24', false);
      npc.group.position.set(state.x + 0.5, 0, state.z + 1.0);
      npc.carrying = state.workerCarrying || 0;
      npc.state = state.hopperCount > 0 ? 'working' : 'to_mountain';
      this.group.add(npc.group);
    } else if (state.hasWorker) {
      npc = buildWorkerNPC('#2f6db5', '#2a333e', def.footprintRadius >= 2.0);
      npc.group.position.set(state.x, 0, state.z + def.footprintRadius + 0.4);
      npc.carrying = state.workerCarrying || 0;
      npc.state = npc.carrying > 0 ? 'to_unit' : 'to_mountain';
      this.group.add(npc.group);
    }

    const live: LivePlacedUnit = {
      data: state,
      root,
      hopperFillMesh: hopperFill,
      spinners,
      statusRing,
      npc,
      crackAccumulator: 0,
      smokeTimer: Math.random() * 0.5,
    };
    this.units.push(live);
    return live;
  }

  public hireWorkerForUnit(unit: LivePlacedUnit): void {
    const def = getAutoDef(unit.data.type);
    if (def.isApprentice || unit.data.hasWorker) return;
    unit.data.hasWorker = true;
    const npc = buildWorkerNPC('#2f6db5', '#2a333e', def.footprintRadius >= 2.0);
    npc.group.position.set(unit.data.x, 0, unit.data.z + def.footprintRadius + 0.4);
    npc.state = 'to_mountain';
    unit.npc = npc;
    this.group.add(npc.group);
  }

  public clearAllUnits(): void {
    for (const u of this.units) {
      this.group.remove(u.root);
      if (u.npc) this.group.remove(u.npc.group);
    }
    this.units = [];
  }

  public startPlacement(type: AutomationType): void {
    this.cancelPlacement();
    this.placingType = type;
    this.ghostRotation = 0;
    const { root } = this.buildUnitModel(type);
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.material = new THREE.MeshStandardMaterial({
          color: '#22c55e',
          transparent: true,
          opacity: 0.45,
          roughness: 0.5,
        });
      }
    });
    this.ghostMesh = root;
    this.group.add(root);
    const def = getAutoDef(type);
    this.ghostRing.scale.setScalar(def.footprintRadius / 1.32);
    this.ghostRing.visible = true;
  }

  public rotateGhost(): void {
    this.ghostRotation += Math.PI / 4;
  }

  public cancelPlacement(): void {
    this.placingType = null;
    if (this.ghostMesh) {
      this.group.remove(this.ghostMesh);
      this.ghostMesh = null;
    }
    this.ghostRing.visible = false;
  }

  public updateGhost(camera: THREE.Camera): void {
    if (!this.placingType || !this.ghostMesh) return;
    const def = getAutoDef(this.placingType);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const dist = Math.min(8.5, Math.max(3.6, Math.abs(fwd.y) < 0.08 ? 6.2 : Math.abs(camera.position.y / Math.min(-0.1, fwd.y))));
    const tx = camera.position.x + fwd.x * dist;
    const tz = camera.position.z + fwd.z * dist;
    this.ghostPos.set(tx, 0, tz);

    let valid = Math.hypot(tx, tz) <= YARD_BOUND_RADIUS - def.footprintRadius;
    if (Math.hypot(tx - MOUNTAIN_POS.x, tz - MOUNTAIN_POS.z) < this.mountainRadiusGetter() + def.footprintRadius + 0.6) {
      valid = false;
    }
    if (Math.hypot(tx - ANVIL_POS.x, tz - ANVIL_POS.z) < 1.3 + def.footprintRadius) valid = false;
    if (Math.hypot(tx - STALL_POS.x, tz - STALL_POS.z) < 2.6 + def.footprintRadius) valid = false;
    for (const u of this.units) {
      const ud = getAutoDef(u.data.type);
      if (Math.hypot(tx - u.data.x, tz - u.data.z) < ud.footprintRadius + def.footprintRadius + 0.35) {
        valid = false;
        break;
      }
    }

    this.ghostValid = valid;
    this.ghostMesh.position.copy(this.ghostPos);
    this.ghostMesh.rotation.y = this.ghostRotation;
    this.ghostRing.position.set(tx, 0.06, tz);

    const col = valid ? '#22c55e' : '#ef4444';
    (this.ghostRing.material as THREE.MeshBasicMaterial).color.set(col);
    this.ghostMesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set(col);
      }
    });
  }

  public getNearestUnitToPoint(x: number, z: number, maxRange = 4.2): LivePlacedUnit | null {
    let best: LivePlacedUnit | null = null;
    let bestDist = maxRange;
    for (const u of this.units) {
      const def = getAutoDef(u.data.type);
      const d = Math.hypot(x - u.data.x, z - u.data.z) - def.footprintRadius;
      if (d < bestDist) {
        bestDist = d;
        best = u;
      }
    }
    return best;
  }

  public update(
    dt: number,
    elapsed: number,
    moraleMult: number,
    machineSpeedMult: number,
    workerSpeedMult: number,
    takeFromMountain: (amount: number) => number,
    onCracked: (amount: number, valueBonus: number) => void
  ): void {
    // 1. Update Çavuş Dayı patrolling behind yard
    const f = this.foreman;
    const toTarget = new THREE.Vector3().subVectors(this.foremanTarget, f.group.position);
    toTarget.y = 0;
    const fDist = toTarget.length();
    if (fDist < 0.35) {
      this.foremanTarget.set((Math.random() - 0.5) * 10, 0, 7.6 + Math.random() * 3.2);
    } else {
      toTarget.normalize();
      f.group.position.addScaledVector(toTarget, 1.45 * dt);
      f.group.rotation.y = Math.atan2(toTarget.x, toTarget.z);
      f.walkPhase += dt * 5.2;
      f.leftLeg.rotation.x = Math.sin(f.walkPhase) * 0.42;
      f.rightLeg.rotation.x = -Math.sin(f.walkPhase) * 0.42;
    }
    if (this.foremanShoutTimer > 0) {
      this.foremanShoutTimer -= dt;
      f.rightArm.rotation.x = -2.3 + Math.sin(elapsed * 14) * 0.35;
    } else {
      f.rightArm.rotation.x = -0.25 + Math.sin(f.walkPhase) * 0.25;
    }

    // 2. Update all placed units & their NPCs
    const mRadius = this.mountainRadiusGetter();
    for (const u of this.units) {
      const def = getAutoDef(u.data.type);
      const fillRatio = Math.max(0, Math.min(1, u.data.hopperCount / def.hopperCapacity));

      // Update visible hazelnut pile inside hopper / table
      u.hopperFillMesh.visible = u.data.hopperCount > 0;
      if (u.hopperFillMesh.visible) {
        u.hopperFillMesh.scale.y = Math.max(0.08, fillRatio);
      }

      // Machine processing (strictly ONLY when hopperCount > 0!)
      const active = u.data.hopperCount > 0;
      const ringMat = u.statusRing.material as THREE.MeshBasicMaterial;
      if (active) {
        ringMat.color.set('#22c55e');
        const speed = def.isApprentice
          ? def.crackPerSec * moraleMult
          : def.crackPerSec * machineSpeedMult * moraleMult;
        // Apprentice only cracks when physically at table working
        const canCrack = !def.isApprentice || u.npc?.state === 'working';
        if (canCrack) {
          u.crackAccumulator += speed * dt;
          const whole = Math.floor(u.crackAccumulator);
          if (whole > 0) {
            const actual = Math.min(whole, u.data.hopperCount);
            if (actual > 0) {
              u.data.hopperCount -= actual;
              u.crackAccumulator -= actual;
              onCracked(actual, def.valueBonus);
            }
          }
          // Rotate gears/drums
          for (const sp of u.spinners) {
            sp.rotation.z += dt * 4.2;
          }
          // Emit occasional smoke puff for heavy machines
          if (u.data.type !== 'cirak' && u.data.type !== 'kirma_makinesi') {
            u.smokeTimer -= dt;
            if (u.smokeTimer <= 0) {
              u.smokeTimer = 0.45 + Math.random() * 0.4;
              this.spawnSmoke(u.data.x, u.data.type === 'harman_patozu' ? 2.8 : 4.2, u.data.z);
            }
          }
        }
      } else {
        ringMat.color.set('#f59e0b');
      }

      // Update NPC (Apprentice OR Hired Carrier Worker)
      if (u.npc) {
        const npc = u.npc;
        const speed = def.workerSpeed * workerSpeedMult * moraleMult;
        // Compute mountain edge point closest to this unit
        const dirFromM = new THREE.Vector3(u.data.x - MOUNTAIN_POS.x, 0, u.data.z - MOUNTAIN_POS.z);
        if (dirFromM.lengthSq() < 0.01) dirFromM.set(0, 0, 1);
        dirFromM.normalize();
        const mountainPoint = new THREE.Vector3(
          MOUNTAIN_POS.x + dirFromM.x * (mRadius + 0.65),
          0,
          MOUNTAIN_POS.z + dirFromM.z * (mRadius + 0.65)
        );
        const unitStandPoint = new THREE.Vector3(
          u.data.x + (def.isApprentice ? 0.15 : 0),
          0,
          u.data.z + (def.isApprentice ? 0.85 : def.footprintRadius + 0.25)
        );

        npc.sack.visible = npc.carrying > 0 && !npc.wheelbarrow;
        if (npc.wheelbarrow) {
          const load = npc.wheelbarrow.getObjectByName('wb_load');
          if (load) load.visible = npc.carrying > 0;
        }

        if (npc.state === 'to_mountain') {
          const arrived = this.walkNPC(npc, mountainPoint, speed, dt);
          if (arrived) {
            npc.state = 'loading';
            npc.timer = 0.7;
          }
        } else if (npc.state === 'loading') {
          npc.timer -= dt;
          npc.rightArm.rotation.x = -1.2 + Math.sin(elapsed * 10) * 0.4;
          if (npc.timer <= 0) {
            const need = Math.min(def.workerCarryCap, def.hopperCapacity - u.data.hopperCount);
            const take = takeFromMountain(Math.max(0, need));
            if (take > 0) {
              npc.carrying = take;
              u.data.workerCarrying = take;
              npc.state = 'to_unit';
            } else {
              npc.timer = 1.0; // wait if mountain empty or hopper full
              if (u.data.hopperCount > 0 && def.isApprentice) npc.state = 'to_unit';
            }
          }
        } else if (npc.state === 'to_unit') {
          const arrived = this.walkNPC(npc, unitStandPoint, speed * 0.9, dt);
          if (arrived) {
            npc.state = 'unloading';
            npc.timer = 0.45;
          }
        } else if (npc.state === 'unloading') {
          npc.timer -= dt;
          npc.group.lookAt(u.data.x, 0, u.data.z);
          if (npc.timer <= 0) {
            const room = Math.max(0, def.hopperCapacity - u.data.hopperCount);
            const dumped = Math.min(npc.carrying, room);
            u.data.hopperCount += dumped;
            npc.carrying -= dumped;
            u.data.workerCarrying = npc.carrying;
            if (def.isApprentice) {
              npc.state = 'working';
            } else if (u.data.hopperCount < def.hopperCapacity * 0.88 && npc.carrying === 0) {
              npc.state = 'to_mountain';
            } else {
              npc.state = 'idle';
              npc.timer = 0.8;
            }
          }
        } else if (npc.state === 'working') {
          // Apprentice swinging hammer on table
          npc.group.lookAt(u.data.x, 0, u.data.z);
          npc.leftLeg.rotation.x = 0;
          npc.rightLeg.rotation.x = 0;
          npc.rightArm.rotation.x = -1.1 + Math.sin(elapsed * 12) * 0.75;
          if (u.data.hopperCount <= 0) {
            npc.state = 'to_mountain';
          }
        } else if (npc.state === 'idle') {
          npc.timer -= dt;
          npc.leftLeg.rotation.x = 0;
          npc.rightLeg.rotation.x = 0;
          if (npc.timer <= 0) {
            if (u.data.hopperCount < def.hopperCapacity * 0.88) {
              npc.state = 'to_mountain';
            } else {
              npc.timer = 0.8;
            }
          }
        }
      }
    }

    // 3. Update smoke puffs
    for (const s of this.smokePool) {
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.mesh.visible = false;
        continue;
      }
      s.mesh.position.y += dt * 1.15;
      s.mesh.position.x += dt * 0.25;
      const t = 1 - s.life / s.maxLife;
      s.mesh.scale.setScalar(0.7 + t * 2.2);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.48;
    }

    void this.nutGeo;
  }

  private walkNPC(npc: NPCEntity, target: THREE.Vector3, speed: number, dt: number): boolean {
    const dx = target.x - npc.group.position.x;
    const dz = target.z - npc.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.25) {
      npc.leftLeg.rotation.x = 0;
      npc.rightLeg.rotation.x = 0;
      return true;
    }
    const step = Math.min(dist, speed * dt);
    npc.group.position.x += (dx / dist) * step;
    npc.group.position.z += (dz / dist) * step;
    npc.group.rotation.y = Math.atan2(dx, dz);
    npc.walkPhase += dt * 9.0;
    npc.leftLeg.rotation.x = Math.sin(npc.walkPhase) * 0.52;
    npc.rightLeg.rotation.x = -Math.sin(npc.walkPhase) * 0.52;
    npc.rightArm.rotation.x = -0.35 - Math.sin(npc.walkPhase) * 0.28;
    return false;
  }

  private spawnSmoke(x: number, y: number, z: number): void {
    for (const s of this.smokePool) {
      if (s.life > 0) continue;
      s.life = 1.6;
      s.maxLife = 1.6;
      s.mesh.visible = true;
      s.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      s.mesh.scale.setScalar(0.6);
      break;
    }
  }
}
