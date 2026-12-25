import {
  ACHIEVEMENTS,
  AUTO_SELL_PRICE,
  AUTOMATION_DEFS,
  AutomationType,
  GameState,
  HANDHELD_TOOLS,
  MACHINE_SPEED_MULTIPLIERS,
  MACHINE_SPEED_PRICES,
  QUALITY_MULTIPLIERS,
  QUALITY_NAMES,
  QUALITY_PRICES,
  SACK_CAPACITIES,
  SACK_PRICES,
  TOTAL_HAZELNUTS,
  ToolId,
  WORKER_SPEED_MULTIPLIERS,
  WORKER_SPEED_PRICES,
  formatCompactTR,
  formatMoney,
  formatTR,
  getAutomationPrice,
  getToolDef,
} from './types';

export interface UIActions {
  onPlay: () => void;
  onReturnToPortal: () => void;
  onOpenShop: () => void;
  onCloseShop: () => void;
  onBuyOrEquipTool: (id: ToolId) => void;
  onBuyAutomation: (type: AutomationType) => void;
  onUpgradeSack: () => void;
  onUpgradeQuality: () => void;
  onUpgradeMachineSpeed: () => void;
  onUpgradeWorkerSpeed: () => void;
  onUnlockAutoSell: () => void;
  onTestShout: () => void;
  onSettingsChange: (partial: Partial<GameState['settings']>) => void;
  onResetSave: () => void;
  onSellNow: () => void;
}

export class GameUI {
  private toastContainer: HTMLElement;
  private activeShopTab: 'tools' | 'auto' | 'upgrades' = 'tools';
  private shoutBubbleTimer = 0;

  constructor(private actions: UIActions) {
    this.toastContainer = document.getElementById('toast-container')!;
    this.bindStaticButtons();
    this.renderWebsiteCatalog();
  }

