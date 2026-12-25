import * as THREE from 'three';
import './style.css';
import {
  TOTAL_NUTS,
  BAG_TIERS,
  MACHINE_TYPES,
  MILESTONES,
  UPGRADES,
  formatNum,
  formatCompact,
  getKernelPrice,
  getMachineCost,
  getWorkerCost,
  getToolById
} from './game/Economy.js';
import {
  createDefaultState,
  hasSavedGame,
  loadState,
  saveState,
  resetSave,
  exportSaveString,
  importSaveString
} from './game/SaveSystem.js';
import { createTextures } from './game/Textures.js';
import { AudioEngine } from './game/AudioEngine.js';
import { SceneManager, WORLD_POS } from './game/SceneManager.js';
import { Mountain } from './game/Mountain.js';
import { FirstPersonArms } from './game/FirstPersonArms.js';
import { MachineManager } from './game/Machines.js';
import { WorkerManager } from './game/Workers.js';
import { PlayerController } from './game/PlayerController.js';
import { GameUI } from './game/UI.js';

// Load saved progress or initialize fresh
const isCoarseMobile = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
let state = loadState() || createDefaultState();
if (!loadState() && isCoarseMobile) {
  state.settings.quality = 'mobile';
}

const textures = createTextures();
const audio = new AudioEngine(state.settings);
const sm = new SceneManager(document.getElementById('canvas-root'), textures, state.settings.quality);
const mountain = new Mountain(sm.scene, textures, state.settings.quality);
const arms = new FirstPersonArms(sm.viewmodelScene, textures);
const machines = new MachineManager(sm, textures, state);
const workers = new WorkerManager(sm, machines, mountain, textures, state);
const player = new PlayerController(sm.camera, sm.renderer.domElement, state, mountain);

arms.setTool(state.activeTool);
sm.updateStallPrice(getKernelPrice(state.upgrades, state.machines), Boolean(state.upgrades.auto_merchant));

let playing = false;
let elapsed = 0;
let lastFrame = performance.now();
let scoopAccum = 0;
let actionCooldown = 0;
let autoMerchantTimer = 0;
let saveTimer = 0;
let uiTimer = 0;
let currentTarget = null;
let lastCps = 0;
let rollingCracked = 0;
let rollingTimer = 0;

function addCrackedNuts(amount) {
  if (amount <= 0) return;
  state.totalCracked = Math.min(TOTAL_NUTS, state.totalCracked + amount);
  state.kernels += amount;
  rollingCracked += amount;

  for (const ms of MILESTONES) {
    if (state.totalCracked >= ms.count && !state.milestonesReached.includes(ms.count)) {
      state.milestonesReached.push(ms.count);
      ui.showToast(`🏆 ${ms.label}`);
      if (ms.count === TOTAL_NUTS && !state.victoryShown) {
        state.victoryShown = true;
        audio.playVictory();
        ui.showVictory();
      }
    }
  }
}

