import * as THREE from 'three';
import {
  MACHINE_TYPES,
  getMachineRateMultiplier,
  getWorkerCarryMultiplier,
  getWorkerSpeedMultiplier
} from './Economy.js';
import { WORLD_POS } from './SceneManager.js';

function createWorkerFigure(textures, isApprentice = false) {
  const grp = new THREE.Group();
  const shirtCol = isApprentice ? 0xc97b32 : 0x2f6a9e;
  const pantCol = 0x333c46;
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3b38d, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtCol, roughness: 0.85 });
  const pantMat = new THREE.MeshStandardMaterial({ color: pantCol, roughness: 0.9 });
  const capMat = new THREE.MeshStandardMaterial({ color: isApprentice ? 0x6b3f20 : 0xd9a72e, roughness: 0.75 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.85 });

  // Legs
  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.2), pantMat);
  leftLeg.position.set(-0.12, 0.32, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 0.2), pantMat);
  rightLeg.position.set(0.12, 0.32, 0);
  rightLeg.castShadow = true;
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.26), bootMat);
  bootL.position.set(0, -0.25, 0.04);
  leftLeg.add(bootL);
  const bootR = bootL.clone();
  rightLeg.add(bootR);
  grp.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.28), shirtMat);
  torso.position.y = 0.88;
  torso.castShadow = true;
  grp.add(torso);

  // Head + peaked cap
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), skinMat);
  head.position.y = 1.38;
  head.castShadow = true;
  grp.add(head);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.1, 10), capMat);
  cap.position.y = 1.52;
  grp.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.16), capMat);
  brim.position.set(0, 1.49, 0.15);
  grp.add(brim);

  // Arms
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), shirtMat);
  leftArm.position.set(-0.32, 0.92, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), shirtMat);
  rightArm.position.set(0.32, 0.92, 0);
  grp.add(leftArm, rightArm);

  // Burlap sack carried in front/back
  const sack = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 8),
    new THREE.MeshStandardMaterial({ map: textures.burlap, roughness: 0.95 })
  );
  sack.scale.set(0.95, 1.25, 0.85);
  sack.position.set(0, 1.0, 0.34);
  sack.visible = false;
  grp.add(sack);

  // Little hammer for apprentice
  const hammer = new THREE.Group();
  const hStick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.38, 6),
    new THREE.MeshStandardMaterial({ color: 0x8b5a2b })
  );
  hStick.position.y = -0.15;
  hammer.add(hStick);
  const hHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.09, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x5c636a, metalness: 0.7 })
  );
  hHead.position.y = -0.32;
  hammer.add(hHead);
  hammer.position.set(0, -0.22, 0.1);
  hammer.rotation.x = Math.PI / 2;
  hammer.visible = isApprentice;
  rightArm.add(hammer);

  return { grp, leftLeg, rightLeg, leftArm, rightArm, sack, hammer };
}

