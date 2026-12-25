import * as THREE from 'three';
import { AutomationManager, LivePlacedUnit } from './automations';
import { SoundEngine } from './audio';
import { FPSControls } from './controls';
import {
  ACHIEVEMENTS,
  AUTO_SELL_PRICE,
  AutomationType,
  GameState,
  HANDHELD_TOOLS,
  MACHINE_SPEED_MULTIPLIERS,
  MACHINE_SPEED_PRICES,
  PlacedUnitState,
  QUALITY_MULTIPLIERS,
  QUALITY_PRICES,
  SACK_CAPACITIES,
  SACK_PRICES,
  SAVE_KEY,
  TOTAL_HAZELNUTS,
  ToolId,
  WORKER_SPEED_MULTIPLIERS,
  WORKER_SPEED_PRICES,
  createDefaultState,
  formatMoney,
  formatTR,
  getAutoDef,
  getAutomationPrice,
  getToolDef,
} from './types';
import { GameUI } from './ui';
import { ViewModel } from './viewmodel';
import { ANVIL_POS, ANVIL_RADIUS, MOUNTAIN_POS, STALL_POS, STALL_RADIUS, WorldScene, YARD_BOUND_RADIUS } from './world';

class FindikDagiGame {
  private state: GameState;
  private mode: 'portal' | 'play' | 'shop' = 'portal';
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private world!: WorldScene;
  private viewModel!: ViewModel;
  private automations!: AutomationManager;
  private controls!: FPSControls;
  private sound = new SoundEngine();
  private ui!: GameUI;

  private clock = new THREE.Clock();
  private elapsed = 0;
  private saveTimer = 0;
  private autoSellTimer = 0;

  // Action cooldowns
  private swingCooldown = 0;
  private continuousAccum = 0;
  private scoopTimer = 0;
  private moraleTimer = 0;
  private nextShoutTimer = 5.5; // first shout ~5.5s after play starts!

  // Track rolling crack rate for HUD
  private recentCrackedWindow = 0;
  private rateDisplay = 0;
  private rateTimer = 0;

  constructor() {
    this.state = this.loadSave();
    this.initThree();
    this.initUI();
    this.restorePlacedUnits();
    this.world.setTruckVisible(this.state.autoSellUnlocked);
    this.world.updateMountainScale(this.state.mountainRemaining);
    this.viewModel.setTool(this.state.equippedTool);
    this.sound.setSettings(this.state.settings.sfxVolume, this.state.settings.voiceEnabled);
    this.controls.setSensitivity(this.state.settings.mouseSensitivity);
    this.ui.syncSettingsInputs(this.state.settings);
    this.ui.setMode('portal');
    this.exposeDebugReadOnly();

    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('beforeunload', () => this.save());
    this.animate();
  }

  private initThree(): void {
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.state.settings.graphicsQuality === 'low' ? 1 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = this.state.settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#c6e3cf', 0.0085);

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.08, 260);
    this.scene.add(this.camera);