const ui = new GameUI(state, audio, {
  onStart() {
    audio.unlock();
    playing = true;
    player.enabled = true;
    ui.hideLanding();
    arms.setTool(state.activeTool);
    ui.renderHotbar();
  },
  onNewGame() {
    resetSave();
    state = createDefaultState();
    if (isCoarseMobile) state.settings.quality = 'mobile';
    machines.state = state;
    workers.state = state;
    player.state = state;
    ui.state = state;
    audio.settings = state.settings;
    machines.cancelPlacement();
    machines.restoreAll();
    workers.syncWithState();
    player.resetPose();
    arms.setTool(state.activeTool);
    sm.updateStallPrice(getKernelPrice(state.upgrades, state.machines), false);
    audio.unlock();
    playing = true;
    player.enabled = true;
    ui.hideLanding();
    ui.renderHotbar();
    ui.showToast('Yeni oyun başladı! 1.000.000.000 fındık hazır.');
  },
  onModalState(open) {
    player.enabled = playing && !open;
    if (open) player.actionHeld = false;
  },
  onSelectTool(toolId) {
    if (!state.ownedTools.includes(toolId)) return;
    state.activeTool = toolId;
    arms.setTool(toolId);
    ui.renderHotbar();
    if (!ui.el.shopModal.classList.contains('hidden')) ui.renderShop();
  },
  onBuyTool(toolId) {
    const tool = getToolById(toolId);
    if (state.ownedTools.includes(toolId) || state.money < tool.cost) return;
    state.money -= tool.cost;
    state.ownedTools.push(toolId);
    state.activeTool = toolId;
    arms.setTool(toolId);
    audio.playHire();
    ui.showToast(`Yeni alet alındı: ${tool.name}`);
    ui.renderHotbar();
    ui.renderShop();
    saveState(state, workers.getTotalCarryingRaw());
  },
  onBuyBag() {
    const next = BAG_TIERS[state.bagLevel + 1];
    if (!next || state.money < next.cost) return;
    state.money -= next.cost;
    state.bagLevel++;
    audio.playHire();
    ui.showToast(`Çuval büyüdü: ${next.name} (${formatNum(next.capacity)})`);
    ui.renderShop();
    saveState(state, workers.getTotalCarryingRaw());
  },
  onStartPlaceMachine(typeId) {
    const ownedCount = state.machines.filter(m => m.type === typeId).length;
    const cost = getMachineCost(typeId, ownedCount);
    if (state.money < cost) {
      ui.showToast('Yeterli paran yok!');
      return;
    }
    machines.startPlacement(typeId);
    arms.setLeftProp('blueprint');
    ui.showToast('Yerleştirmek istediğin yeşil alana bak ve E’ye bas.');
  },
  onRotateGhost() {
    machines.rotatePlacement();
  },
  onCancelGhost() {
    if (machines.placingType) {
      machines.cancelPlacement();
      arms.setLeftProp('idle');
    } else if (ui.isAnyModalOpen()) {
      ui.closeModals();
    }
  },
  onConfirmPlace() {
    performPlacement();
  },
  onHireWorker(machineId) {
    hireWorkerForMachine(machineId);
  },
  onHireTarget() {
    if (currentTarget?.kind === 'machine') {
      hireWorkerForMachine(currentTarget.machine.id);
    }
  },
  onRemoveMachine(machineId) {
    const m = machines.removeMachine(machineId);
    if (!m) return;
    const spec = MACHINE_TYPES[m.type];
    const refund = Math.round(spec.baseCost * 0.7);
    state.money += refund;
    // Exact hazelnut conservation: return uncracked nuts back to mountain!
    const uncracked = (m.hopperRaw || 0) + (m.tableRaw || 0);
    state.mountainRemaining += uncracked;
    workers.syncWithState();
    sm.updateStallPrice(getKernelPrice(state.upgrades, state.machines), Boolean(state.upgrades.auto_merchant));
    ui.showToast(`${spec.shortName} kaldırıldı (+${formatNum(refund)} ₺)`);
    ui.renderShop();
    saveState(state, workers.getTotalCarryingRaw());
  },
  onBuyUpgrade(upId) {
    const up = UPGRADES.find(u => u.id === upId);
    if (!up || state.upgrades[upId] || state.money < up.cost) return;
    state.money -= up.cost;
    state.upgrades[upId] = true;
    audio.playHire();
    sm.updateStallPrice(getKernelPrice(state.upgrades, state.machines), Boolean(state.upgrades.auto_merchant));
    ui.showToast(`Geliştirme alındı: ${up.name}`);
    ui.renderShop();
    saveState(state, workers.getTotalCarryingRaw());
  },
  onInteractOnce() {
    if (!playing || ui.isAnyModalOpen()) return;
    if (machines.placingType) {
      performPlacement();
      return;
    }
    performInteraction(true);
  },
  onSetActionHeld(held) {
    player.actionHeld = held;
  },
  onJoystick(x, y) {
    player.joyVec.x = x;
    player.joyVec.y = y;
  },
  onLookDelta(dx, dy) {
    if (playing && !ui.isAnyModalOpen()) player.addLookDelta(dx, dy);
  },
  onQualityChange(q) {
    sm.setQuality(q);
    ui.showToast('Grafik ayarı güncellendi.');
    saveState(state, workers.getTotalCarryingRaw());
  },
  onExportSave() {
    const str = exportSaveString(state, workers.getTotalCarryingRaw());
    if (navigator.clipboard) {
      navigator.clipboard.writeText(str).then(
        () => ui.showToast('Kayıt kodu panoya kopyalandı!'),
        () => window.prompt('Kayıt kodunu kopyala:', str)
      );
    } else {
      window.prompt('Kayıt kodunu kopyala:', str);
    }
  },
  onImportSave() {
    const raw = window.prompt('Kayıt kodunu yapıştır:');
    if (!raw) return;
    const loaded = importSaveString(raw);
    if (!loaded) {
      ui.showToast('Geçersiz kayıt kodu!');
      return;
    }
    state = loaded;
    machines.state = state;
    workers.state = state;
    player.state = state;
    ui.state = state;
    audio.settings = state.settings;
    machines.restoreAll();
    workers.syncWithState();
    arms.setTool(state.activeTool);
    sm.updateStallPrice(getKernelPrice(state.upgrades, state.machines), Boolean(state.upgrades.auto_merchant));
    saveState(state, 0);
    ui.syncSettingsControls();
    ui.renderHotbar();
    ui.showToast('Kayıt başarıyla yüklendi!');
  },
  onResetSave() {
    if (window.confirm('Tüm ilerlemen silinip baştan başlansın mı?')) {
      ui.closeModals();
      this.onNewGame();
    }
  }
});