  private bindStaticButtons(): void {
    document.querySelectorAll<HTMLElement>('[data-action="play"]').forEach((el) => {
      el.addEventListener('click', () => this.actions.onPlay());
    });
    document.getElementById('btn-portal')?.addEventListener('click', () => this.actions.onReturnToPortal());
    document.getElementById('btn-shop')?.addEventListener('click', () => this.actions.onOpenShop());
    document.getElementById('btn-shop-close')?.addEventListener('click', () => this.actions.onCloseShop());
    document.getElementById('btn-shout-now')?.addEventListener('click', () => this.actions.onTestShout());
    document.getElementById('btn-shout-hud')?.addEventListener('click', () => this.actions.onTestShout());
    document.getElementById('btn-sell-quick')?.addEventListener('click', () => this.actions.onSellNow());

    document.querySelectorAll<HTMLButtonElement>('.shop-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeShopTab = (btn.dataset.tab as 'tools' | 'auto' | 'upgrades') || 'tools';
        document.querySelectorAll('.shop-tab').forEach((b) => b.classList.toggle('active', b === btn));
        if (this.lastState) this.renderShop(this.lastState);
      });
    });

    // Share buttons
    const shareUrl = () => window.location.href.split('#')[0];
    document.getElementById('btn-copy-link')?.addEventListener('click', async () => {
      const url = shareUrl();
      try {
        await navigator.clipboard.writeText(url);
        this.showToast('Link kopyalandı! Arkadaşlarına gönderebilirsin.', 'success');
      } catch {
        prompt('Bağlantıyı kopyala:', url);
      }
    });
    document.getElementById('btn-whatsapp-share')?.addEventListener('click', () => {
      const text = encodeURIComponent(
        `🌰 1 Milyar fındığı kırmaya var mısın? 1. şahıs 3D Fındık Dağı oyununu dene: ${shareUrl()}`
      );
      window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener');
    });

    // Settings
    const gSel = document.getElementById('set-graphics') as HTMLSelectElement | null;
    gSel?.addEventListener('change', () => {
      this.actions.onSettingsChange({ graphicsQuality: gSel.value as 'low' | 'medium' | 'high' });
    });
    const vol = document.getElementById('set-sfx-vol') as HTMLInputElement | null;
    vol?.addEventListener('input', () => {
      this.actions.onSettingsChange({ sfxVolume: parseFloat(vol.value) });
    });
    const voice = document.getElementById('set-voice-enabled') as HTMLInputElement | null;
    voice?.addEventListener('change', () => {
      this.actions.onSettingsChange({ voiceEnabled: voice.checked });
    });
    const sens = document.getElementById('set-mouse-sens') as HTMLInputElement | null;
    sens?.addEventListener('input', () => {
      this.actions.onSettingsChange({ mouseSensitivity: parseFloat(sens.value) });
    });

    document.getElementById('btn-reset-save')?.addEventListener('click', () => {
      if (confirm('Tüm ilerlemen, paran ve yerleştirdiğin makineler sıfırlansın mı?')) {
        this.actions.onResetSave();
      }
    });
  }

  private lastState: GameState | null = null;

  public setMode(mode: 'portal' | 'play' | 'shop'): void {
    document.body.dataset.mode = mode;
    const portal = document.getElementById('site-portal');
    const hud = document.getElementById('hud-overlay');
    const shop = document.getElementById('shop-modal');
    if (portal) portal.classList.toggle('hidden', mode !== 'portal');
    if (hud) hud.classList.toggle('hidden', mode === 'portal');
    if (shop) shop.classList.toggle('hidden', mode !== 'shop');
  }

  public syncSettingsInputs(s: GameState['settings']): void {
    const gSel = document.getElementById('set-graphics') as HTMLSelectElement | null;
    if (gSel) gSel.value = s.graphicsQuality;
    const vol = document.getElementById('set-sfx-vol') as HTMLInputElement | null;
    if (vol) vol.value = String(s.sfxVolume);
    const voice = document.getElementById('set-voice-enabled') as HTMLInputElement | null;
    if (voice) voice.checked = s.voiceEnabled;
    const sens = document.getElementById('set-mouse-sens') as HTMLInputElement | null;
    if (sens) sens.value = String(s.mouseSensitivity);
  }

  public updateHUD(
    s: GameState,
    autoRate: number,
    moraleRemaining: number,
    contextPrompt: string,
    contextSub: string,
    isPlacing: boolean,
    placingName: string
  ): void {
    this.lastState = s;
    const pct = ((TOTAL_HAZELNUTS - s.mountainRemaining) / TOTAL_HAZELNUTS) * 100;
    const sackCap = SACK_CAPACITIES[s.sackLevel] ?? 25;
    const sackUsed = s.rawInSack + s.kernelsInSack;
    const tool = getToolDef(s.equippedTool);

    const setText = (id: string, val: string) => {
      const el = document.getElementById(id);
      if (el && el.textContent !== val) el.textContent = val;
    };

    // Portal Hero stats
    setText('hero-remaining', formatTR(s.mountainRemaining));
    setText('hero-cracked', formatTR(s.totalCracked));
    setText('hero-money', formatMoney(s.money));
    const heroBar = document.getElementById('hero-progress-bar');
    if (heroBar) heroBar.style.width = `${Math.max(0.2, pct)}%`;

    // HUD top counters
    setText('hud-remaining', formatTR(s.mountainRemaining));
    setText('hud-pct', `%${pct < 0.01 && s.totalCracked > 0 ? pct.toFixed(4) : pct.toFixed(2)}`);
    const hudBar = document.getElementById('hud-progress-bar');
    if (hudBar) hudBar.style.width = `${Math.max(0, Math.min(100, pct))}%`;

    setText('hud-money', formatMoney(s.money));
    setText('hud-rate', `${formatCompactTR(autoRate)}/sn`);
    setText('hud-sack-raw', formatTR(s.rawInSack));
    setText('hud-sack-kernel', formatTR(s.kernelsInSack));
    setText('hud-sack-cap', formatTR(sackCap));
    setText('hud-warehouse', formatTR(s.kernelsInWarehouse));
    setText('hud-tool-name', tool.shortName);
    setText('hud-tool-badge', tool.directMountain ? 'Doğrudan Dağ' : 'Kütük Örs');

    const sackBar = document.getElementById('hud-sack-bar');
    if (sackBar) sackBar.style.width = `${Math.min(100, (sackUsed / Math.max(1, sackCap)) * 100)}%`;

    const moraleEl = document.getElementById('hud-morale-pill');
    if (moraleEl) {
      moraleEl.classList.toggle('hidden', moraleRemaining <= 0);
      if (moraleRemaining > 0) setText('hud-morale-sec', `${Math.ceil(moraleRemaining)}s`);
    }

    // Center crosshair context prompt
    const promptEl = document.getElementById('context-prompt');
    if (promptEl) {
      if (isPlacing) {
        promptEl.classList.remove('hidden');
        setText('ctx-main', `${placingName} Yerleştiriliyor`);
        setText('ctx-sub', 'Sol Tık / Koy • [R] Döndür • Sağ Tık / İptal');
      } else if (contextPrompt) {
        promptEl.classList.remove('hidden');
        setText('ctx-main', contextPrompt);
        setText('ctx-sub', contextSub);
      } else {
        promptEl.classList.add('hidden');
      }
    }

    // Placement bar on mobile / desktop
    const pBar = document.getElementById('placement-bar');
    if (pBar) pBar.classList.toggle('hidden', !isPlacing);

    const sellBtn = document.getElementById('btn-sell-quick');
    if (sellBtn) {
      sellBtn.classList.toggle('hidden', s.kernelsInWarehouse + s.kernelsInSack <= 0);
    }

    // Achievements section on website
    this.updateAchievementsGrid(s);
    this.updateStatsBar(s);
  }

  public showForemanBubble(text: string): void {
    const bubble = document.getElementById('foreman-bubble');
    if (!bubble) return;
    bubble.textContent = `Çavuş Dayı: "${text}"`;
    bubble.classList.remove('hidden');
    this.shoutBubbleTimer = 4.5;
  }

  public tickBubble(dt: number): void {
    if (this.shoutBubbleTimer > 0) {
      this.shoutBubbleTimer -= dt;
      if (this.shoutBubbleTimer <= 0) {
        document.getElementById('foreman-bubble')?.classList.add('hidden');
      }
    }
  }

  public renderShop(s: GameState): void {
    this.lastState = s;
    const body = document.getElementById('shop-body');
    const moneyEl = document.getElementById('shop-money-val');
    if (moneyEl) moneyEl.textContent = formatMoney(s.money);
    if (!body) return;

    if (this.activeShopTab === 'tools') {
      body.innerHTML = HANDHELD_TOOLS.map((t, i) => {
        const owned = s.ownedTools.includes(t.id);
        const equipped = s.equippedTool === t.id;
        const canAfford = s.money >= t.price;
        const statText = t.isContinuous
          ? `${formatTR(t.ratePerSec)} fındık/sn`
          : `${t.crackPower} fındık/vuruş`;
        return `
          <div class="shop-card ${equipped ? 'active' : ''}">
            <div class="sc-top">
              <span class="sc-badge" style="background:${t.color}28;color:${t.color};border-color:${t.color}66">[${i + 1}] ${t.badge}</span>
              <span class="sc-stat">${statText}</span>
            </div>
            <h4>${t.name}</h4>
            <p>${t.description}</p>
            <button class="sc-btn ${equipped ? 'equipped' : owned ? 'owned' : canAfford ? 'buy' : 'locked'}" data-tool="${t.id}">
              ${equipped ? 'ELİNDE' : owned ? 'ELINE AL' : `SATIN AL • ${formatMoney(t.price)}`}
            </button>
          </div>
        `;
      }).join('');
      body.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
        btn.addEventListener('click', () => this.actions.onBuyOrEquipTool(btn.dataset.tool as ToolId));
      });
    } else if (this.activeShopTab === 'auto') {
      body.innerHTML = AUTOMATION_DEFS.map((a) => {
        const count = s.placedUnits.filter((u) => u.type === a.type).length;
        const price = getAutomationPrice(a.type, count);
        const canAfford = s.money >= price;
        return `
          <div class="shop-card">
            <div class="sc-top">
              <span class="sc-badge" style="background:${a.accentColor}28;color:${a.accentColor};border-color:${a.accentColor}66">
                ${a.isApprentice ? 'Kendi Masasıyla' : 'Depolu Makine'} • Adet: ${count}
              </span>
              <span class="sc-stat">${formatTR(a.crackPerSec)}/sn • ${a.valueBonus}x</span>
            </div>
            <h4>${a.name}</h4>
            <p>${a.description}</p>
            <div class="sc-meta">
              <span>Depo: ${formatCompactTR(a.hopperCapacity)}</span>
              ${a.isApprentice ? '<span>Dağdan kendi taşır</span>' : `<span>Taşıyıcı İşçi: ${formatMoney(a.workerCost)}</span>`}
            </div>
            <button class="sc-btn ${canAfford ? 'buy' : 'locked'}" data-auto="${a.type}">
              AL & YERLEŞTİR • ${formatMoney(price)}
            </button>
          </div>
        `;
      }).join('');
      body.querySelectorAll<HTMLButtonElement>('[data-auto]').forEach((btn) => {
        btn.addEventListener('click', () => this.actions.onBuyAutomation(btn.dataset.auto as AutomationType));
      });
    } else {
      const sackMax = s.sackLevel >= SACK_CAPACITIES.length - 1;
      const qualMax = s.qualityLevel >= QUALITY_MULTIPLIERS.length - 1;
      const machMax = s.machineSpeedLevel >= MACHINE_SPEED_MULTIPLIERS.length - 1;
      const workMax = s.workerSpeedLevel >= WORKER_SPEED_MULTIPLIERS.length - 1;

      body.innerHTML = `
        <div class="shop-card">
          <div class="sc-top"><span class="sc-badge">Taşıma</span><span class="sc-stat">Lv ${s.sackLevel + 1}/${SACK_CAPACITIES.length}</span></div>
          <h4>Büyük Çuval</h4>
          <p>Mevcut kapasite: <b>${formatTR(SACK_CAPACITIES[s.sackLevel])}</b> fındık${sackMax ? '' : ` → ${formatTR(SACK_CAPACITIES[s.sackLevel + 1])}`}</p>
          <button class="sc-btn ${sackMax ? 'equipped' : s.money >= SACK_PRICES[s.sackLevel + 1] ? 'buy' : 'locked'}" id="upg-sack">
            ${sackMax ? 'SON SEVİYE' : `GELİŞTİR • ${formatMoney(SACK_PRICES[s.sackLevel + 1])}`}
          </button>
        </div>

        <div class="shop-card">
          <div class="sc-top"><span class="sc-badge">Pazar Fiyatı</span><span class="sc-stat">x${QUALITY_MULTIPLIERS[s.qualityLevel]}</span></div>
          <h4>${QUALITY_NAMES[s.qualityLevel]}</h4>
          <p>Her bir fındık içinin kırmızı tezgâhtaki satış değerini yükseltir.</p>
          <button class="sc-btn ${qualMax ? 'equipped' : s.money >= QUALITY_PRICES[s.qualityLevel + 1] ? 'buy' : 'locked'}" id="upg-qual">
            ${qualMax ? 'SON SEVİYE' : `GELİŞTİR • ${formatMoney(QUALITY_PRICES[s.qualityLevel + 1])}`}
          </button>
        </div>

        <div class="shop-card">
          <div class="sc-top"><span class="sc-badge">Makine Bakımı</span><span class="sc-stat">x${MACHINE_SPEED_MULTIPLIERS[s.machineSpeedLevel]}</span></div>
          <h4>Hızlı Dişli & Motor Yağı</h4>
          <p>Tüm yerleştirilmiş kırma makineleri ve fabrikalar daha hızlı çalışır.</p>
          <button class="sc-btn ${machMax ? 'equipped' : s.money >= MACHINE_SPEED_PRICES[s.machineSpeedLevel + 1] ? 'buy' : 'locked'}" id="upg-mach">
            ${machMax ? 'SON SEVİYE' : `GELİŞTİR • ${formatMoney(MACHINE_SPEED_PRICES[s.machineSpeedLevel + 1])}`}
          </button>
        </div>

        <div class="shop-card">
          <div class="sc-top"><span class="sc-badge">Lojistik</span><span class="sc-stat">x${WORKER_SPEED_MULTIPLIERS[s.workerSpeedLevel]}</span></div>
          <h4>Çırak & İşçi Kondisyonu</h4>
          <p>Çıraklar ve taşıyıcı işçiler dağ ile makineler arasında çok daha hızlı yürür.</p>
          <button class="sc-btn ${workMax ? 'equipped' : s.money >= WORKER_SPEED_PRICES[s.workerSpeedLevel + 1] ? 'buy' : 'locked'}" id="upg-work">
            ${workMax ? 'SON SEVİYE' : `GELİŞTİR • ${formatMoney(WORKER_SPEED_PRICES[s.workerSpeedLevel + 1])}`}
          </button>
        </div>

        <div class="shop-card">
          <div class="sc-top"><span class="sc-badge">Tüccar</span><span class="sc-stat">${s.autoSellUnlocked ? 'Aktif' : 'Kilitli'}</span></div>
          <h4>Tüccar Kamyoneti (Otomatik Satış)</h4>
          <p>Harman yerine kamyonet gelir; çırak ve makinelerin kırdığı içleri otomatik satıp paraya çevirir.</p>
          <button class="sc-btn ${s.autoSellUnlocked ? 'equipped' : s.money >= AUTO_SELL_PRICE ? 'buy' : 'locked'}" id="upg-autosell">
            ${s.autoSellUnlocked ? 'AÇIK' : `SATIN AL • ${formatMoney(AUTO_SELL_PRICE)}`}
          </button>
        </div>
      `;
      body.querySelector('#upg-sack')?.addEventListener('click', () => this.actions.onUpgradeSack());
      body.querySelector('#upg-qual')?.addEventListener('click', () => this.actions.onUpgradeQuality());
      body.querySelector('#upg-mach')?.addEventListener('click', () => this.actions.onUpgradeMachineSpeed());
      body.querySelector('#upg-work')?.addEventListener('click', () => this.actions.onUpgradeWorkerSpeed());
      body.querySelector('#upg-autosell')?.addEventListener('click', () => this.actions.onUnlockAutoSell());
    }
  }

  private renderWebsiteCatalog(): void {
    const toolsGrid = document.getElementById('site-tools-grid');
    if (toolsGrid) {
      toolsGrid.innerHTML = HANDHELD_TOOLS.map(
        (t) => `
        <div class="catalog-card">
          <div class="cat-tag" style="color:${t.color}">${t.badge}</div>
          <h4>${t.name}</h4>
          <p>${t.description}</p>
          <div class="cat-foot">
            <span>${t.isContinuous ? `${formatTR(t.ratePerSec)}/sn` : `${t.crackPower}/vuruş`}</span>
            <b>${t.price === 0 ? 'Ücretsiz' : formatMoney(t.price)}</b>
          </div>
        </div>
      `
      ).join('');
    }
    const autoGrid = document.getElementById('site-auto-grid');
    if (autoGrid) {
      autoGrid.innerHTML = AUTOMATION_DEFS.map(
        (a) => `
        <div class="catalog-card">
          <div class="cat-tag" style="color:${a.accentColor}">${a.isApprentice ? 'Çırak + Masa' : 'Depolu Makine'}</div>
          <h4>${a.name}</h4>
          <p>${a.description}</p>
          <div class="cat-foot">
            <span>${formatTR(a.crackPerSec)}/sn • ${a.valueBonus}x</span>
            <b>${formatMoney(a.price)}</b>
          </div>
        </div>
      `
      ).join('');
    }
  }

  private updateAchievementsGrid(s: GameState): void {
    const grid = document.getElementById('site-achievements-grid');
    if (!grid) return;
    grid.innerHTML = ACHIEVEMENTS.map((a) => {
      const done = s.unlockedAchievements.includes(a.id);
      return `
        <div class="ach-card ${done ? 'done' : ''}">
          <div class="ach-icon">${a.icon}</div>
          <div>
            <h4>${a.title}</h4>
            <p>${a.desc}</p>
          </div>
        </div>
      `;
    }).join('');
  }

  private updateStatsBar(s: GameState): void {
    const set = (id: string, txt: string) => {
      const el = document.getElementById(id);
      if (el && el.textContent !== txt) el.textContent = txt;
    };
    const mins = Math.floor(s.playTimeSec / 60);
    set('stat-machines', String(s.placedUnits.length));
    set('stat-workers', String(s.placedUnits.filter((u) => u.hasWorker || u.type === 'cirak').length));
    set('stat-earned', formatMoney(s.totalEarned));
    set('stat-ach', `${s.unlockedAchievements.length}/${ACHIEVEMENTS.length}`);
    set('stat-time', `${mins} dk`);
    set('stat-shouts', String(s.foremanShoutCount));
  }

  public showToast(msg: string, type: 'info' | 'success' | 'gold' | 'warn' = 'info'): void {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    this.toastContainer.appendChild(el);
    setTimeout(() => el.classList.add('out'), 2900);
    setTimeout(() => el.remove(), 3400);
  }
}