    // Rich Karadeniz morning sunlight + green meadow bounce
    const hemi = new THREE.HemisphereLight('#d6eeff', '#4b6633', 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff2d2', 1.85);
    sun.position.set(22, 34, -18);
    sun.castShadow = true;
    const sSize = this.state.settings.graphicsQuality === 'high' ? 2048 : 1024;
    sun.shadow.mapSize.set(sSize, sSize);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 95;
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    this.world = new WorldScene(this.scene, this.state.settings.graphicsQuality);
    this.viewModel = new ViewModel(this.camera);
    this.viewModel.root.visible = false; // hidden during cinematic website hero orbit

    this.automations = new AutomationManager(this.scene, () => this.world.currentMountainRadius);

    this.controls = new FPSControls(canvas, this.camera, {
      onPrimaryStart: () => this.handlePrimaryTrigger(),
      onPrimaryEnd: () => {},
      onSecondaryFill: () => this.handleSecondaryAction(),
      onHireWorker: () => this.handleHireWorkerAtLook(),
      onToggleShop: () => this.toggleShop(),
      onSelectToolIndex: (idx) => this.selectToolByIndex(idx),
      onRotatePlacement: () => this.automations.rotateGhost(),
      onCancelPlacement: () => {
        this.automations.cancelPlacement();
        this.viewModel.setPlacementMode(false);
      },
      onConfirmPlacement: () => this.confirmPlacement(),
      isPlacing: () => this.automations.placingType !== null,
      isPlaying: () => this.mode === 'play',
    });

    // Bind mobile action buttons
    const mWork = document.getElementById('mob-btn-work');
    if (mWork) {
      let holdInt: number | null = null;
      const start = (e: Event) => {
        e.preventDefault();
        this.sound.unlock();
        this.controls.primaryHeld = true;
        this.handlePrimaryTrigger();
        if (!holdInt) {
          holdInt = window.setInterval(() => {
            if (this.controls.primaryHeld && this.mode === 'play') this.handlePrimaryTrigger();
          }, 180);
        }
      };
      const end = () => {
        this.controls.primaryHeld = false;
        if (holdInt) {
          clearInterval(holdInt);
          holdInt = null;
        }
      };
      mWork.addEventListener('touchstart', start, { passive: false });
      mWork.addEventListener('touchend', end);
      mWork.addEventListener('mousedown', start);
      window.addEventListener('mouseup', end);
    }
    document.getElementById('mob-btn-fill')?.addEventListener('click', () => this.handleSecondaryAction());
    document.getElementById('mob-btn-hire')?.addEventListener('click', () => this.handleHireWorkerAtLook());
    document.getElementById('btn-place-confirm')?.addEventListener('click', () => this.confirmPlacement());
    document.getElementById('btn-place-rotate')?.addEventListener('click', () => this.automations.rotateGhost());
    document.getElementById('btn-place-cancel')?.addEventListener('click', () => {
      this.automations.cancelPlacement();
      this.viewModel.setPlacementMode(false);
    });
  }

