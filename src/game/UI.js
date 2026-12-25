import {
  TOTAL_NUTS,
  TOOLS,
  BAG_TIERS,
  MACHINE_TYPES,
  MACHINE_ORDER,
  UPGRADES,
  formatNum,
  formatCompact,
  getMachineCost,
  getWorkerCost,
  getKernelPrice,
  getMachineRateMultiplier
} from './Economy.js';

export class GameUI {
  constructor(state, audio, callbacks) {
    this.state = state;
    this.audio = audio;
    this.cb = callbacks;
    this.activeTab = 'tools';
    this.shoutTimeout = null;
    this.isRecording = false;
    this.lastShopAffordKey = '';

    this.el = {
      landing: document.getElementById('landing-overlay'),
      landingSaveInfo: document.getElementById('landing-save-info'),
      btnStart: document.getElementById('btn-start'),
      btnNewGame: document.getElementById('btn-new-game'),
      btnLandingSound: document.getElementById('btn-landing-sound'),

      hud: document.getElementById('hud'),
      money: document.getElementById('hud-money'),
      bag: document.getElementById('hud-bag'),
      kernels: document.getElementById('hud-kernels'),
      cps: document.getElementById('hud-cps'),
      progressFill: document.getElementById('hud-progress-fill'),
      remaining: document.getElementById('hud-remaining'),
      percent: document.getElementById('hud-percent'),

      btnShop: document.getElementById('btn-shop'),
      shopBadge: document.getElementById('shop-badge'),
      btnSettings: document.getElementById('btn-settings'),
      btnMute: document.getElementById('btn-mute'),

      onboardingPill: document.getElementById('onboarding-pill'),
      onboardingText: document.getElementById('onboarding-text'),
      shoutBanner: document.getElementById('shout-banner'),
      shoutText: document.getElementById('shout-banner-text'),
      toastBox: document.getElementById('toast-box'),

      placementBanner: document.getElementById('placement-banner'),
      placementTitle: document.getElementById('placement-title'),
      btnPlRotate: document.getElementById('btn-pl-rotate'),
      btnPlPlace: document.getElementById('btn-pl-place'),
      btnPlCancel: document.getElementById('btn-pl-cancel'),

      interactCard: document.getElementById('interact-card'),
      interactTitle: document.getElementById('interact-title'),
      interactPrimary: document.getElementById('btn-interact-primary'),
      interactPrimaryLabel: document.getElementById('interact-primary-label'),
      interactHire: document.getElementById('btn-interact-hire'),
      interactHireLabel: document.getElementById('interact-hire-label'),
      interactSub: document.getElementById('interact-sub'),

      floatLayer: document.getElementById('float-layer'),
      hotbar: document.getElementById('hotbar'),

      mobAct: document.getElementById('btn-mobile-act'),
      mobHire: document.getElementById('btn-mobile-hire'),
      mobRotate: document.getElementById('btn-mobile-rotate'),
      mobCancel: document.getElementById('btn-mobile-cancel'),
      joyZone: document.getElementById('touch-move-zone'),
      joyBase: document.getElementById('joystick-base'),
      joyThumb: document.getElementById('joystick-thumb'),
      lookZone: document.getElementById('touch-look-zone'),

      shopModal: document.getElementById('shop-modal'),
      shopMoney: document.getElementById('shop-money'),
      shopClose: document.getElementById('btn-shop-close'),
      shopContent: document.getElementById('shop-content'),

      settingsModal: document.getElementById('settings-modal'),
      settingsClose: document.getElementById('btn-settings-close'),
      volMaster: document.getElementById('vol-master'),
      volSfx: document.getElementById('vol-sfx'),
      volVoice: document.getElementById('vol-voice'),
      toggleShout: document.getElementById('toggle-shout'),
      customVoiceStatus: document.getElementById('custom-voice-status'),
      btnRecVoice: document.getElementById('btn-rec-voice'),
      inputVoiceFile: document.getElementById('input-voice-file'),
      btnTestVoice: document.getElementById('btn-test-voice'),
      btnClearVoice: document.getElementById('btn-clear-voice'),
      btnExportSave: document.getElementById('btn-export-save'),
      btnImportSave: document.getElementById('btn-import-save'),
      btnResetSave: document.getElementById('btn-reset-save'),

      victoryModal: document.getElementById('victory-modal'),
      victoryStats: document.getElementById('victory-stats'),
      btnVictoryRoam: document.getElementById('btn-victory-roam'),
      btnVictoryNew: document.getElementById('btn-victory-new')
    };

    this._bindEvents();
    this.syncSettingsControls();
    this.renderHotbar();
  }