// Wire player keyboard callbacks
player.onInteractOnce = () => {
  if (machines.placingType) performPlacement();
  else performInteraction(true);
};
player.onHireShortcut = () => {
  if (currentTarget?.kind === 'machine') hireWorkerForMachine(currentTarget.machine.id);
};
player.onToggleShop = () => ui.toggleShop();
player.onRotateGhost = () => machines.rotatePlacement();
player.onCancelGhost = () => {
  if (machines.placingType) {
    machines.cancelPlacement();
    arms.setLeftProp('idle');
  } else if (ui.isAnyModalOpen()) {
    ui.closeModals();
  }
};
player.onSelectToolIndex = (idx) => {
  const tools = ['wood_hammer', 'iron_hammer', 'heavy_mallet', 'pneumatic', 'electric_breaker', 'ultrasonic'];
  const id = tools[idx];
  if (id && state.ownedTools.includes(id)) {
    state.activeTool = id;
    arms.setTool(id);
    ui.renderHotbar();
  }
};
player.onStep = () => audio.playStep();

audio.onShout = (text) => ui.showShout(text);

function performPlacement() {
  const typeId = machines.placingType;
  if (!typeId) return;
  if (!machines.ghostValid) {
    ui.showToast('Buraya koyulamaz! Yeşil bir alan seç.');
    return;
  }
  const ownedCount = state.machines.filter(m => m.type === typeId).length;
  const cost = getMachineCost(typeId, ownedCount);
  if (state.money < cost) {
    ui.showToast('Yeterli paran yok!');
    machines.cancelPlacement();
    arms.setLeftProp('idle');
    return;
  }
  state.money -= cost;
  const data = machines.addMachine(typeId, machines.ghostPos.x, machines.ghostPos.z, machines.ghostRotation);
  machines.cancelPlacement();
  arms.setLeftProp('idle');
  workers.syncWithState();
  audio.playPlace();
  sm.updateStallPrice(getKernelPrice(state.upgrades, state.machines), Boolean(state.upgrades.auto_merchant));
  sm.spawnSmoke(new THREE.Vector3(data.x, 0.4, data.z), 1.4, 0xd8ccb8);
  ui.showToast(`${MACHINE_TYPES[typeId].shortName} yerleştirildi!`);
  if (state.onboardingStep === 3) {
    state.onboardingStep = 4;
    state.onboardingDone = true;
  }
  saveState(state, workers.getTotalCarryingRaw());
}

function hireWorkerForMachine(machineId) {
  const m = state.machines.find(x => x.id === machineId);
  if (!m) return;
  const spec = MACHINE_TYPES[m.type];
  if (!spec || (m.workerCount || 0) >= spec.maxWorkers) return;
  const cost = getWorkerCost(m.type, m.workerCount || 0);
  if (state.money < cost) {
    ui.showToast(`İşçi için ${formatNum(cost)} ₺ gerekiyor.`);
    return;
  }
  state.money -= cost;
  m.workerCount = (m.workerCount || 0) + 1;
  workers.syncWithState();
  audio.playHire();
  ui.showToast(`Taşıyıcı işçi tutuldu! (${m.workerCount}/${spec.maxWorkers})`);
  if (!ui.el.shopModal.classList.contains('hidden')) ui.renderShop();
  saveState(state, workers.getTotalCarryingRaw());
}