  private initUI(): void {
    this.ui = new GameUI({
      onPlay: () => {
        this.sound.unlock();
        this.mode = 'play';
        this.viewModel.root.visible = true;
        this.ui.setMode('play');
        this.camera.position.copy(this.controls.pos);
      },
      onReturnToPortal: () => {
        if (document.pointerLockElement) document.exitPointerLock();
        this.mode = 'portal';
        this.viewModel.root.visible = false;
        this.automations.cancelPlacement();
        this.viewModel.setPlacementMode(false);
        this.ui.setMode('portal');
      },
      onOpenShop: () => this.openShop(),
      onCloseShop: () => this.closeShop(),
      onBuyOrEquipTool: (id) => this.buyOrEquipTool(id),
      onBuyAutomation: (type) => this.buyAutomation(type),
      onUpgradeSack: () => this.upgradeSack(),
      onUpgradeQuality: () => this.upgradeQuality(),
      onUpgradeMachineSpeed: () => this.upgradeMachineSpeed(),
      onUpgradeWorkerSpeed: () => this.upgradeWorkerSpeed(),
      onUnlockAutoSell: () => this.unlockAutoSell(),
      onTestShout: () => this.triggerForemanShout(true),
      onSettingsChange: (partial) => {
        this.state.settings = { ...this.state.settings, ...partial };
        this.sound.setSettings(this.state.settings.sfxVolume, this.state.settings.voiceEnabled);
        this.controls.setSensitivity(this.state.settings.mouseSensitivity);
        if (partial.graphicsQuality) {
          this.renderer.shadowMap.enabled = partial.graphicsQuality !== 'low';
          this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, partial.graphicsQuality === 'low' ? 1 : 2));
        }
        this.save();
      },
      onResetSave: () => {
        localStorage.removeItem(SAVE_KEY);
        this.state = createDefaultState();
        this.automations.clearAllUnits();
        this.world.setTruckVisible(false);
        this.world.updateMountainScale(this.state.mountainRemaining);
        this.viewModel.setTool(this.state.equippedTool);
        this.controls.resetToSpawn();
        this.ui.syncSettingsInputs(this.state.settings);
        this.ui.showToast('Kayıt sıfırlandı. 1 Milyar fındık yeniden hazır!', 'info');
      },
      onSellNow: () => this.sellAllKernels(),
    });
  }

  private openShop(): void {
    if (document.pointerLockElement) document.exitPointerLock();
    this.mode = 'shop';
    this.controls.primaryHeld = false;
    this.ui.renderShop(this.state);
    this.ui.setMode('shop');
  }

  private closeShop(): void {
    this.mode = 'play';
    this.viewModel.root.visible = true;
    this.ui.setMode('play');
  }

  private toggleShop(): void {
    if (this.mode === 'shop') this.closeShop();
    else if (this.mode === 'play') this.openShop();
  }

  private restorePlacedUnits(): void {
    this.automations.clearAllUnits();
    for (const u of this.state.placedUnits) {
      this.automations.addPlacedUnit(u);
    }
  }

  private takeFromMountain(amount: number): number {
    if (amount <= 0 || this.state.mountainRemaining <= 0) return 0;
    const taken = Math.min(Math.floor(amount), this.state.mountainRemaining);
    this.state.mountainRemaining -= taken;
    return taken;
  }

  private getSackFreeSpace(): number {
    const cap = SACK_CAPACITIES[this.state.sackLevel] ?? 25;
    return Math.max(0, cap - (this.state.rawInSack + this.state.kernelsInSack));
  }

  private isNearMountain(): boolean {
    const d = Math.hypot(this.controls.pos.x - MOUNTAIN_POS.x, this.controls.pos.z - MOUNTAIN_POS.z);
    return d <= this.world.currentMountainRadius + 3.1 && this.state.mountainRemaining > 0;
  }

  private isNearAnvil(): boolean {
    return Math.hypot(this.controls.pos.x - ANVIL_POS.x, this.controls.pos.z - ANVIL_POS.z) <= 3.1;
  }

  private isNearStall(): boolean {
    return Math.hypot(this.controls.pos.x - STALL_POS.x, this.controls.pos.z - STALL_POS.z) <= 4.0;
  }

  private getNearestUnit(): LivePlacedUnit | null {
    return this.automations.getNearestUnitToPoint(this.controls.pos.x, this.controls.pos.z, 3.6);
  }

  private handlePrimaryTrigger(): void {
    if (this.mode !== 'play') return;
    this.sound.unlock();
    if (this.automations.placingType) {
      this.confirmPlacement();
      return;
    }

    const tool = getToolDef(this.state.equippedTool);

    // 1. Sell at Red Market Stall
    if (this.isNearStall() && (this.state.kernelsInSack > 0 || this.state.kernelsInWarehouse > 0)) {
      this.sellAllKernels();
      return;
    }

    // 2. Crack at Wooden Stump Anvil
    if (this.isNearAnvil()) {
      if (this.state.rawInSack > 0) {
        if (!tool.isContinuous && this.swingCooldown <= 0) {
          const power = tool.crackPower;
          const cracked = Math.min(power, this.state.rawInSack);
          this.state.rawInSack -= cracked;
          this.state.kernelsInSack += cracked;
          this.state.totalCracked += cracked;
          this.recentCrackedWindow += cracked;
          this.swingCooldown = 1 / tool.ratePerSec;
          this.viewModel.triggerSwing();
          this.sound.playCrack(tool.id === 'balyoz');
          this.world.spawnCrackBurst(new THREE.Vector3(ANVIL_POS.x, 1.0, ANVIL_POS.z), Math.min(18, 8 + cracked));
          this.checkAchievements();
        }
      } else {
        this.ui.showToast('Çuvalda kabuklu fındık yok! Fındık Dağı\'na gidip doldur.', 'warn');
      }
      return;
    }

    // 3. At the Hazelnut Mountain
    if (this.isNearMountain()) {
      if (!tool.directMountain) {
        this.scoopRawFromMountain(Math.max(1, Math.min(10, Math.ceil(SACK_CAPACITIES[this.state.sackLevel] / 6))));
      }
      return;
    }

    // 4. Dry swing feedback elsewhere
    if (!tool.isContinuous && this.swingCooldown <= 0) {
      this.viewModel.triggerSwing();
      this.swingCooldown = 0.36;
    }
  }

  private scoopRawFromMountain(amount: number): void {
    const free = this.getSackFreeSpace();
    if (free <= 0) {
      this.ui.showToast('Çuvalın dolu! Kütük örse gidip kır veya makineye doldur.', 'warn');
      return;
    }
    const taken = this.takeFromMountain(Math.min(free, amount));
    if (taken > 0) {
      this.state.rawInSack += taken;
      this.sound.playScoop();
      this.world.triggerMountainShake();
      this.viewModel.triggerSwing();
    }
  }

  private handleSecondaryAction(): void {
    if (this.mode !== 'play') return;
    this.sound.unlock();

    // If near a placed machine/apprentice table, pour raw hazelnuts from player's sack into its hopper!
    const nearUnit = this.getNearestUnit();
    if (nearUnit) {
      const def = getAutoDef(nearUnit.data.type);
      const room = def.hopperCapacity - nearUnit.data.hopperCount;
      if (room <= 0) {
        this.ui.showToast(`${def.name} deposu zaten dolu!`, 'info');
        return;
      }
      if (this.state.rawInSack <= 0) {
        this.ui.showToast('Çuvalında kabuklu fındık yok! Dağdan [F] ile doldur.', 'warn');
        return;
      }
      const poured = Math.min(room, this.state.rawInSack);
      this.state.rawInSack -= poured;
      nearUnit.data.hopperCount += poured;
      this.sound.playScoop();
      this.ui.showToast(`${def.name} deposuna +${formatTR(poured)} fındık doldurdun!`, 'success');
      return;
    }

    // At the Hazelnut Mountain: ALWAYS allow filling raw hazelnuts into sack (even with power tools!)
    if (this.isNearMountain()) {
      const chunk = Math.max(5, Math.ceil(SACK_CAPACITIES[this.state.sackLevel] * 0.45));
      this.scoopRawFromMountain(chunk);
      return;
    }

    // Near stall: quick sell
    if (this.isNearStall()) {
      this.sellAllKernels();
    }
  }

  private handleHireWorkerAtLook(): void {
    if (this.mode !== 'play') return;
    const near = this.getNearestUnit();
    if (!near) return;
    const def = getAutoDef(near.data.type);
    if (def.isApprentice) {
      this.ui.showToast('Çırak zaten dağa gidip kendi masasına fındık taşıyor!', 'info');
      return;
    }
    if (near.data.hasWorker) {
      this.ui.showToast('Bu makinenin başında zaten bir taşıyıcı işçi var.', 'info');
      return;
    }
    if (this.state.money < def.workerCost) {
      this.ui.showToast(`Taşıyıcı işçi için ${formatMoney(def.workerCost)} gerekli!`, 'warn');
      return;
    }
    this.state.money -= def.workerCost;
    this.automations.hireWorkerForUnit(near);
    this.sound.playPlace();
    this.ui.showToast(`${def.name} başına taşıyıcı işçi tutuldu! Artık dağdan taşıyacak.`, 'success');
    this.checkAchievements();
    this.save();
  }

  private sellAllKernels(): void {
    const qMult = QUALITY_MULTIPLIERS[this.state.qualityLevel] ?? 1.0;
    const sackKernels = this.state.kernelsInSack;
    const whKernels = this.state.kernelsInWarehouse;
    const whWeighted = this.state.warehouseWeightedValue;

    if (sackKernels <= 0 && whKernels <= 0) {
      this.ui.showToast('Satılacak fındık içi yok!', 'warn');
      return;
    }

    const earnings = Math.round((sackKernels + whWeighted) * qMult);
    this.state.kernelsInSack = 0;
    this.state.kernelsInWarehouse = 0;
    this.state.warehouseWeightedValue = 0;
    this.state.money += earnings;
    this.state.totalEarned += earnings;
    this.sound.playSell();
    this.ui.showToast(`Satış tamamlandı! +${formatMoney(earnings)} kazandın.`, 'gold');
    this.checkAchievements();
    this.save();
  }

  private buyOrEquipTool(id: ToolId): void {
    const tool = getToolDef(id);
    if (this.state.ownedTools.includes(id)) {
      this.state.equippedTool = id;
      this.viewModel.setTool(id);
      this.ui.renderShop(this.state);
      this.ui.showToast(`${tool.name} eline alındı.`, 'info');
      this.save();
      return;
    }
    if (this.state.money < tool.price) {
      this.ui.showToast('Yeterli paran yok!', 'warn');
      return;
    }
    this.state.money -= tool.price;
    this.state.ownedTools.push(id);
    this.state.equippedTool = id;
    this.viewModel.setTool(id);
    this.sound.playSell();
    this.ui.renderShop(this.state);
    this.ui.showToast(`${tool.name} satın alındı ve eline verildi!`, 'success');
    this.save();
  }

  private selectToolByIndex(idx: number): void {
    const tool = HANDHELD_TOOLS[idx];
    if (!tool) return;
    if (this.state.ownedTools.includes(tool.id)) {
      this.state.equippedTool = tool.id;
      this.viewModel.setTool(tool.id);
      this.ui.showToast(`${tool.shortName} seçildi.`, 'info');
    }
  }

  private buyAutomation(type: AutomationType): void {
    const def = getAutoDef(type);
    const count = this.state.placedUnits.filter((u) => u.type === type).length;
    const price = getAutomationPrice(type, count);
    if (this.state.money < price) {
      this.ui.showToast(`Yeterli paran yok! (${formatMoney(price)} gerekli)`, 'warn');
      return;
    }
    // Enter placement mode — payment happens right when placed (or cancel for no charge!)
    this.closeShop();
    this.automations.startPlacement(type);
    this.viewModel.setPlacementMode(true);
    this.ui.showToast(`${def.name}: Yerleştirmek istediğin yere bak ve Sol Tık / Koy de!`, 'info');
  }

  private confirmPlacement(): void {
    const type = this.automations.placingType;
    if (!type) return;
    if (!this.automations.ghostValid) {
      this.ui.showToast('Buraya koyulamaz! Boş bir yeşil alan seç.', 'warn');
      return;
    }
    const def = getAutoDef(type);
    const count = this.state.placedUnits.filter((u) => u.type === type).length;
    const price = getAutomationPrice(type, count);
    if (this.state.money < price) {
      this.ui.showToast('Paran yetersiz!', 'warn');
      this.automations.cancelPlacement();
      this.viewModel.setPlacementMode(false);
      return;
    }

    this.state.money -= price;
    const newUnit: PlacedUnitState = {
      id: `u_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      type,
      x: this.automations.ghostPos.x,
      z: this.automations.ghostPos.z,
      rotation: this.automations.ghostRotation,
      hopperCount: 0, // STRICT: machines start empty until player/worker fills them!
      hasWorker: false,
      workerCarrying: 0,
    };
    this.state.placedUnits.push(newUnit);
    this.automations.addPlacedUnit(newUnit);
    this.automations.cancelPlacement();
    this.viewModel.setPlacementMode(false);
    this.sound.playPlace();

    if (def.isApprentice) {
      this.ui.showToast(`Çırak masasıyla yerleşti! Şimdi dağa gidip fındık taşıyacak.`, 'success');
    } else {
      this.ui.showToast(`${def.name} kuruldu! Deposu boş: [F] ile doldur veya [H] ile işçi tut.`, 'gold');
    }
    this.checkAchievements();
    this.save();
  }

  private upgradeSack(): void {
    const next = this.state.sackLevel + 1;
    if (next >= SACK_CAPACITIES.length) return;
    const price = SACK_PRICES[next];
    if (this.state.money < price) return this.ui.showToast('Paran yetersiz!', 'warn');
    this.state.money -= price;
    this.state.sackLevel = next;
    this.sound.playSell();
    this.ui.renderShop(this.state);
    this.ui.showToast(`Çuval kapasitesi ${formatTR(SACK_CAPACITIES[next])} oldu!`, 'success');
    this.save();
  }

  private upgradeQuality(): void {
    const next = this.state.qualityLevel + 1;
    if (next >= QUALITY_MULTIPLIERS.length) return;
    const price = QUALITY_PRICES[next];
    if (this.state.money < price) return this.ui.showToast('Paran yetersiz!', 'warn');
    this.state.money -= price;
    this.state.qualityLevel = next;
    this.sound.playSell();
    this.ui.renderShop(this.state);
    this.ui.showToast(`Kalite yükseldi: x${QUALITY_MULTIPLIERS[next]} satış değeri!`, 'success');
    this.save();
  }

  private upgradeMachineSpeed(): void {
    const next = this.state.machineSpeedLevel + 1;
    if (next >= MACHINE_SPEED_MULTIPLIERS.length) return;
    const price = MACHINE_SPEED_PRICES[next];
    if (this.state.money < price) return this.ui.showToast('Paran yetersiz!', 'warn');
    this.state.money -= price;
    this.state.machineSpeedLevel = next;
    this.sound.playSell();
    this.ui.renderShop(this.state);
    this.ui.showToast(`Makine hızı x${MACHINE_SPEED_MULTIPLIERS[next]} oldu!`, 'success');
    this.save();
  }

  private upgradeWorkerSpeed(): void {
    const next = this.state.workerSpeedLevel + 1;
    if (next >= WORKER_SPEED_MULTIPLIERS.length) return;
    const price = WORKER_SPEED_PRICES[next];
    if (this.state.money < price) return this.ui.showToast('Paran yetersiz!', 'warn');
    this.state.money -= price;
    this.state.workerSpeedLevel = next;
    this.sound.playSell();
    this.ui.renderShop(this.state);
    this.ui.showToast(`İşçi ve çırak hızı x${WORKER_SPEED_MULTIPLIERS[next]} oldu!`, 'success');
    this.save();
  }

  private unlockAutoSell(): void {
    if (this.state.autoSellUnlocked) return;
    if (this.state.money < AUTO_SELL_PRICE) return this.ui.showToast('Paran yetersiz!', 'warn');
    this.state.money -= AUTO_SELL_PRICE;
    this.state.autoSellUnlocked = true;
    this.world.setTruckVisible(true);
    this.sound.playSell();
    this.ui.renderShop(this.state);
    this.ui.showToast('Tüccar Kamyoneti geldi! Üretilen içler otomatik satılıyor.', 'gold');
    this.checkAchievements();
    this.save();
  }

  private triggerForemanShout(manual = false): void {
    const text = this.sound.playForemanShout(manual);
    this.automations.triggerForemanWave();
    this.ui.showForemanBubble(text);
    this.moraleTimer = 6.0;
    this.state.foremanShoutCount++;
    this.nextShoutTimer = 22 + Math.random() * 20;
    if (manual) this.ui.showToast('Çavuş Dayı bağırdı! +%15 Moral Hızı (6sn)', 'gold');
  }

  private checkAchievements(): void {
    for (const a of ACHIEVEMENTS) {
      if (!this.state.unlockedAchievements.includes(a.id) && a.check(this.state)) {
        this.state.unlockedAchievements.push(a.id);
        this.sound.playAchievement();
        this.ui.showToast(`${a.icon} Başarım Açıldı: ${a.title}!`, 'gold');
      }
    }
  }

  private buildColliders(): { x: number; z: number; r: number }[] {
    const list: { x: number; z: number; r: number }[] = [
      { x: MOUNTAIN_POS.x, z: MOUNTAIN_POS.z, r: this.world.currentMountainRadius + 0.15 },
      { x: ANVIL_POS.x, z: ANVIL_POS.z, r: ANVIL_RADIUS },
      { x: STALL_POS.x, z: STALL_POS.z, r: STALL_RADIUS },
    ];
    for (const u of this.automations.units) {
      const def = getAutoDef(u.data.type);
      list.push({ x: u.data.x, z: u.data.z, r: def.footprintRadius - 0.15 });
    }
    return list;
  }

  private computeContextPrompt(): { main: string; sub: string } {
    const nearUnit = this.getNearestUnit();
    if (nearUnit) {
      const def = getAutoDef(nearUnit.data.type);
      const fill = `${formatTR(nearUnit.data.hopperCount)} / ${formatTR(def.hopperCapacity)}`;
      if (def.isApprentice) {
        return {
          main: `${def.name} (${fill})`,
          sub: nearUnit.data.hopperCount > 0 ? 'Çırak fındıkları kırıyor' : 'Çırak dağdan fındık getiriyor...',
        };
      }
      const workerHint = nearUnit.data.hasWorker
        ? 'İşçi Aktif'
        : `[H] İşçi Tut (${formatMoney(def.workerCost)})`;
      return {
        main: `${def.name} • Depo: ${fill}`,
        sub: `[F] Fındık Doldur (${formatTR(this.state.rawInSack)}) • ${workerHint}`,
      };
    }

    if (this.isNearStall()) {
      const total = this.state.kernelsInSack + this.state.kernelsInWarehouse;
      return {
        main: 'Kırmızı Tezgâh • Fındık Tüccarı',
        sub: total > 0 ? `[Sol Tık / E] ${formatTR(total)} Fındık İçini Sat` : 'Satılacak fındık içi yok',
      };
    }

    if (this.isNearAnvil()) {
      const tool = getToolDef(this.state.equippedTool);
      return {
        main: `Kütük Örs • Çuval: ${formatTR(this.state.rawInSack)}`,
        sub:
          this.state.rawInSack > 0
            ? `[Sol Tık / E] ${tool.shortName} ile Kır!`
            : 'Önce Fındık Dağı\'ndan çuvalı doldur',
      };
    }

    if (this.isNearMountain()) {
      const tool = getToolDef(this.state.equippedTool);
      return {
        main: `Fındık Dağı (${formatTR(this.state.mountainRemaining)} kaldı)`,
        sub: tool.directMountain
          ? `[Sol Tık / E] ${tool.shortName} ile Doğrudan Kır • [F] Çuvala Doldur`
          : `[Sol Tık / E / F] Çuvala Kabuklu Fındık Doldur`,
      };
    }

    return { main: '', sub: '' };
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;

    if (this.swingCooldown > 0) this.swingCooldown -= dt;
    if (this.moraleTimer > 0) this.moraleTimer -= dt;

    const moraleMult = this.moraleTimer > 0 ? 1.15 : 1.0;
    const machMult = MACHINE_SPEED_MULTIPLIERS[this.state.machineSpeedLevel] ?? 1.0;
    const workMult = WORKER_SPEED_MULTIPLIERS[this.state.workerSpeedLevel] ?? 1.0;

    if (this.mode === 'portal') {
      // Smooth scenic orbit showcasing the giant 1-billion Hazelnut Mountain & yard
      const ang = this.elapsed * 0.14;
      this.camera.position.set(Math.sin(ang) * 16.5, 6.2 + Math.sin(this.elapsed * 0.4) * 0.5, -6.0 + Math.cos(ang) * 17.5);
      this.camera.lookAt(0, 2.0, -10.5);
    } else if (this.mode === 'play') {
      this.state.playTimeSec += dt;
      this.controls.update(dt, this.buildColliders(), YARD_BOUND_RADIUS);

      // Periodic directional "Haydin yöğmiyiciler!" shout from Çavuş Dayı behind player
      this.nextShoutTimer -= dt;
      if (this.nextShoutTimer <= 0 && this.state.settings.voiceEnabled) {
        this.triggerForemanShout(false);
      }

      // Holdable primary action for scooping & continuous direct-cracking tools
      const tool = getToolDef(this.state.equippedTool);
      if (this.controls.primaryHeld && !this.automations.placingType) {
        if (this.isNearMountain()) {
          if (tool.directMountain) {
            this.continuousAccum += tool.ratePerSec * moraleMult * dt;
            const whole = Math.floor(this.continuousAccum);
            if (whole > 0) {
              const cracked = this.takeFromMountain(whole);
              this.continuousAccum -= whole;
              if (cracked > 0) {
                this.state.totalCracked += cracked;
                this.state.kernelsInWarehouse += cracked;
                this.state.warehouseWeightedValue += cracked * 1.0;
                this.recentCrackedWindow += cracked;
                this.viewModel.triggerContinuousPulse();
                this.world.triggerMountainShake();
                this.sound.playPowerTick(tool.id === 'plazma_kirici' ? 1.8 : 1.0);
                if (Math.random() < 0.35) {
                  this.world.spawnCrackBurst(
                    new THREE.Vector3(
                      MOUNTAIN_POS.x + (Math.random() - 0.5) * 2.5,
                      1.6,
                      MOUNTAIN_POS.z + this.world.currentMountainRadius * 0.72
                    ),
                    4
                  );
                }
                this.checkAchievements();
              }
            }
          } else {
            this.scoopTimer -= dt;
            if (this.scoopTimer <= 0) {
              this.scoopTimer = 0.28;
              this.scoopRawFromMountain(Math.max(1, Math.ceil(SACK_CAPACITIES[this.state.sackLevel] / 12)));
            }
          }
        } else if (this.isNearAnvil() && this.state.rawInSack > 0) {
          if (tool.isContinuous) {
            this.continuousAccum += tool.ratePerSec * moraleMult * dt;
            const whole = Math.floor(this.continuousAccum);
            if (whole > 0) {
              const cracked = Math.min(whole, this.state.rawInSack);
              this.continuousAccum -= whole;
              if (cracked > 0) {
                this.state.rawInSack -= cracked;
                this.state.kernelsInSack += cracked;
                this.state.totalCracked += cracked;
                this.recentCrackedWindow += cracked;
                this.viewModel.triggerContinuousPulse();
                this.sound.playPowerTick(1.2);
                if (Math.random() < 0.4) {
                  this.world.spawnCrackBurst(new THREE.Vector3(ANVIL_POS.x, 1.0, ANVIL_POS.z), 6);
                }
                this.checkAchievements();
              }
            }
          } else if (this.swingCooldown <= 0) {
            this.handlePrimaryTrigger();
          }
        }
      }

      if (this.automations.placingType) {
        this.automations.updateGhost(this.camera);
      }

      const cap = SACK_CAPACITIES[this.state.sackLevel] ?? 25;
      const used = this.state.rawInSack + this.state.kernelsInSack;
      this.viewModel.update(dt, this.elapsed, this.controls.currentSpeed, used / Math.max(1, cap), used > 0);
    }

    // Always run automations & workers smoothly
    this.automations.update(
      dt,
      this.elapsed,
      moraleMult,
      machMult,
      workMult,
      (amt) => this.takeFromMountain(amt),
      (cracked, valueBonus) => {
        this.state.totalCracked += cracked;
        this.state.kernelsInWarehouse += cracked;
        this.state.warehouseWeightedValue += cracked * valueBonus;
        this.recentCrackedWindow += cracked;
        this.checkAchievements();
      }
    );

    // Auto-sell truck sells warehouse kernels every second
    if (this.state.autoSellUnlocked && this.state.kernelsInWarehouse > 0) {
      this.autoSellTimer += dt;
      if (this.autoSellTimer >= 1.0) {
        this.autoSellTimer = 0;
        const qMult = QUALITY_MULTIPLIERS[this.state.qualityLevel] ?? 1.0;
        const earned = Math.round(this.state.warehouseWeightedValue * qMult);
        this.state.kernelsInWarehouse = 0;
        this.state.warehouseWeightedValue = 0;
        this.state.money += earned;
        this.state.totalEarned += earned;
        this.checkAchievements();
      }
    }

    // Rate tracking
    this.rateTimer += dt;
    if (this.rateTimer >= 1.0) {
      this.rateDisplay = this.recentCrackedWindow / this.rateTimer;
      this.recentCrackedWindow = 0;
      this.rateTimer = 0;
    }

    // World & audio updates
    this.world.updateMountainScale(this.state.mountainRemaining);
    this.world.updateAnvilNuts(this.state.rawInSack);
    this.world.update(dt, this.elapsed);
    this.sound.updateListener(this.camera, this.automations.getForemanPosition());
    this.ui.tickBubble(dt);

    // Context prompt & HUD update
    const ctx = this.computeContextPrompt();
    const placingName = this.automations.placingType ? getAutoDef(this.automations.placingType).name : '';
    this.ui.updateHUD(
      this.state,
      this.rateDisplay,
      this.moraleTimer,
      ctx.main,
      ctx.sub,
      this.automations.placingType !== null,
      placingName
    );

    // Autosave every 5s
    this.saveTimer += dt;
    if (this.saveTimer >= 5.0) {
      this.saveTimer = 0;
      this.save();
    }

    this.renderer.render(this.scene, this.camera);
  };

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  private save(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore quota errors
    }
  }

  private loadSave(): GameState {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw) as Partial<GameState>;
      const def = createDefaultState();
      return {
        ...def,
        ...parsed,
        settings: { ...def.settings, ...(parsed.settings ?? {}) },
        placedUnits: Array.isArray(parsed.placedUnits) ? parsed.placedUnits : [],
        ownedTools: Array.isArray(parsed.ownedTools) && parsed.ownedTools.length ? parsed.ownedTools : ['tokmak'],
        unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      };
    } catch {
      return createDefaultState();
    }
  }

  private exposeDebugReadOnly(): void {
    (window as unknown as { __gameState: () => object }).__gameState = () => ({
      mode: this.mode,
      mountainRemaining: this.state.mountainRemaining,
      totalCracked: this.state.totalCracked,
      rawInSack: this.state.rawInSack,
      kernelsInSack: this.state.kernelsInSack,
      money: this.state.money,
      equippedTool: this.state.equippedTool,
      placedCount: this.state.placedUnits.length,
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new FindikDagiGame();
});