function createVehicleRig(vehicleType, textures) {
  const root = new THREE.Group();
  const person = createWorkerFigure(textures, false);
  root.add(person.grp);

  let loadMesh = null;
  const wheels = [];
  const nutMat = new THREE.MeshStandardMaterial({ map: textures.mountainCore, roughness: 0.8 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x52616e, metalness: 0.65, roughness: 0.42 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 });

  if (vehicleType === 'sack') {
    loadMesh = person.sack;
    person.sack.position.set(0, 1.05, 0.34);
  } else if (vehicleType === 'wheelbarrow') {
    person.grp.position.z = -0.4;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.38, 0.95), new THREE.MeshStandardMaterial({ color: 0x3b6e9c, roughness: 0.5 }));
    tray.position.set(0, 0.52, 0.65);
    tray.castShadow = true;
    root.add(tray);

    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10), wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(0, 0.24, 1.18);
    root.add(w);
    wheels.push(w);

    loadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), nutMat);
    loadMesh.scale.set(0.95, 0.85, 1.15);
    loadMesh.position.set(0, 0.66, 0.65);
    loadMesh.visible = false;
    root.add(loadMesh);
  } else if (vehicleType === 'cart') {
    // Compact electric cargo cart
    person.grp.scale.setScalar(0.85);
    person.grp.position.set(0, 0.48, -0.35);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.32, 2.05), new THREE.MeshStandardMaterial({ color: 0xde9a22, roughness: 0.48 }));
    chassis.position.y = 0.42;
    chassis.castShadow = true;
    root.add(chassis);

    const bin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 1.15), steelMat);
    bin.position.set(0, 0.82, 0.42);
    bin.castShadow = true;
    root.add(bin);

    loadMesh = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 1.05), nutMat);
    loadMesh.position.set(0, 1.0, 0.42);
    loadMesh.visible = false;
    root.add(loadMesh);

    for (const wx of [-0.62, 0.62]) {
      for (const wz of [-0.68, 0.68]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.24, wz);
        root.add(w);
        wheels.push(w);
      }
    }
  } else if (vehicleType === 'tractor') {
    // Mini front-loader tractor!
    person.grp.scale.setScalar(0.82);
    person.grp.position.set(0, 0.72, -0.25);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.82, 2.25), new THREE.MeshStandardMaterial({ color: 0xe6ad1e, roughness: 0.4, metalness: 0.2 }));
    body.position.set(0, 0.86, 0.0);
    body.castShadow = true;
    root.add(body);

    const bucket = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.62, 0.88), steelMat);
    bucket.position.set(0, 0.56, 1.55);
    bucket.castShadow = true;
    root.add(bucket);

    loadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), nutMat);
    loadMesh.scale.set(1.05, 0.75, 0.68);
    loadMesh.position.set(0, 0.72, 1.55);
    loadMesh.visible = false;
    root.add(loadMesh);

    for (const wx of [-0.76, 0.76]) {
      const rw = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.28, 12), wheelMat);
      rw.rotation.z = Math.PI / 2;
      rw.position.set(wx, 0.46, -0.68);
      root.add(rw);
      wheels.push(rw);
      const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 10), wheelMat);
      fw.rotation.z = Math.PI / 2;
      fw.position.set(wx, 0.28, 0.82);
      root.add(fw);
      wheels.push(fw);
    }
  }

  return { root, person, loadMesh, wheels };
}

export class WorkerManager {
  constructor(sceneManager, machineManager, mountain, textures, state) {
    this.sm = sceneManager;
    this.scene = sceneManager.scene;
    this.machines = machineManager;
    this.mountain = mountain;
    this.textures = textures;
    this.state = state;

    this.actors = []; // apprentices & carriers
    this.syncWithState();
  }

  syncWithState() {
    // Track needed actors: 1 apprentice per 'apprentice', workerCount carriers per machine
    const desired = new Set();

    for (const m of this.state.machines) {
      if (m.type === 'apprentice') {
        const key = `app_${m.id}`;
        desired.add(key);
        if (!this.actors.some(a => a.key === key)) {
          const rig = createWorkerFigure(this.textures, true);
          rig.grp.position.set(m.x, 0, m.z - 0.85);
          this.scene.add(rig.grp);
          this.actors.push({
            key,
            kind: 'apprentice',
            machineId: m.id,
            group: rig.grp,
            person: rig,
            loadMesh: rig.sack,
            wheels: [],
            phase: 'TO_MOUNTAIN',
            carrying: 0,
            timer: 0,
            crackAccum: 0,
            walkPhase: Math.random() * 6,
            targetAngle: Math.random() * Math.PI * 2
          });
        }
      } else {
        const count = m.workerCount || 0;
        const spec = MACHINE_TYPES[m.type];
        for (let i = 0; i < count; i++) {
          const key = `car_${m.id}_${i}`;
          desired.add(key);
          if (!this.actors.some(a => a.key === key)) {
            const rig = createVehicleRig(spec.workerVehicle, this.textures);
            rig.root.position.set(m.x + (i - 0.5) * 1.6, 0, m.z + spec.radius + 1.1);
            this.scene.add(rig.root);
            this.actors.push({
              key,
              kind: 'carrier',
              machineId: m.id,
              slotIndex: i,
              group: rig.root,
              person: rig.person,
              loadMesh: rig.loadMesh,
              wheels: rig.wheels,
              phase: 'TO_MOUNTAIN',
              carrying: 0,
              timer: 0,
              walkPhase: Math.random() * 6,
              targetAngle: Math.random() * Math.PI * 2
            });
          }
        }
      }
    }

    // Remove obsolete actors (e.g., after machine demolished) and return any carried raw nuts to mountain
    for (let i = this.actors.length - 1; i >= 0; i--) {
      const a = this.actors[i];
      if (!desired.has(a.key)) {
        if (a.carrying > 0) {
          this.state.mountainRemaining += a.carrying;
          a.carrying = 0;
        }
        this.scene.remove(a.group);
        this.actors.splice(i, 1);
      }
    }
  }