function performInteraction(isSingleTap, dt = 0.016) {
  if (!currentTarget) return;
  const tool = getToolById(state.activeTool);
  const bagTier = BAG_TIERS[state.bagLevel];

  if (currentTarget.kind === 'mountain') {
    if (state.mountainRemaining <= 0) return;

    if (tool.directMountain) {
      if (actionCooldown > 0) return;
      actionCooldown = tool.cooldown;
      const crackAmt = Math.min(tool.power, state.mountainRemaining);
      state.mountainRemaining -= crackAmt;
      addCrackedNuts(crackAmt);
      arms.triggerSwing('vibrate', tool.cooldown);
      audio.playCrack(tool.id);
      mountain.triggerHit(1.0);
      const hitPos = mountain.getApproachPoint(player.position, -0.2);
      hitPos.y = 1.4;
      sm.spawnCrackBurst(hitPos, 10);
      ui.spawnFloatPop(`+${formatCompact(crackAmt)} İç`);
      if (state.onboardingStep === 0) state.onboardingStep = 2;
      return;
    }

    // Scoop raw hazelnuts into bag
    const space = bagTier.capacity - state.bagRaw;
    if (space <= 0) {
      if (isSingleTap) ui.showToast('Çuval dolu! Kütük örse ya da makinene götür.');
      return;
    }
    const want = isSingleTap ? Math.max(4, Math.round(bagTier.scoopRate * 0.35)) : bagTier.scoopRate * dt;
    scoopAccum += want;
    const take = Math.min(space, state.mountainRemaining, Math.floor(scoopAccum));
    if (take > 0) {
      scoopAccum -= take;
      state.mountainRemaining -= take;
      state.bagRaw += take;
      arms.triggerSwing('scoop', 0.24);
      audio.playScoop();
      mountain.triggerHit(0.45);
      if (isSingleTap) ui.spawnFloatPop(`+${formatCompact(take)} Fındık`, '#f5d9a0');
      if (state.onboardingStep === 0 && state.bagRaw >= Math.min(8, bagTier.capacity)) {
        state.onboardingStep = 1;
      }
    }
  } else if (currentTarget.kind === 'anvil') {
    if (state.bagRaw <= 0) {
      if (isSingleTap) ui.showToast('Çuvalında fındık yok! Önce dağdan topla.');
      return;
    }
    if (actionCooldown > 0) return;
    actionCooldown = tool.cooldown;
    const cracked = Math.min(tool.power, state.bagRaw);
    state.bagRaw -= cracked;
    addCrackedNuts(cracked);
    arms.triggerSwing('hammer', tool.cooldown);
    audio.playCrack(tool.id);
    sm.spawnCrackBurst(new THREE.Vector3(WORLD_POS.anvil.x, 1.15, WORLD_POS.anvil.z), 12);
    ui.spawnFloatPop(`+${formatCompact(cracked)} İç`);
    if (state.onboardingStep === 1) state.onboardingStep = 2;
  } else if (currentTarget.kind === 'stall') {
    if (!isSingleTap && actionCooldown > 0) return;
    if (state.kernels <= 0) {
      if (isSingleTap) ui.showToast('Satacak fındık için yok!');
      return;
    }
    actionCooldown = 0.25;
    const price = getKernelPrice(state.upgrades, state.machines);
    const manualBonus = state.upgrades.auto_merchant ? 1.1 : 1.0;
    const earned = Math.max(1, Math.floor(state.kernels * price * manualBonus));
    state.kernels = 0;
    state.money += earned;
    state.totalEarned += earned;
    audio.playSell();
    ui.spawnFloatPop(`+${formatCompact(earned)} ₺`, '#6ef299');
    if (state.onboardingStep === 2) state.onboardingStep = 3;
    saveState(state, workers.getTotalCarryingRaw());
  } else if (currentTarget.kind === 'machine') {
    const m = currentTarget.machine;
    if (m.type === 'apprentice') {
      if (isSingleTap) ui.showToast('Çırak dağdan fındığını kendi taşır ve masasında kırar.');
      return;
    }
    const spec = MACHINE_TYPES[m.type];
    const room = spec.hopperMax - m.hopperRaw;
    if (room <= 0) {
      if (isSingleTap) ui.showToast('Makine deposu zaten dolu!');
      return;
    }
    if (state.bagRaw <= 0) {
      if (isSingleTap) ui.showToast('Çuvalında fındık yok! Dağdan topla ya da işçi tut.');
      return;
    }
    const deposit = Math.min(state.bagRaw, room);
    state.bagRaw -= deposit;
    m.hopperRaw += deposit;
    arms.triggerSwing('pour', 0.3);
    audio.playDump();
    const hp = machines.getHopperWorldPosition(m);
    sm.spawnNutCascade(player.position.clone().add(new THREE.Vector3(0, -0.2, 0)), hp, 12);
    ui.spawnFloatPop(`+${formatCompact(deposit)} Depoya`, '#8fe8a9');
    saveState(state, workers.getTotalCarryingRaw());
  }
}