  _bindEvents() {
    this.el.btnStart.addEventListener('click', () => this.cb.onStart());
    this.el.btnNewGame.addEventListener('click', () => this.cb.onNewGame());
    this.el.btnLandingSound.addEventListener('click', () => this._toggleMute());
    this.el.btnMute.addEventListener('click', () => this._toggleMute());

    this.el.btnShop.addEventListener('click', () => this.toggleShop());
    this.el.shopClose.addEventListener('click', () => this.closeModals());
    this.el.btnSettings.addEventListener('click', () => this.openSettings());
    this.el.settingsClose.addEventListener('click', () => this.closeModals());

    this.el.shopModal.addEventListener('click', (e) => {
      if (e.target === this.el.shopModal) this.closeModals();
    });
    this.el.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.el.settingsModal) this.closeModals();
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.activeTab = btn.dataset.tab;
        this.renderShop();
      });
    });

    this.el.btnPlRotate.addEventListener('click', () => this.cb.onRotateGhost());
    this.el.btnPlPlace.addEventListener('click', () => this.cb.onConfirmPlace());
    this.el.btnPlCancel.addEventListener('click', () => this.cb.onCancelGhost());

    this.el.interactPrimary.addEventListener('click', () => this.cb.onInteractOnce());
    this.el.interactHire.addEventListener('click', () => this.cb.onHireTarget());

    // Mobile action hold button
    this.el.mobAct.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.cb.onSetActionHeld(true);
      this.cb.onInteractOnce();
    }, { passive: false });
    this.el.mobAct.addEventListener('touchend', () => this.cb.onSetActionHeld(false));
    this.el.mobAct.addEventListener('touchcancel', () => this.cb.onSetActionHeld(false));
    this.el.mobAct.addEventListener('mousedown', () => {
      this.cb.onSetActionHeld(true);
      this.cb.onInteractOnce();
    });
    window.addEventListener('mouseup', () => this.cb.onSetActionHeld(false));

    this.el.mobHire.addEventListener('click', () => this.cb.onHireTarget());
    this.el.mobRotate.addEventListener('click', () => this.cb.onRotateGhost());
    this.el.mobCancel.addEventListener('click', () => this.cb.onCancelGhost());

    // Virtual joystick (left half)
    let joyId = null;
    let joyOrigin = { x: 0, y: 0 };
    const maxR = 42;
    this.el.joyZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      joyId = t.identifier;
      const rect = this.el.joyBase.getBoundingClientRect();
      joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }, { passive: true });
    this.el.joyZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== joyId) continue;
        let dx = t.clientX - joyOrigin.x;
        let dy = t.clientY - joyOrigin.y;
        const d = Math.hypot(dx, dy);
        if (d > maxR) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
        this.el.joyThumb.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        this.cb.onJoystick(dx / maxR, -dy / maxR);
      }
    }, { passive: true });
    const resetJoy = () => {
      joyId = null;
      this.el.joyThumb.style.transform = 'translate(-50%, -50%)';
      this.cb.onJoystick(0, 0);
    };
    this.el.joyZone.addEventListener('touchend', resetJoy);
    this.el.joyZone.addEventListener('touchcancel', resetJoy);

    // Touch look (right half)
    let lookId = null;
    let lookLast = { x: 0, y: 0 };
    this.el.lookZone.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      lookId = t.identifier;
      lookLast = { x: t.clientX, y: t.clientY };
    }, { passive: true });
    this.el.lookZone.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== lookId) continue;
        this.cb.onLookDelta(t.clientX - lookLast.x, t.clientY - lookLast.y);
        lookLast = { x: t.clientX, y: t.clientY };
      }
    }, { passive: true });
    this.el.lookZone.addEventListener('touchend', () => { lookId = null; });
    this.el.lookZone.addEventListener('touchcancel', () => { lookId = null; });

    // Settings Controls
    document.querySelectorAll('#quality-row .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const q = btn.dataset.quality;
        this.state.settings.quality = q;
        this.syncSettingsControls();
        this.cb.onQualityChange(q);
      });
    });

    const onVol = () => {
      this.state.settings.masterVol = parseFloat(this.el.volMaster.value);
      this.state.settings.sfxVol = parseFloat(this.el.volSfx.value);
      this.state.settings.voiceVol = parseFloat(this.el.volVoice.value);
      this.audio.applyVolumes();
      this._updateMuteIcons();
    };
    this.el.volMaster.addEventListener('input', onVol);
    this.el.volSfx.addEventListener('input', onVol);
    this.el.volVoice.addEventListener('input', onVol);

    this.el.toggleShout.addEventListener('change', () => {
      this.state.settings.shoutEnabled = this.el.toggleShout.checked;
    });

    this.el.btnTestVoice.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.triggerShout(true);
    });

    this.el.inputVoiceFile.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const ok = await this.audio.setCustomAudioFile(file);
      this.showToast(ok ? 'Özel ses kaydedildi!' : 'Ses dosyası okunamadı.');
      this.syncSettingsControls();
    });

    this.el.btnRecVoice.addEventListener('click', async () => {
      if (!this.isRecording) {
        try {
          await this.audio.startMicRecording();
          this.isRecording = true;
          this.el.btnRecVoice.textContent = '⏹️ Kaydı Bitir';
          this.el.btnRecVoice.classList.add('danger');
          this.el.customVoiceStatus.textContent = 'Kayıt yapılıyor... “Haydin yöğmiyiciler!” de!';
        } catch (err) {
          this.showToast('Mikrofon izni alınamadı.');
        }
      } else {
        const ok = await this.audio.stopMicRecording();
        this.isRecording = false;
        this.el.btnRecVoice.textContent = '🎙️ Sesini Kaydet';
        this.el.btnRecVoice.classList.remove('danger');
        this.showToast(ok ? 'Ses kaydın oyuna eklendi!' : 'Ses kaydı işlenemedi.');
        this.syncSettingsControls();
      }
    });

    this.el.btnClearVoice.addEventListener('click', async () => {
      await this.audio.clearCustomAudio();
      this.showToast('Varsayılan Türkçe sese dönüldü.');
      this.syncSettingsControls();
    });

    this.el.btnExportSave.addEventListener('click', () => this.cb.onExportSave());
    this.el.btnImportSave.addEventListener('click', () => this.cb.onImportSave());
    this.el.btnResetSave.addEventListener('click', () => this.cb.onResetSave());

    this.el.btnVictoryRoam.addEventListener('click', () => {
      this.el.victoryModal.classList.add('hidden');
      this.cb.onModalState(false);
    });
    this.el.btnVictoryNew.addEventListener('click', () => {
      this.el.victoryModal.classList.add('hidden');
      this.cb.onNewGame();
    });
  }

  _toggleMute() {
    if (this.state.settings.masterVol > 0.01) {
      this._prevVol = this.state.settings.masterVol;
      this.state.settings.masterVol = 0;
    } else {
      this.state.settings.masterVol = this._prevVol || 0.85;
    }
    this.audio.applyVolumes();
    this.syncSettingsControls();
  }

  _updateMuteIcons() {
    const muted = (this.state.settings.masterVol ?? 0.85) <= 0.01;
    this.el.btnMute.textContent = muted ? '🔇' : '🔊';
    this.el.btnLandingSound.textContent = muted ? '🔇 Ses Kapalı' : '🔊 Ses Açık';
  }

  showLanding(hasSave) {
    this.el.landing.classList.remove('hidden');
    this.el.hud.classList.add('hidden');
    if (hasSave) {
      this.el.btnStart.textContent = 'DEVAM ET';
      this.el.btnNewGame.classList.remove('hidden');
      this.el.landingSaveInfo.classList.remove('hidden');
      this.el.landingSaveInfo.textContent = `Kayıtlı ilerleme: ${formatNum(this.state.totalCracked)} fındık kırıldı • ${formatCompact(this.state.money)} ₺`;
    } else {
      this.el.btnStart.textContent = 'OYUNA BAŞLA';
      this.el.btnNewGame.classList.add('hidden');
      this.el.landingSaveInfo.classList.add('hidden');
    }
  }

  hideLanding() {
    this.el.landing.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
  }

  isAnyModalOpen() {
    return !this.el.shopModal.classList.contains('hidden')
      || !this.el.settingsModal.classList.contains('hidden')
      || !this.el.victoryModal.classList.contains('hidden');
  }

  toggleShop() {
    if (!this.el.shopModal.classList.contains('hidden')) {
      this.closeModals();
    } else {
      this.el.settingsModal.classList.add('hidden');
      this.el.shopModal.classList.remove('hidden');
      if (document.pointerLockElement) document.exitPointerLock?.();
      this.renderShop();
      this.cb.onModalState(true);
    }
  }

  openSettings() {
    this.el.shopModal.classList.add('hidden');
    this.el.settingsModal.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.syncSettingsControls();
    this.cb.onModalState(true);
  }

  closeModals() {
    this.el.shopModal.classList.add('hidden');
    this.el.settingsModal.classList.add('hidden');
    this.cb.onModalState(false);
  }

  syncSettingsControls() {
    const s = this.state.settings;
    document.querySelectorAll('#quality-row .seg-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.quality === s.quality);
    });
    this.el.volMaster.value = s.masterVol;
    this.el.volSfx.value = s.sfxVol;
    this.el.volVoice.value = s.voiceVol;
    this.el.toggleShout.checked = s.shoutEnabled !== false;
    this.el.customVoiceStatus.textContent = this.audio.hasCustomShout
      ? 'Özel ses kaydın aktif! (“Haydin yöğmiyiciler!”)'
      : 'Varsayılan Türkçe ses aktif.';
    this._updateMuteIcons();
  }

  showShout(text) {
    this.el.shoutText.textContent = `“${text}”`;
    this.el.shoutBanner.classList.remove('hidden');
    clearTimeout(this.shoutTimeout);
    this.shoutTimeout = setTimeout(() => {
      this.el.shoutBanner.classList.add('hidden');
    }, 3400);
  }

  showToast(text) {
    const d = document.createElement('div');
    d.className = 'toast-item';
    d.textContent = text;
    this.el.toastBox.appendChild(d);
    setTimeout(() => d.remove(), 3400);
  }

  spawnFloatPop(text, color = '#ffd86f') {
    const d = document.createElement('div');
    d.className = 'float-pop';
    d.textContent = text;
    d.style.color = color;
    d.style.marginLeft = `${(Math.random() - 0.5) * 44}px`;
    this.el.floatLayer.appendChild(d);
    setTimeout(() => d.remove(), 950);
  }

  renderHotbar() {
    this.el.hotbar.innerHTML = '';
    TOOLS.forEach((tool, idx) => {
      const owned = this.state.ownedTools.includes(tool.id);
      const active = this.state.activeTool === tool.id;
      const btn = document.createElement('button');
      btn.className = `hot-slot${active ? ' active' : ''}${owned ? '' : ' locked'}`;
      btn.innerHTML = `<span>${idx + 1}</span><span>${tool.name.split(' ')[0]}</span>`;
      btn.title = tool.name;
      btn.addEventListener('click', () => {
        if (owned) this.cb.onSelectTool(tool.id);
      });
      this.el.hotbar.appendChild(btn);
    });
  }

  renderShop() {
    this.el.shopMoney.textContent = `${formatNum(this.state.money)} ₺`;
    const box = this.el.shopContent;
    box.innerHTML = '';

    if (this.activeTab === 'tools') {
      // Bag upgrade first
      const curBag = BAG_TIERS[this.state.bagLevel];
      const nextBag = BAG_TIERS[this.state.bagLevel + 1];
      const bagCard = document.createElement('div');
      bagCard.className = 'shop-item';
      if (nextBag) {
        bagCard.innerHTML = `
          <div class="si-info">
            <h4>🧺 Çuval: ${curBag.name} → ${nextBag.name}</h4>
            <p>Daha fazla fındık taşı ve makineleri tek seferde doldur.</p>
            <div class="si-stats">Kapasite: ${formatNum(curBag.capacity)} → ${formatNum(nextBag.capacity)} • Toplama: ${formatNum(nextBag.scoopRate)}/sn</div>
          </div>
          <div class="si-actions">
            <button class="btn-buy" ${this.state.money < nextBag.cost ? 'disabled' : ''}>${formatNum(nextBag.cost)} ₺</button>
          </div>
        `;
        bagCard.querySelector('.btn-buy').addEventListener('click', () => this.cb.onBuyBag());
      } else {
        bagCard.innerHTML = `
          <div class="si-info"><h4>🧺 ${curBag.name} (En Üst Seviye)</h4><p>Maksimum kapasite: ${formatNum(curBag.capacity)} fındık.</p></div>
          <div class="si-actions"><button class="btn-buy owned" disabled>MAKS</button></div>
        `;
      }
      box.appendChild(bagCard);

      // Tools
      for (const tool of TOOLS) {
        const owned = this.state.ownedTools.includes(tool.id);
        const equipped = this.state.activeTool === tool.id;
        const card = document.createElement('div');
        card.className = 'shop-item';
        card.innerHTML = `
          <div class="si-info">
            <h4>🔨 ${tool.name}</h4>
            <p>${tool.desc}</p>
            <div class="si-stats">Güç: ${formatNum(tool.power)} fındık / vuruş ${tool.directMountain ? '• Dağı Doğrudan Kırar!' : '• Örste Kırar'}</div>
          </div>
          <div class="si-actions">
            <button class="btn-buy ${owned ? 'owned' : ''}" ${!owned && this.state.money < tool.cost ? 'disabled' : ''}>
              ${equipped ? 'ELİNDE' : owned ? 'KUŞAN' : `${formatNum(tool.cost)} ₺`}
            </button>
          </div>
        `;
        card.querySelector('.btn-buy').addEventListener('click', () => {
          if (owned) this.cb.onSelectTool(tool.id);
          else this.cb.onBuyTool(tool.id);
        });
        box.appendChild(card);
      }
    } else if (this.activeTab === 'machines') {
      const rateMult = getMachineRateMultiplier(this.state.upgrades);
      for (const typeId of MACHINE_ORDER) {
        const spec = MACHINE_TYPES[typeId];
        const ownedCount = this.state.machines.filter(m => m.type === typeId).length;
        const cost = getMachineCost(typeId, ownedCount);
        const card = document.createElement('div');
        card.className = 'shop-item';
        card.innerHTML = `
          <div class="si-info">
            <h4>${typeId === 'apprentice' ? '👷' : '🏭'} ${spec.name} <span style="color:#f0b942">(${ownedCount})</span></h4>
            <p>${spec.desc}</p>
            <div class="si-stats">Hız: ${formatCompact(spec.crackRate * rateMult)}/sn • ${typeId === 'apprentice' ? 'Kendi fındığını taşır' : `Depo: ${formatCompact(spec.hopperMax)} • İşçi: ${spec.maxWorkers} ad.`}</div>
          </div>
          <div class="si-actions">
            <button class="btn-buy" ${this.state.money < cost ? 'disabled' : ''}>Al & Yerleştir (${formatNum(cost)} ₺)</button>
          </div>
        `;
        card.querySelector('.btn-buy').addEventListener('click', () => {
          this.closeModals();
          this.cb.onStartPlaceMachine(typeId);
        });
        box.appendChild(card);
      }
    } else if (this.activeTab === 'fleet') {
      if (!this.state.machines.length) {
        box.innerHTML = '<div class="empty-note">Henüz yerleştirdiğin çırak ya da makine yok. “Makineler & Çırak” sekmesinden alıp avluda istediğin yere koy!</div>';
        return;
      }
      for (const m of this.state.machines) {
        const spec = MACHINE_TYPES[m.type];
        const isApp = m.type === 'apprentice';
        const curRaw = isApp ? m.tableRaw : m.hopperRaw;
        const maxRaw = isApp ? spec.tableMax : spec.hopperMax;
        const canHire = !isApp && (m.workerCount || 0) < spec.maxWorkers;
        const wCost = canHire ? getWorkerCost(m.type, m.workerCount || 0) : 0;

        const card = document.createElement('div');
        card.className = 'shop-item';
        card.innerHTML = `
          <div class="si-info">
            <h4>${spec.shortName} #${m.id}</h4>
            <p>${isApp ? 'Dağdan masasına kendisi taşıyor' : (curRaw > 0 ? 'Çalışıyor' : 'BOŞ! Fındık doldur ya da işçi tut.')}</p>
            <div class="si-stats">Depo: ${formatCompact(curRaw)} / ${formatCompact(maxRaw)} • Kırılan: ${formatCompact(m.totalCracked || 0)} ${isApp ? '' : `• İşçi: ${m.workerCount || 0}/${spec.maxWorkers}`}</div>
          </div>
          <div class="si-actions">
            ${canHire ? `<button class="btn-buy hire-btn" ${this.state.money < wCost ? 'disabled' : ''}>İşçi Tut (${formatNum(wCost)} ₺)</button>` : ''}
            <button class="btn-mini danger del-btn">Kaldır (+%70)</button>
          </div>
        `;
        const hBtn = card.querySelector('.hire-btn');
        if (hBtn) hBtn.addEventListener('click', () => this.cb.onHireWorker(m.id));
        card.querySelector('.del-btn').addEventListener('click', () => this.cb.onRemoveMachine(m.id));
        box.appendChild(card);
      }
    } else if (this.activeTab === 'upgrades') {
      for (const up of UPGRADES) {
        const owned = Boolean(this.state.upgrades[up.id]);
        const card = document.createElement('div');
        card.className = 'shop-item';
        card.innerHTML = `
          <div class="si-info">
            <h4>⚡ ${up.name}</h4>
            <p>${up.desc}</p>
          </div>
          <div class="si-actions">
            <button class="btn-buy ${owned ? 'owned' : ''}" ${owned || this.state.money < up.cost ? 'disabled' : ''}>
              ${owned ? 'ALINDI' : `${formatNum(up.cost)} ₺`}
            </button>
          </div>
        `;
        card.querySelector('.btn-buy').addEventListener('click', () => this.cb.onBuyUpgrade(up.id));
        box.appendChild(card);
      }
    }
  }

  updateHUD(cps, target, placingType, ghostValid) {
    const bagCap = BAG_TIERS[this.state.bagLevel].capacity;
    this.el.money.textContent = formatCompact(this.state.money);
    this.el.bag.textContent = `${formatCompact(this.state.bagRaw)} / ${formatCompact(bagCap)}`;
    this.el.kernels.textContent = formatCompact(this.state.kernels);

    const pct = (this.state.totalCracked / TOTAL_NUTS) * 100;
    this.el.progressFill.style.width = `${Math.min(100, Math.max(0.2 * (this.state.totalCracked > 0 ? 1 : 0), pct))}%`;
    this.el.remaining.textContent = formatNum(this.state.mountainRemaining);
    this.el.percent.textContent = `%${pct.toFixed(pct < 1 ? 4 : 2).replace('.', ',')}`;
    this.el.cps.textContent = `${formatCompact(cps)}/sn`;

    // Onboarding guidance
    if (this.state.onboardingDone) {
      this.el.onboardingPill.classList.add('hidden');
    } else {
      this.el.onboardingPill.classList.remove('hidden');
      const isMob = window.innerWidth <= 720 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      const actKey = isMob ? '<strong>yuvarlak tuş</strong>' : '<strong>E</strong>';
      const steps = [
        `1. Fındık dağına yaklaş ve ${actKey} ile çuvalını doldur.`,
        `2. <strong>Kütük Örs</strong>’e git ve ${actKey} ile fındıkları kır.`,
        `3. <strong>Kırmızı Satış Tezgâhı</strong>’na git ve ${actKey} ile sat.`,
        isMob
          ? '4. <strong>Dükkân</strong>’ı açıp ilk çırak veya makineni kur!'
          : '4. <strong>B</strong> ile Dükkân’ı açıp ilk çırak veya makineni kur!'
      ];
      this.el.onboardingText.innerHTML = steps[Math.min(3, this.state.onboardingStep || 0)];
    }

    // Shop affordable notification dot
    const canBuyBag = BAG_TIERS[this.state.bagLevel + 1] && this.state.money >= BAG_TIERS[this.state.bagLevel + 1].cost;
    const canBuyTool = TOOLS.some(t => !this.state.ownedTools.includes(t.id) && this.state.money >= t.cost);
    const canBuyMach = MACHINE_ORDER.some(id => {
      const cnt = this.state.machines.filter(m => m.type === id).length;
      return this.state.money >= getMachineCost(id, cnt);
    });
    this.el.shopBadge.classList.toggle('hidden', !(canBuyBag || canBuyTool || canBuyMach));

    // Placement mode banner
    if (placingType) {
      const spec = MACHINE_TYPES[placingType];
      this.el.placementBanner.classList.remove('hidden');
      this.el.placementTitle.textContent = `${spec.name} — ${ghostValid ? 'Yerleştirilebilir ✓' : 'Engel Var ✕'}`;
      this.el.interactCard.classList.add('hidden');
      this.el.mobAct.textContent = 'KOY';
      this.el.mobRotate.classList.remove('hidden');
      this.el.mobCancel.classList.remove('hidden');
      this.el.mobHire.classList.add('hidden');
      return;
    } else {
      this.el.placementBanner.classList.add('hidden');
      this.el.mobRotate.classList.add('hidden');
      this.el.mobCancel.classList.add('hidden');
    }

    // Context Interaction Card
    if (!target) {
      this.el.interactCard.classList.add('hidden');
      this.el.mobHire.classList.add('hidden');
      this.el.mobAct.textContent = 'ÇALIŞ';
      return;
    }

    this.el.interactCard.classList.remove('hidden');
    this.el.interactHire.classList.add('hidden');
    this.el.mobHire.classList.add('hidden');

    if (target.kind === 'mountain') {
      const activeTool = TOOLS.find(t => t.id === this.state.activeTool);
      this.el.interactTitle.textContent = 'Fındık Dağı';
      if (activeTool?.directMountain) {
        this.el.interactPrimaryLabel.textContent = `Doğrudan Kır (${formatCompact(activeTool.power)})`;
        this.el.mobAct.textContent = 'KIR';
      } else {
        this.el.interactPrimaryLabel.textContent = 'Çuvalı Doldur';
        this.el.mobAct.textContent = 'TOPLA';
      }
      this.el.interactSub.textContent = `Kalan: ${formatNum(this.state.mountainRemaining)} fındık`;
    } else if (target.kind === 'anvil') {
      this.el.interactTitle.textContent = 'Kütük Örs';
      this.el.interactPrimaryLabel.textContent = 'Fındık Kır';
      this.el.interactSub.textContent = `Çuvalda: ${formatCompact(this.state.bagRaw)} kabuklu`;
      this.el.mobAct.textContent = 'KIR';
    } else if (target.kind === 'stall') {
      const p = getKernelPrice(this.state.upgrades, this.state.machines);
      const bonus = this.state.upgrades.auto_merchant ? 1.1 : 1.0;
      const val = Math.floor(this.state.kernels * p * bonus);
      this.el.interactTitle.textContent = 'Kırmızı Satış Tezgâhı';
      this.el.interactPrimaryLabel.textContent = this.state.kernels > 0 ? `Sat (+${formatCompact(val)} ₺)` : 'Sat (İç Yok)';
      this.el.interactSub.textContent = `İç: ${formatCompact(this.state.kernels)} • Fiyat: ${p.toFixed(1).replace('.', ',')} ₺`;
      this.el.mobAct.textContent = 'SAT';
    } else if (target.kind === 'machine') {
      const m = target.machine;
      const spec = MACHINE_TYPES[m.type];
      this.el.interactTitle.textContent = `${spec.shortName} #${m.id}`;
      if (m.type === 'apprentice') {
        this.el.interactPrimaryLabel.textContent = 'Çırak Masası (Otomatik)';
        this.el.interactSub.textContent = `Masada: ${m.tableRaw}/${spec.tableMax} fındık`;
        this.el.mobAct.textContent = 'BAK';
      } else {
        this.el.interactPrimaryLabel.textContent = `Doldur (${formatCompact(m.hopperRaw)}/${formatCompact(spec.hopperMax)})`;
        this.el.interactSub.textContent = m.hopperRaw > 0 ? `Çalışıyor • İşçi: ${m.workerCount || 0}/${spec.maxWorkers}` : 'BOŞ! Çuvalından fındık doldur ya da işçi tut.';
        this.el.mobAct.textContent = 'DOLDUR';
        if ((m.workerCount || 0) < spec.maxWorkers) {
          const wCost = getWorkerCost(m.type, m.workerCount || 0);
          this.el.interactHire.classList.remove('hidden');
          this.el.interactHireLabel.textContent = `İşçi Tut (${formatCompact(wCost)} ₺)`;
          this.el.mobHire.classList.remove('hidden');
          this.el.mobHire.textContent = `👷 ${formatCompact(wCost)}₺`;
        }
      }
    }
  }

  showVictory() {
    const mins = Math.max(1, Math.round(this.state.playTimeSec / 60));
    this.el.victoryStats.innerHTML = `
      <strong>1.000.000.000</strong> fındığın tamamı kırıldı!<br/>
      Toplam Kazanç: <strong>${formatNum(this.state.totalEarned)} ₺</strong><br/>
      Toplam Süre: <strong>${mins} dakika</strong><br/>
      Kurulu Tesis: <strong>${this.state.machines.length}</strong> adet
    `;
    this.el.victoryModal.classList.remove('hidden');
    this.cb.onModalState(true);
  }
}