  getTotalCarryingRaw() {
    let sum = 0;
    for (const a of this.actors) sum += a.carrying || 0;
    return sum;
  }

  _moveToward(actor, targetX, targetZ, speed, dt) {
    const pos = actor.group.position;
    let dx = targetX - pos.x;
    let dz = targetZ - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.28) return true;

    dx /= dist;
    dz /= dist;

    // Gentle obstacle push around anvil and stall so workers look smart
    for (const obs of [{ p: WORLD_POS.anvil, r: 1.9 }, { p: WORLD_POS.stall, r: 3.1 }]) {
      const ox = pos.x - obs.p.x;
      const oz = pos.z - obs.p.z;
      const od = Math.hypot(ox, oz);
      if (od > 0.01 && od < obs.r) {
        dx += (ox / od) * 1.1;
        dz += (oz / od) * 1.1;
      }
    }

    const nd = Math.hypot(dx, dz) || 1;
    dx /= nd;
    dz /= nd;

    const step = Math.min(dist, speed * dt);
    pos.x += dx * step;
    pos.z += dz * step;
    actor.group.rotation.y = Math.atan2(dx, dz);

    actor.walkPhase += dt * (4.2 + speed * 1.4);
    const swing = Math.sin(actor.walkPhase) * 0.45;
    actor.person.leftLeg.rotation.x = swing;
    actor.person.rightLeg.rotation.x = -swing;
    actor.person.leftArm.rotation.x = -swing * 0.6;
    actor.person.rightArm.rotation.x = swing * 0.6;
    for (const w of actor.wheels) w.rotation.x += step * 3.5;