// Show initial landing screen
ui.showLanding(hasSavedGame());

// Save cleanly before leaving tab
window.addEventListener('beforeunload', () => {
  saveState(state, workers.getTotalCarryingRaw());
});

// ===== Main Game Loop =====
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  elapsed += dt;

  if (playing) {
    state.playTimeSec += dt;
    actionCooldown = Math.max(0, actionCooldown - dt);

    player.update(dt);
    currentTarget = player.getCurrentTarget();

    // Update left hand contextual prop
    if (machines.placingType) {
      arms.setLeftProp('blueprint');
      machines.updateGhost(sm.camera, mountain.currentRadius);
    } else if (currentTarget?.kind === 'anvil' && state.bagRaw > 0) {
      arms.setLeftProp('nut');
    } else if ((currentTarget?.kind === 'mountain' && !getToolById(state.activeTool).directMountain) || (currentTarget?.kind === 'machine' && state.bagRaw > 0)) {
      arms.setLeftProp('sack');
    } else {
      arms.setLeftProp('idle');
    }

    // Hold-to-act continuous scooping / cracking
    if (player.actionHeld && player.enabled && !machines.placingType) {
      performInteraction(false, dt);
    }

    // Auto-Merchant periodic selling (when upgrade purchased)
    if (state.upgrades.auto_merchant && state.kernels > 0) {
      autoMerchantTimer += dt;
      if (autoMerchantTimer >= 3.0) {
        autoMerchantTimer = 0;
        const price = getKernelPrice(state.upgrades, state.machines);
        const earned = Math.floor(state.kernels * price);
        if (earned > 0) {
          state.kernels = 0;
          state.money += earned;
          state.totalEarned += earned;
          ui.showToast(`🚚 Tüccar otomatik sattı: +${formatCompact(earned)} ₺`);
        }
      }
    }

    // Periodic autosave every 5s
    saveTimer += dt;
    if (saveTimer >= 5.0) {
      saveTimer = 0;
      saveState(state, workers.getTotalCarryingRaw());
    }
  } else {
    // Cinematic slow orbit on Landing Screen
    const ang = elapsed * 0.14;
    sm.camera.position.set(Math.sin(ang) * 26, 11.5, -10 + Math.cos(ang) * 28);
    sm.camera.lookAt(0, 3.8, -11);
  }

  mountain.update(dt, elapsed, state.mountainRemaining);
  const { totalRunningIntensity, totalCps } = machines.update(dt, elapsed, player.position, (amt) => addCrackedNuts(amt));
  workers.update(dt, elapsed, (amt) => addCrackedNuts(amt));
  sm.update(dt, elapsed);
  arms.update(dt, elapsed, player.isMoving && playing, playing && !ui.isAnyModalOpen());
  audio.update(dt, playing, totalRunningIntensity);

  // Rolling CPS readout
  rollingTimer += dt;
  if (rollingTimer >= 0.8) {
    lastCps = Math.max(totalCps, Math.round(rollingCracked / rollingTimer));
    rollingCracked = 0;
    rollingTimer = 0;
  }

  // Throttled HUD updates (~10 Hz)
  uiTimer += dt;
  if (playing && uiTimer >= 0.1) {
    uiTimer = 0;
    ui.updateHUD(lastCps, currentTarget, machines.placingType, machines.ghostValid);
  }

  sm.render();
}

requestAnimationFrame(loop);