    return false;
  }

  update(dt, elapsed, onCracked) {
    const speedMult = getWorkerSpeedMultiplier(this.state.upgrades);
    const carryMult = getWorkerCarryMultiplier(this.state.upgrades);
    const rateMult = getMachineRateMultiplier(this.state.upgrades);

    for (const actor of this.actors) {
      const m = this.state.machines.find(x => x.id === actor.machineId);
      if (!m) continue;
      const spec = MACHINE_TYPES[m.type];

      if (actor.kind === 'apprentice') {
        this._updateApprentice(actor, m, spec, dt, speedMult, rateMult, onCracked);
      } else {
        this._updateCarrier(actor, m, spec, dt, speedMult, carryMult);
      }

      if (actor.loadMesh) {
        actor.loadMesh.visible = actor.carrying > 0;
      }
    }
  }

  _updateApprentice(actor, m, spec, dt, speedMult, rateMult, onCracked) {
    const spd = spec.workerSpeed * speedMult;
    const seatOffset = new THREE.Vector3(0, 0, -0.82).applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation || 0);
    const seatX = m.x + seatOffset.x;
    const seatZ = m.z + seatOffset.z;

    if (actor.phase === 'TO_MOUNTAIN') {
      actor.person.hammer.visible = false;
      if (this.state.mountainRemaining <= 0) {
        actor.phase = 'CRACKING';
        return;
      }
      const mp = this.mountain.getApproachPoint(actor.group.position, 0.9);
      if (this._moveToward(actor, mp.x, mp.z, spd, dt)) {
        actor.phase = 'SCOOPING';
        actor.timer = 0.85;
      }
    } else if (actor.phase === 'SCOOPING') {
      actor.person.leftArm.rotation.x = -0.85;
      actor.person.rightArm.rotation.x = -0.85 + Math.sin(actor.timer * 14) * 0.25;
      actor.timer -= dt;
      if (actor.timer <= 0) {
        const take = Math.min(spec.tableMax - m.tableRaw, this.state.mountainRemaining);
        if (take > 0) {
          this.state.mountainRemaining -= take;
          actor.carrying = take;
          this.mountain.triggerHit(0.35);
          actor.phase = 'TO_TABLE';
        } else {
          actor.phase = 'CRACKING';
        }
      }
    } else if (actor.phase === 'TO_TABLE') {
      if (this._moveToward(actor, seatX, seatZ, spd * 0.92, dt)) {
        if (actor.carrying > 0) {
          m.tableRaw += actor.carrying;
          actor.carrying = 0;
        }
        actor.phase = 'CRACKING';
      }
    } else if (actor.phase === 'CRACKING') {
      actor.person.leftLeg.rotation.x = 0;
      actor.person.rightLeg.rotation.x = 0;
      actor.group.rotation.y = m.rotation || 0;
      actor.person.hammer.visible = true;

      if (m.tableRaw <= 0) {
        actor.person.rightArm.rotation.x = 0;
        if (this.state.mountainRemaining > 0) {
          actor.phase = 'TO_MOUNTAIN';
        }
        return;
      }

      actor.walkPhase += dt * 11;
      actor.person.rightArm.rotation.x = -0.75 + Math.sin(actor.walkPhase) * 0.65;
      actor.crackAccum += spec.crackRate * rateMult * dt;
      const done = Math.min(m.tableRaw, Math.floor(actor.crackAccum));
      if (done > 0) {
        actor.crackAccum -= done;
        m.tableRaw -= done;
        m.totalCracked = (m.totalCracked || 0) + done;
        onCracked(done, m);
        if (Math.random() < 0.35) {
          this.sm.spawnCrackBurst(new THREE.Vector3(m.x, 1.15, m.z), 4);
        }
      }
    }
  }

  _updateCarrier(actor, m, spec, dt, speedMult, carryMult) {
    const spd = spec.workerSpeed * speedMult;
    const carryCap = Math.max(10, Math.round(spec.workerCarry * carryMult));
    const dropOffset = new THREE.Vector3((actor.slotIndex - 0.5) * 0.9, 0, spec.radius + 0.9)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation || 0);
    const dropX = m.x + dropOffset.x;
    const dropZ = m.z + dropOffset.z;

    if (actor.phase === 'WAIT_AT_MACHINE') {
      actor.person.leftLeg.rotation.x = 0;
      actor.person.rightLeg.rotation.x = 0;
      if (m.hopperRaw < spec.hopperMax * 0.9 && this.state.mountainRemaining > 0) {
        actor.phase = 'TO_MOUNTAIN';
      }
      return;
    }

    if (actor.phase === 'TO_MOUNTAIN') {
      if (this.state.mountainRemaining <= 0) {
        actor.phase = 'WAIT_AT_MACHINE';
        return;
      }
      const mp = this.mountain.getApproachPoint(
        new THREE.Vector3(
          WORLD_POS.mountain.x + Math.cos(actor.targetAngle) * 14,
          0,
          WORLD_POS.mountain.z + Math.sin(actor.targetAngle) * 14
        ),
        1.25
      );
      if (this._moveToward(actor, mp.x, mp.z, spd, dt)) {
        actor.phase = 'LOADING';
        actor.timer = 0.75;
      }
    } else if (actor.phase === 'LOADING') {
      actor.timer -= dt;
      actor.person.rightArm.rotation.x = -0.6 + Math.sin(actor.timer * 15) * 0.2;
      if (actor.timer <= 0) {
        const room = Math.max(0, spec.hopperMax - m.hopperRaw);
        const want = Math.min(carryCap, this.state.mountainRemaining, room > 0 ? Math.max(room, Math.floor(carryCap * 0.5)) : carryCap);
        const take = Math.min(want, this.state.mountainRemaining);
        if (take > 0) {
          this.state.mountainRemaining -= take;
          actor.carrying = take;
          this.mountain.triggerHit(0.35);
          actor.phase = 'TO_MACHINE';
        } else {
          actor.phase = 'WAIT_AT_MACHINE';
        }
      }
    } else if (actor.phase === 'TO_MACHINE') {
      if (this._moveToward(actor, dropX, dropZ, spd * 0.92, dt)) {
        actor.phase = 'UNLOADING';
        actor.timer = 0.4;
        const hp = this.machines.getHopperWorldPosition(m);
        this.sm.spawnNutCascade(actor.group.position.clone().add(new THREE.Vector3(0, 1.3, 0)), hp, 6);
      }
    } else if (actor.phase === 'UNLOADING') {
      actor.timer -= dt;
      if (actor.timer <= 0) {
        const room = Math.max(0, spec.hopperMax - m.hopperRaw);
        const deposit = Math.min(actor.carrying, room);
        m.hopperRaw += deposit;
        actor.carrying -= deposit;
        if (actor.carrying <= 0) {
          actor.phase = m.hopperRaw >= spec.hopperMax * 0.92 ? 'WAIT_AT_MACHINE' : 'TO_MOUNTAIN';
          actor.targetAngle = (actor.targetAngle + 0.7) % (Math.PI * 2);
        } else {
          // wait briefly until machine makes room
          actor.timer = 0.35;
        }
      }
    }
  }
}
