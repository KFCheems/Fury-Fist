import { audioEngine } from '../audio/audioEngine';
import { DEFAULT_P1_KEYS, formatKeyCode, gameConfig, INPUT_ACTIONS } from '../config/gameConfig';
import { gameData } from '../data/gameData';
import { getStageTheme } from '../data/stageThemes';
import { FIGHTER_ACCENT_COLORS, FIGHTER_SIGNATURE_SKILLS, ROLE_ORDER } from '../game/constants';
import { BattleEngine } from '../game/battleEngine';
import { t } from '../i18n/localization';
import type {
  AiDifficulty,
  BattleHudSnapshot,
  BattleMode,
  BattleSession,
  BloomQuality,
  InputAction,
} from '../types';

type Screen = 'title' | 'select' | 'battle';
type ModalKind = 'none' | 'pause' | 'options' | 'help';

export class FuryFistApp {
  private root: HTMLElement;
  private engine: BattleEngine;
  private screen: Screen = 'title';
  private modal: ModalKind = 'none';
  private prevModalBeforeSub: ModalKind = 'none';

  // Selection state
  private selectedMode: BattleMode = 'ffa';
  private selectedP1 = 'kunio';
  private selectedP2 = 'riki';
  private selectedStage = 'arena_1';
  private pickTargetSlot: 1 | 2 = 1;
  private listeningAction: InputAction | null = null;

  // Live preview animation for select screen
  private previewRaf = 0;
  private previewCanvas: HTMLCanvasElement | null = null;
  private previewRoleId = 'kunio';
  private previewAction = 'stance';
  private previewFrameIdx = 0;
  private previewElapsed = 0;
  private previewLastTs = 0;
  private previewImgs = new Map<string, HTMLImageElement>();

  // In-place HUD DOM refs so CSS transitions animate smoothly!
  private hudBuiltKey = '';
  private hudRefs: {
    timer?: HTMLElement;
    slots?: Map<number, { card: HTMLElement; fill: HTMLElement; lag: HTMLElement; hpNum: HTMLElement; bar: HTMLElement; koStamp: HTMLElement }>;
    comboHost?: HTMLElement;
    bannerHost?: HTMLElement;
    resultHost?: HTMLElement;
  } = {};
  private lastBannerSig = '';
  private lastResultVisible = false;
  private lastComboCount = 0;
  private lastSnapshot: BattleHudSnapshot | null = null;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.root = uiRoot;
    this.engine = new BattleEngine(canvas, (snap) => this.onHudSnapshot(snap));

    // Unlock audio on first interaction anywhere
    const unlockOnce = () => {
      audioEngine.unlock();
      audioEngine.resumePendingBgm();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    window.addEventListener('keydown', this.onGlobalKey);
    gameConfig.subscribe(() => {
      if (this.modal === 'options') this.render();
      else if (this.screen === 'title' || this.screen === 'select') this.render();
      else if (this.screen === 'battle') {
        this.hudBuiltKey = '';
        if (this.lastSnapshot) this.onHudSnapshot(this.lastSnapshot);
      }
    });
  }

  async init(): Promise<void> {
    await gameData.init();
    this.engine.start();
    this.startTitleDemo();
    this.render();
  }

  private onGlobalKey = (e: KeyboardEvent): void => {
    if (this.listeningAction) return;
    if (e.code === 'Escape') {
      if (this.modal === 'options' || this.modal === 'help') {
        e.preventDefault();
        audioEngine.playUiTick('cancel');
        this.engine.getInputManager().cancelKeyCapture();
        this.modal = this.prevModalBeforeSub;
        this.prevModalBeforeSub = 'none';
        this.renderModalOnly();
        return;
      }
      if (this.screen === 'select') {
        e.preventDefault();
        audioEngine.playUiTick('cancel');
        this.goToTitle();
        return;
      }
      if (this.screen === 'battle' && this.engine.getPhase() !== 'finished') {
        e.preventDefault();
        const nextPaused = !this.engine.isPaused();
        audioEngine.playUiTick(nextPaused ? 'cancel' : 'confirm');
        this.engine.setPaused(nextPaused);
        this.modal = nextPaused ? 'pause' : 'none';
        this.renderModalOnly();
        return;
      }
    }

    if (e.code === 'KeyR' && this.screen === 'battle' && (this.modal === 'pause' || this.engine.getPhase() === 'finished')) {
      e.preventDefault();
      this.restartBattle();
      return;
    }

    if (e.code === 'Enter' && this.screen === 'select' && this.modal === 'none') {
      e.preventDefault();
      this.launchSelectedBattle();
    }
  };

  private startTitleDemo(): void {
    const stages = gameData.getStages();
    const randomStage = stages[Math.floor(Math.random() * stages.length)]?.id ?? 'arena_1';
    void this.engine.startSession({
      mode: 'ffa',
      stageId: randomStage,
      playerRoleId: 'kunio',
      aiDifficulty: 'hard',
      isDemo: true,
      muteAudio: true,
      loopDemo: true,
    });
  }

  private goToTitle(): void {
    this.stopPreviewLoop();
    this.screen = 'title';
    this.modal = 'none';
    this.hudBuiltKey = '';
    this.startTitleDemo();
    this.render();
  }

  private openSelect(mode?: BattleMode): void {
    audioEngine.playUiTick('confirm');
    if (mode) this.selectedMode = mode;
    this.pickTargetSlot = 1;
    this.screen = 'select';
    this.modal = 'none';
    this.previewRoleId = this.selectedP1;
    this.render();
    this.startPreviewLoop();
  }

  private launchSelectedBattle(): void {
    audioEngine.playUiTick('confirm');
    this.stopPreviewLoop();
    const stages = gameData.getStages();
    const stageId =
      this.selectedStage === 'random'
        ? (stages[Math.floor(Math.random() * stages.length)]?.id ?? 'arena_1')
        : this.selectedStage;
    const cfg = gameConfig.get();
    const session: BattleSession = {
      mode: this.selectedMode,
      stageId,
      playerRoleId: this.selectedP1,
      player2RoleId: this.selectedP2,
      partnerRoleId: this.selectedP2,
      aiDifficulty: cfg.aiDifficulty,
      stageHazards: cfg.stageHazards,
    };
    this.startBattle(session);
  }

  private startBattle(session: BattleSession): void {
    this.screen = 'battle';
    this.modal = 'none';
    this.hudBuiltKey = '';
    this.lastBannerSig = '';
    this.lastResultVisible = false;
    this.lastSnapshot = null;
    this.render();
    void this.engine.startSession(session);
  }

  private restartBattle(): void {
    const cur = this.engine.getCurrentSession();
    if (!cur) return;
    audioEngine.playUiTick('confirm');
    this.modal = 'none';
    this.startBattle({ ...cur });
  }

  private openModal(kind: 'options' | 'help'): void {
    audioEngine.playUiTick('select');
    this.prevModalBeforeSub = this.modal === 'pause' ? 'pause' : 'none';
    this.modal = kind;
    this.renderModalOnly();
  }

  private closeSubModal(): void {
    audioEngine.playUiTick('cancel');
    this.listeningAction = null;
    this.engine.getInputManager().cancelKeyCapture();
    this.modal = this.prevModalBeforeSub;
    this.prevModalBeforeSub = 'none';
    this.renderModalOnly();
  }

  private render(): void {
    if (this.screen === 'title') {
      this.root.innerHTML = this.renderTitleHtml();
      this.bindTitleEvents();
    } else if (this.screen === 'select') {
      this.root.innerHTML = this.renderSelectHtml();
      this.bindSelectEvents();
    } else {
      this.root.innerHTML = `<div class="battle-hud" id="battle-hud"></div><div id="modal-host"></div>`;
      this.hudBuiltKey = '';
      if (this.lastSnapshot) this.onHudSnapshot(this.lastSnapshot);
      this.renderModalOnly();
      return;
    }

    const modalHost = document.createElement('div');
    modalHost.id = 'modal-host';
    this.root.appendChild(modalHost);
    this.renderModalOnly();
  }

  private renderModalOnly(): void {
    const host = this.root.querySelector('#modal-host') as HTMLElement | null;
    if (!host) return;
    if (this.modal === 'none') {
      host.innerHTML = '';
      return;
    }
    if (this.modal === 'pause') {
      host.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-panel">
            <h2 class="modal-title">${t('pause.title')}</h2>
            <div class="modal-buttons">
              <button class="arcade-btn primary" data-pause="continue"><span>${t('pause.continue')}</span><span class="arrow">▶</span></button>
              <button class="arcade-btn" data-pause="restart"><span>${t('pause.restart')} [R]</span><span class="arrow">▶</span></button>
              <button class="arcade-btn" data-pause="movelist"><span>${t('pause.movelist')}</span><span class="arrow">▶</span></button>
              <button class="arcade-btn" data-pause="options"><span>${t('pause.options')}</span><span class="arrow">▶</span></button>
              <button class="arcade-btn" data-pause="select"><span>${t('pause.select')}</span><span class="arrow">▶</span></button>
              <button class="arcade-btn" data-pause="menu"><span>${t('pause.menu')}</span><span class="arrow">▶</span></button>
            </div>
          </div>
        </div>`;
      host.querySelectorAll<HTMLButtonElement>('[data-pause]').forEach((btn) => {
        btn.addEventListener('mouseenter', () => audioEngine.playUiTick('hover'));
        btn.addEventListener('click', () => {
          const act = btn.dataset.pause;
          if (act === 'continue') {
            audioEngine.playUiTick('confirm');
            this.modal = 'none';
            this.engine.setPaused(false);
            this.renderModalOnly();
          } else if (act === 'restart') {
            this.restartBattle();
          } else if (act === 'movelist') {
            this.openModal('help');
          } else if (act === 'options') {
            this.openModal('options');
          } else if (act === 'select') {
            this.engine.setPaused(false);
            this.openSelect(this.selectedMode);
          } else if (act === 'menu') {
            this.engine.setPaused(false);
            this.goToTitle();
          }
        });
      });
    } else if (this.modal === 'options') {
      const cfg = gameConfig.get();
      host.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-panel wide">
            <h2 class="modal-title">${t('opt.title')}</h2>
            <div class="opt-grid">
              <div class="opt-row">
                <span>${t('opt.language')}</span>
                <div class="inline-group">
                  <button class="chip-btn ${cfg.language === 'zh_CN' ? 'active' : ''}" data-lang="zh_CN">简体中文</button>
                  <button class="chip-btn ${cfg.language === 'en' ? 'active' : ''}" data-lang="en">English</button>
                </div>
              </div>
              <div class="opt-row">
                <span>${t('opt.ai')}</span>
                <div class="inline-group">
                  ${(['easy', 'normal', 'hard'] as AiDifficulty[])
                    .map((d) => `<button class="chip-btn ${cfg.aiDifficulty === d ? 'active' : ''}" data-ai="${d}">${t(`ai.${d}`)}</button>`)
                    .join('')}
                </div>
              </div>
              <div class="opt-row">
                <span>${t('opt.bloom')}</span>
                <div class="inline-group">
                  ${(['high', 'balanced', 'off'] as BloomQuality[])
                    .map((b) => `<button class="chip-btn ${cfg.bloomQuality === b ? 'active' : ''}" data-bloom="${b}">${t(`opt.bloom.${b}`)}</button>`)
                    .join('')}
                </div>
              </div>
              <div class="opt-row">
                <span>${t('opt.hazards')}</span>
                <button class="chip-btn ${cfg.stageHazards ? 'active' : ''}" data-flag="stageHazards">${t(cfg.stageHazards ? 'menu.on' : 'menu.off')}</button>
              </div>
              <div class="opt-row">
                <span>${t('opt.tilt')}</span>
                <button class="chip-btn ${cfg.cameraTilt ? 'active' : ''}" data-flag="cameraTilt">${t(cfg.cameraTilt ? 'menu.on' : 'menu.off')}</button>
              </div>
              <div class="opt-row">
                <span>${t('opt.hints')}</span>
                <button class="chip-btn ${cfg.showKeyHints ? 'active' : ''}" data-flag="showKeyHints">${t(cfg.showKeyHints ? 'menu.on' : 'menu.off')}</button>
              </div>
              <div class="opt-row">
                <span>${t('opt.master_vol')} (${Math.round(cfg.masterVolume * 100)}%)</span>
                <input type="range" min="0" max="100" value="${Math.round(cfg.masterVolume * 100)}" data-vol="masterVolume" />
              </div>
              <div class="opt-row">
                <span>${t('opt.bgm_vol')} (${Math.round(cfg.bgmVolume * 100)}%)</span>
                <input type="range" min="0" max="100" value="${Math.round(cfg.bgmVolume * 100)}" data-vol="bgmVolume" />
              </div>
              <div class="opt-row">
                <span>${t('opt.sfx_vol')} (${Math.round(cfg.sfxVolume * 100)}%)</span>
                <input type="range" min="0" max="100" value="${Math.round(cfg.sfxVolume * 100)}" data-vol="sfxVolume" />
              </div>
            </div>
            <div>
              <div class="section-label">
                <span>${t('opt.keybinds')}</span>
                <button class="pill-btn" id="btn-restore-keys">${t('opt.restore_keys')}</button>
              </div>
              <div class="keybind-grid">
                ${INPUT_ACTIONS.map((act) => {
                  const listening = this.listeningAction === act;
                  return `<div class="keybind-item">
                    <span>${t(`action.${act}`)}</span>
                    <button class="keybind-btn ${listening ? 'listening' : ''}" data-bind="${act}">
                      ${listening ? t('opt.press_key') : formatKeyCode(cfg.p1Keys[act] ?? DEFAULT_P1_KEYS[act])}
                    </button>
                  </div>`;
                }).join('')}
              </div>
              <p class="tip-line" style="margin-top:8px">${t('opt.gamepad_tip')}</p>
            </div>
            <div style="display:flex;justify-content:flex-end">
              <button class="go-btn" style="font-size:20px;padding:8px 32px" id="btn-opt-done">${t('opt.done')}</button>
            </div>
          </div>
        </div>`;

      host.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) =>
        b.addEventListener('click', () => {
          audioEngine.playUiTick('select');
          gameConfig.setLanguage(b.dataset.lang as 'zh_CN' | 'en');
        })
      );
      host.querySelectorAll<HTMLButtonElement>('[data-ai]').forEach((b) =>
        b.addEventListener('click', () => {
          audioEngine.playUiTick('select');
          gameConfig.setAiDifficulty(b.dataset.ai as AiDifficulty);
        })
      );
      host.querySelectorAll<HTMLButtonElement>('[data-bloom]').forEach((b) =>
        b.addEventListener('click', () => {
          audioEngine.playUiTick('select');
          gameConfig.setBloomQuality(b.dataset.bloom as BloomQuality);
        })
      );
      host.querySelectorAll<HTMLButtonElement>('[data-flag]').forEach((b) =>
        b.addEventListener('click', () => {
          audioEngine.playUiTick('select');
          const key = b.dataset.flag as 'stageHazards' | 'cameraTilt' | 'showKeyHints';
          gameConfig.setFlag(key, !gameConfig.get()[key]);
        })
      );
      host.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((inp) =>
        inp.addEventListener('input', () => {
          const ch = inp.dataset.vol as 'masterVolume' | 'bgmVolume' | 'sfxVolume';
          gameConfig.setVolume(ch, Number(inp.value) / 100);
        })
      );
      host.querySelectorAll<HTMLButtonElement>('[data-bind]').forEach((b) =>
        b.addEventListener('click', () => {
          const act = b.dataset.bind as InputAction;
          this.listeningAction = act;
          this.renderModalOnly();
          this.engine.getInputManager().startKeyCapture((code) => {
            gameConfig.setP1Key(act, code);
            audioEngine.playUiTick('confirm');
            this.listeningAction = null;
            this.renderModalOnly();
          });
        })
      );
      host.querySelector('#btn-restore-keys')?.addEventListener('click', () => {
        audioEngine.playUiTick('select');
        gameConfig.restoreDefaultKeys();
      });
      host.querySelector('#btn-opt-done')?.addEventListener('click', () => this.closeSubModal());
    } else if (this.modal === 'help') {
      host.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-panel wide">
            <h2 class="modal-title">${t('help.title')}</h2>
            <div class="help-section"><h3>${t('help.move.title')}</h3><p>${t('help.move.items')}</p></div>
            <div class="help-section"><h3>${t('help.air.title')}</h3><p>${t('help.air.items')}</p></div>
            <div class="help-section"><h3>${t('help.ground.title')}</h3><p>${t('help.ground.items')}</p></div>
            <div class="help-section"><h3>${t('help.catch.title')}</h3><p>${t('help.catch.items')}</p></div>
            <div class="help-section"><h3>${t('help.hazard.title')}</h3><p>${t('help.hazard.items')}</p></div>
            <div style="display:flex;justify-content:flex-end">
              <button class="go-btn" style="font-size:20px;padding:8px 32px" id="btn-help-close">${t('opt.done')}</button>
            </div>
          </div>
        </div>`;
      host.querySelector('#btn-help-close')?.addEventListener('click', () => this.closeSubModal());
    }
  }

  private renderTitleHtml(): string {
    const cfg = gameConfig.get();
    const muted = audioEngine.isMuted();
    return `
      <div class="title-screen">
        <div class="top-bar">
          <div class="stamp-badge">
            <img src="./assets/branding/fury_fist_stamp.svg" alt="Fury Fist Emblem" />
            <span class="stamp-label">FURY FIST // WEBGL HD-2D</span>
          </div>
          <div class="utility-pills">
            <button class="pill-btn" id="btn-mute">${muted ? '🔇 MUTE' : '🔊 SFX'}</button>
            <button class="pill-btn" id="btn-lang">${cfg.language === 'zh_CN' ? 'EN' : '中文'}</button>
          </div>
        </div>
        <div class="title-main">
          <img class="title-logo" src="./assets/branding/fury_fist_logo.svg?v=3" alt="Fury Fist" />
          <p class="title-subtitle">${t('app.subtitle')}</p>
          <div class="title-menu">
            <button class="arcade-btn primary" data-act="play"><span>${t('menu.play')}</span><span class="arrow">▶</span></button>
            <button class="arcade-btn" data-act="quick"><span>${t('menu.quick_brawl')}</span><span class="arrow">▶</span></button>
            <button class="arcade-btn" data-act="local2p"><span>${t('menu.local_2p')}</span><span class="arrow">▶</span></button>
            <button class="arcade-btn" data-act="training"><span>${t('menu.training')}</span><span class="arrow">▶</span></button>
            <button class="arcade-btn" data-act="movelist"><span>${t('menu.movelist')}</span><span class="arrow">▶</span></button>
            <button class="arcade-btn" data-act="options"><span>${t('menu.options')}</span><span class="arrow">▶</span></button>
          </div>
        </div>
        <div class="title-footer">
          <span class="demo-chip">${t('hud.demo')}</span>
          <span>THREE.JS · GLSL · WEB AUDIO</span>
        </div>
      </div>`;
  }

  private bindTitleEvents(): void {
    this.root.querySelector('#btn-lang')?.addEventListener('click', () => {
      audioEngine.playUiTick('select');
      gameConfig.toggleLanguage();
    });
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => {
      audioEngine.setMuted(!audioEngine.isMuted());
      this.render();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => audioEngine.playUiTick('hover'));
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'play') this.openSelect('ffa');
        else if (act === 'quick') {
          const stages = gameData.getStages();
          const randStage = stages[Math.floor(Math.random() * stages.length)]?.id ?? 'arena_1';
          const roles = ROLE_ORDER;
          const randRole = roles[Math.floor(Math.random() * roles.length)];
          this.selectedMode = 'ffa';
          this.selectedP1 = randRole;
          this.selectedStage = randStage;
          this.launchSelectedBattle();
        } else if (act === 'local2p') this.openSelect('local2p');
        else if (act === 'training') this.openSelect('training');
        else if (act === 'movelist') this.openModal('help');
        else if (act === 'options') this.openModal('options');
      });
    });
  }

  private renderSelectHtml(): string {
    const cfg = gameConfig.get();
    const modes: BattleMode[] = ['ffa', '2v2', '1v1', 'local2p', 'training'];
    const roles = gameData.getRoles();
    const stages = gameData.getStages();
    const activeRole = gameData.getRoleDef(this.previewRoleId) ?? roles[0];
    const accent = FIGHTER_ACCENT_COLORS[activeRole.id] ?? '#ff9d4d';
    const sigSkills = FIGHTER_SIGNATURE_SKILLS[activeRole.id] ?? [];
    const showP2Picker = this.selectedMode === 'local2p' || this.selectedMode === '2v2';

    const stats: Array<[string, number, number]> = [
      ['hp', activeRole.stats.max_hp, 2400],
      ['punch', activeRole.stats.punch, 260],
      ['kick', activeRole.stats.kick, 260],
      ['defense', activeRole.stats.defense, 220],
      ['throw', activeRole.stats.throw, 170],
      ['speed', activeRole.stats.speed, 170],
    ];

    return `
      <div class="select-screen">
        <div class="select-header">
          <button class="pill-btn" id="btn-sel-back">← ${t('menu.back')}</button>
          <div class="mode-tabs">
            ${modes.map((m) => `<button class="mode-tab ${this.selectedMode === m ? 'active' : ''}" data-mode="${m}">${t(`mode.${m}`)}</button>`).join('')}
          </div>
          <button class="pill-btn" id="btn-sel-lang">${cfg.language === 'zh_CN' ? 'EN' : '中文'}</button>
        </div>

        <div class="select-body">
          <div class="fighter-spotlight" style="--spotlight-color: ${accent}55">
            <div class="preview-stage">
              <canvas class="preview-canvas" id="fighter-preview-canvas" width="180" height="160"></canvas>
            </div>
            <div>
              <div class="spotlight-name">
                <h2>${t(`role.name.${activeRole.id}`)}</h2>
                <span class="spotlight-title">${t(`role.title.${activeRole.id}`)}</span>
              </div>
            </div>
            <div class="stat-list">
              ${stats
                .map(
                  ([key, val, max]) => `
                  <div class="stat-row">
                    <span class="stat-lbl">${t(`stat.${key}`)}</span>
                    <div class="stat-track"><div class="stat-fill" style="width:${Math.min(100, Math.round((val / max) * 100))}%"></div></div>
                    <span class="stat-val">${val}</span>
                  </div>`
                )
                .join('')}
            </div>
            <div>
              <div class="section-label" style="font-size:12px;margin-bottom:4px"><span>${t('skill.section.grapple')} / ${t('skill.section.special')}</span></div>
              <div class="skill-tags">
                ${sigSkills.map((sk) => `<span class="skill-tag sig">${t(`skill.${sk}`)}</span>`).join('')}
                ${activeRole.skills
                  .slice(0, 4)
                  .map((sk) => `<span class="skill-tag">${t(`skill.${sk}`)}</span>`)
                  .join('')}
              </div>
            </div>
          </div>

          <div class="select-right">
            <div>
              <div class="section-label">
                <span>${t('menu.select_fighter')} ${showP2Picker ? `<button class="chip-btn ${this.pickTargetSlot === 1 ? 'active' : ''}" id="btn-pick-1">1P</button> <button class="chip-btn ${this.pickTargetSlot === 2 ? 'active' : ''}" id="btn-pick-2">${this.selectedMode === 'local2p' ? t('menu.select_p2') : t('menu.select_partner')}</button>` : ''}</span>
                <span class="mode-desc">${t(`mode.desc.${this.selectedMode}`)}</span>
              </div>
              <div class="roster-grid">
                ${roles
                  .map((r) => {
                    const isP1 = this.selectedP1 === r.id;
                    const isP2 = showP2Picker && this.selectedP2 === r.id;
                    const c = FIGHTER_ACCENT_COLORS[r.id] ?? '#ff9d4d';
                    return `<button class="fighter-card ${isP1 ? 'selected-p1' : ''} ${isP2 ? 'selected-p2' : ''}" data-role="${r.id}" style="--card-accent:${c}">
                      <div class="fc-badges">
                        ${isP1 ? `<span class="fc-badge">1P</span>` : ''}
                        ${isP2 ? `<span class="fc-badge p2">${this.selectedMode === 'local2p' ? '2P' : 'ALLY'}</span>` : ''}
                      </div>
                      <div class="avatar-box" style="--av-color:${c}">
                        <span class="avatar-fallback">${t(`role.name.${r.id}`).slice(0, 1)}</span>
                        <img class="pixelated" src="${gameData.getAvatarUrl(r.id)}" alt="" onerror="this.style.display='none'" />
                      </div>
                      <span class="fc-name">${t(`role.name.${r.id}`)}</span>
                    </button>`;
                  })
                  .join('')}
              </div>
            </div>

            <div>
              <div class="section-label"><span>${t('menu.select_stage')}</span></div>
              <div class="stage-grid">
                ${stages
                  .map((st) => {
                    const th = getStageTheme(st.id);
                    return `
                    <button class="stage-card ${this.selectedStage === st.id ? 'selected' : ''}" data-stage="${st.id}">
                      <div class="stage-thumb-wrap" style="background:linear-gradient(135deg, ${th.skyTop} 0%, ${th.skyBottom} 58%, ${th.accentColor}88 100%)">
                        <span class="stage-thumb-fallback">${t(`stage.name.${st.id}`)}</span>
                        <img class="stage-thumb pixelated" src="${gameData.getStagePreviewUrl(st.id)}" alt="" onerror="this.style.display='none'" />
                      </div>
                      <div class="stage-meta">
                        <span class="stage-name">${t(`stage.name.${st.id}`)}</span>
                        <span class="stage-gimmick">${t(`stage.badge.${st.id}`)}</span>
                      </div>
                    </button>`;
                  })
                  .join('')}
                <button class="stage-card ${this.selectedStage === 'random' ? 'selected' : ''}" data-stage="random">
                  <div class="random-thumb">?</div>
                  <div class="stage-meta">
                    <span class="stage-name">${t('menu.random_stage')}</span>
                    <span class="stage-gimmick">ALL 7 ARENAS</span>
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="select-footer">
          <div class="footer-controls">
            <div class="inline-group">
              <span class="inline-label">${t('menu.difficulty')}</span>
              ${(['easy', 'normal', 'hard'] as AiDifficulty[])
                .map((d) => `<button class="chip-btn ${cfg.aiDifficulty === d ? 'active' : ''}" data-sel-ai="${d}">${t(`ai.${d}`)}</button>`)
                .join('')}
            </div>
            <div class="inline-group">
              <span class="inline-label">${t('menu.hazards')}</span>
              <button class="chip-btn ${cfg.stageHazards ? 'active' : ''}" id="btn-sel-hazards">${t(cfg.stageHazards ? 'menu.on' : 'menu.off')}</button>
            </div>
          </div>
          <button class="go-btn" id="btn-start-fight">${t('menu.start_fight')}</button>
        </div>
      </div>`;
  }

  private bindSelectEvents(): void {
    this.previewCanvas = this.root.querySelector('#fighter-preview-canvas');
    this.root.querySelector('#btn-sel-back')?.addEventListener('click', () => {
      audioEngine.playUiTick('cancel');
      this.goToTitle();
    });
    this.root.querySelector('#btn-sel-lang')?.addEventListener('click', () => {
      audioEngine.playUiTick('select');
      gameConfig.toggleLanguage();
    });
    this.root.querySelector('#btn-pick-1')?.addEventListener('click', () => {
      this.pickTargetSlot = 1;
      this.render();
    });
    this.root.querySelector('#btn-pick-2')?.addEventListener('click', () => {
      this.pickTargetSlot = 2;
      this.render();
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) =>
      b.addEventListener('click', () => {
        audioEngine.playUiTick('select');
        this.selectedMode = b.dataset.mode as BattleMode;
        this.pickTargetSlot = 1;
        this.render();
      })
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-role]').forEach((b) => {
      const roleId = b.dataset.role!;
      b.addEventListener('mouseenter', () => {
        audioEngine.playUiTick('hover');
        if (this.previewRoleId !== roleId) {
          this.previewRoleId = roleId;
          this.previewAction = 'stance';
          this.previewFrameIdx = 0;
        }
      });
      b.addEventListener('click', () => {
        audioEngine.playUiTick('select');
        if (this.pickTargetSlot === 2 && (this.selectedMode === 'local2p' || this.selectedMode === '2v2')) {
          this.selectedP2 = roleId;
        } else {
          this.selectedP1 = roleId;
        }
        this.previewRoleId = roleId;
        this.previewAction = 'mach_b_attack';
        if (!gameData.getLoadedRole(roleId)?.actions[this.previewAction]) {
          this.previewAction = 'b_attack';
        }
        this.previewFrameIdx = 0;
        this.previewElapsed = 0;
        this.render();
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach((b) =>
      b.addEventListener('click', () => {
        audioEngine.playUiTick('select');
        this.selectedStage = b.dataset.stage!;
        this.render();
      })
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-sel-ai]').forEach((b) =>
      b.addEventListener('click', () => {
        audioEngine.playUiTick('select');
        gameConfig.setAiDifficulty(b.dataset.selAi as AiDifficulty);
      })
    );
    this.root.querySelector('#btn-sel-hazards')?.addEventListener('click', () => {
      audioEngine.playUiTick('select');
      gameConfig.setFlag('stageHazards', !gameConfig.get().stageHazards);
    });
    this.root.querySelector('#btn-start-fight')?.addEventListener('click', () => this.launchSelectedBattle());
  }

  private startPreviewLoop(): void {
    this.stopPreviewLoop();
    this.previewLastTs = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - this.previewLastTs) / 1000);
      this.previewLastTs = ts;
      this.drawFighterPreview(dt);
      this.previewRaf = requestAnimationFrame(tick);
    };
    this.previewRaf = requestAnimationFrame(tick);
  }

  private stopPreviewLoop(): void {
    cancelAnimationFrame(this.previewRaf);
    this.previewRaf = 0;
  }

  private drawFighterPreview(dt: number): void {
    const canvas = this.previewCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const role = gameData.getLoadedRole(this.previewRoleId);
    if (!role) return;
    const action = role.actions[this.previewAction] ?? role.actions.stance;
    if (!action || action.frames.length === 0) return;

    const frame = action.frames[this.previewFrameIdx % action.frames.length];
    this.previewElapsed += dt;
    if (this.previewElapsed >= (frame.duration_sec ?? 0.12)) {
      this.previewElapsed = 0;
      this.previewFrameIdx += 1;
      if (this.previewFrameIdx >= action.frames.length) {
        this.previewFrameIdx = 0;
        if (this.previewAction !== 'stance') this.previewAction = 'stance';
      }
    }

    const src = `./${frame.texture}`;
    let img = this.previewImgs.get(src);
    if (!img) {
      img = new Image();
      img.src = src;
      this.previewImgs.set(src, img);
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    // Ground glow ellipse
    const accent = FIGHTER_ACCENT_COLORS[role.id] ?? '#ff9d4d';
    ctx.save();
    ctx.fillStyle = `${accent}44`;
    ctx.beginPath();
    ctx.ellipse(canvas.width / 2, 136, 46, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(canvas.width / 2, 136, 30, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (img.complete && img.naturalWidth > 0) {
      const scale = 2.2;
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      const off = frame.offset ?? [0, 0];
      ctx.save();
      ctx.translate(canvas.width / 2 - off[0] * scale, 134 - off[1] * scale - h / 2);
      if (frame.horiz_flip) ctx.scale(-1, 1);
      ctx.shadowColor = accent;
      ctx.shadowBlur = 12;
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  private onHudSnapshot(snap: BattleHudSnapshot): void {
    this.lastSnapshot = snap;
    if (this.screen !== 'battle') return;
    const hud = this.root.querySelector('#battle-hud') as HTMLElement | null;
    if (!hud) return;

    if (snap.fighters.length === 0) {
      this.hudBuiltKey = '';
      hud.innerHTML = '';
      return;
    }

    const buildKey = `${snap.mode}:${snap.fighters.map((f) => `${f.id}-${f.roleId}-${f.controlSlot}`).join(',')}:${gameConfig.get().language}:${gameConfig.get().showKeyHints}`;
    if (this.hudBuiltKey !== buildKey) {
      this.buildBattleHudDom(hud, snap);
      this.hudBuiltKey = buildKey;
    }

    // Update timer
    if (this.hudRefs.timer) {
      const total = Math.floor(snap.elapsedSec);
      const mm = Math.floor(total / 60);
      const ss = total % 60;
      this.hudRefs.timer.textContent = `${mm}:${String(ss).padStart(2, '0')}`;
    }

    // Update fighter HP bars in place
    for (const f of snap.fighters) {
      const ref = this.hudRefs.slots?.get(f.id);
      if (!ref) continue;
      const pct = Math.max(0, Math.min(100, f.hpRatio * 100));
      ref.fill.style.width = `${pct}%`;
      ref.lag.style.width = `${pct}%`;
      ref.bar.classList.toggle('low', f.hpRatio < 0.28 && !f.defeated);
      ref.card.classList.toggle('defeated', f.defeated);
      ref.koStamp.style.display = f.defeated ? 'flex' : 'none';
      ref.hpNum.textContent = f.controlMode === 'dummy' ? '∞' : `${f.hp}`;
    }

    // Combo badge
    if (this.hudRefs.comboHost) {
      if (snap.activeCombo) {
        if (this.lastComboCount !== snap.activeCombo.count) {
          this.lastComboCount = snap.activeCombo.count;
          this.hudRefs.comboHost.innerHTML = `
            <div class="combo-badge" style="--combo-c:${snap.activeCombo.accentColor}">
              <span class="combo-num">${snap.activeCombo.count}</span>
              <span class="combo-label">${snap.activeCombo.fighterName} · ${t('hud.combo')}</span>
              <div class="combo-bar"><div style="width:${Math.round(snap.activeCombo.timerRatio * 100)}%"></div></div>
            </div>`;
        } else {
          const bar = this.hudRefs.comboHost.querySelector('.combo-bar > div') as HTMLElement | null;
          if (bar) bar.style.width = `${Math.round(snap.activeCombo.timerRatio * 100)}%`;
        }
      } else if (this.lastComboCount !== 0) {
        this.lastComboCount = 0;
        this.hudRefs.comboHost.innerHTML = '';
      }
    }

    // Center banner
    if (this.hudRefs.bannerHost) {
      const sig = snap.banner ? `${snap.banner.textKey}:${snap.banner.textOverride ?? ''}:${snap.banner.tone}` : '';
      if (sig !== this.lastBannerSig) {
        this.lastBannerSig = sig;
        if (snap.banner) {
          const txt = snap.banner.textOverride ?? t(snap.banner.textKey);
          this.hudRefs.bannerHost.innerHTML = `<div class="center-banner ${snap.banner.tone}"><div class="bn-text">${txt}</div></div>`;
        } else {
          this.hudRefs.bannerHost.innerHTML = '';
        }
      }
    }

    // Result card
    if (this.hudRefs.resultHost) {
      const showResult = snap.phase === 'finished' && Boolean(snap.result) && this.modal === 'none';
      if (showResult !== this.lastResultVisible) {
        this.lastResultVisible = showResult;
        if (showResult && snap.result) {
          const r = snap.result;
          const total = Math.floor(r.elapsedSec);
          const timeStr = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
          const headline = r.isDraw
            ? t('banner.draw')
            : r.mode === '2v2'
              ? t(r.isPlayerWin ? 'banner.team_win' : 'banner.team_lose')
              : t('banner.wins', { name: r.winnerName });
          this.hudRefs.resultHost.innerHTML = `
            <div class="modal-backdrop">
              <div class="modal-panel wide">
                <div class="result-hero">
                  <img class="pixelated" src="${gameData.getAvatarUrl(r.winnerRoleId)}" alt="${r.winnerName}" />
                  <div>
                    <div class="result-winner-name">${headline}</div>
                    <div class="result-sub">${t(`stage.name.${r.stageId}`)} · ${t(`mode.${r.mode}`)} · ${t('result.time')} ${timeStr}</div>
                  </div>
                </div>
                <div class="result-table">
                  <div class="result-row head">
                    <span>${t('menu.select_fighter')}</span>
                    <span>${t('result.damage')}</span>
                    <span>${t('result.max_combo')}</span>
                    <span>${t('result.kos')}</span>
                  </div>
                  ${r.fighters
                    .map(
                      (f) => `<div class="result-row">
                        <span style="font-weight:800;color:${f.accentColor}">${f.name} [${f.tag}]</span>
                        <span>${f.damageDealt}</span>
                        <span>${f.maxCombo}</span>
                        <span>${f.kos}</span>
                      </div>`
                    )
                    .join('')}
                </div>
                <div class="result-actions">
                  <button class="arcade-btn primary" style="justify-content:center" id="res-rematch">${t('result.rematch')} [R]</button>
                  <button class="arcade-btn" style="justify-content:center" id="res-change">${t('result.change')}</button>
                  <button class="arcade-btn" style="justify-content:center" id="res-menu">${t('result.menu')}</button>
                </div>
              </div>
            </div>`;
          this.hudRefs.resultHost.querySelector('#res-rematch')?.addEventListener('click', () => this.restartBattle());
          this.hudRefs.resultHost.querySelector('#res-change')?.addEventListener('click', () => this.openSelect(this.selectedMode));
          this.hudRefs.resultHost.querySelector('#res-menu')?.addEventListener('click', () => this.goToTitle());
        } else {
          this.hudRefs.resultHost.innerHTML = '';
        }
      }
    }
  }

  private buildBattleHudDom(hud: HTMLElement, snap: BattleHudSnapshot): void {
    const cfg = gameConfig.get();
    const leftFighters = snap.mode === '2v2' ? snap.fighters.filter((f) => f.teamId === 0) : snap.fighters.slice(0, Math.ceil(snap.fighters.length / 2));
    const rightFighters = snap.mode === '2v2' ? snap.fighters.filter((f) => f.teamId === 1) : snap.fighters.slice(Math.ceil(snap.fighters.length / 2));

    const renderCard = (f: BattleHudSnapshot['fighters'][number]) => {
      const tagClass = f.controlSlot === 2 ? 'p2' : f.controlSlot === 1 ? 'p1' : f.teamId === 0 ? 'ally' : f.teamId === 1 ? 'enemy' : 'cpu';
      return `
        <div class="hud-card ${f.controlSlot === 1 ? 'slot-1' : ''} ${f.teamId >= 0 ? `team-${f.teamId}` : ''}" data-fid="${f.id}">
          <div class="hud-avatar-wrap" style="--av-color:${f.accentColor}">
            <span class="avatar-fallback">${f.name.slice(0, 1)}</span>
            <img class="pixelated" src="${gameData.getAvatarUrl(f.roleId)}" alt="" onerror="this.style.display='none'" />
            <div class="hud-ko-stamp" style="display:none">${t('hud.ko')}</div>
          </div>
          <div class="hud-card-info">
            <div class="hud-name-row">
              <span>${f.name}</span>
              <span class="hud-tag ${tagClass}">${f.tag}</span>
              <span class="hp-num">${f.hp}</span>
            </div>
            <div class="hp-bar">
              <div class="hp-lag" style="width:${f.hpRatio * 100}%"></div>
              <div class="hp-fill" style="width:${f.hpRatio * 100}%"></div>
            </div>
          </div>
        </div>`;
    };

    const keys = cfg.p1Keys;
    const hintsHtml = cfg.showKeyHints
      ? `<div class="hud-hints">
          <span><span class="key-cap">${formatKeyCode(keys.up)}${formatKeyCode(keys.left)}${formatKeyCode(keys.down)}${formatKeyCode(keys.right)}</span>${t('hud.hints.p1')}</span>
          <span><span class="key-cap">${formatKeyCode(keys.attack_a)}</span>${t('hud.hints.punch')}</span>
          <span><span class="key-cap">${formatKeyCode(keys.attack_b)}</span>${t('hud.hints.kick')}</span>
          <span><span class="key-cap">${formatKeyCode(keys.defend)}</span>${t('hud.hints.guard')}</span>
          <span><span class="key-cap">${formatKeyCode(keys.jump)}</span>${t('hud.hints.jump')}</span>
          <span><span class="key-cap">ESC</span>${t('hud.hints.pause')}</span>
          ${snap.mode === 'local2p' ? `<span>| ${t('hud.hints.p2_info')}</span>` : ''}
        </div>`
      : '<div></div>';

    hud.innerHTML = `
      <div class="hud-top">
        <div class="hud-side left">${leftFighters.map(renderCard).join('')}</div>
        <div class="hud-center">
          <span class="hud-mode-label">${t(`mode.${snap.mode}`)}</span>
          <span class="hud-timer" id="hud-timer">0:00</span>
        </div>
        <div class="hud-side right">${rightFighters.map(renderCard).join('')}</div>
      </div>
      <div id="hud-combo"></div>
      <div id="hud-banner"></div>
      <div id="hud-result"></div>
      ${hintsHtml}
      <button class="hud-pause-mini" id="btn-hud-pause">ESC · ${t('hud.hints.pause')}</button>
    `;

    hud.querySelector('#btn-hud-pause')?.addEventListener('click', () => {
      if (this.engine.getPhase() === 'finished') return;
      this.engine.setPaused(true);
      this.modal = 'pause';
      this.renderModalOnly();
    });

    const slots = new Map<number, { card: HTMLElement; fill: HTMLElement; lag: HTMLElement; hpNum: HTMLElement; bar: HTMLElement; koStamp: HTMLElement }>();
    hud.querySelectorAll<HTMLElement>('.hud-card').forEach((card) => {
      const fid = Number(card.dataset.fid);
      slots.set(fid, {
        card,
        fill: card.querySelector('.hp-fill')!,
        lag: card.querySelector('.hp-lag')!,
        hpNum: card.querySelector('.hp-num')!,
        bar: card.querySelector('.hp-bar')!,
        koStamp: card.querySelector('.hud-ko-stamp')!,
      });
    });

    this.hudRefs = {
      timer: hud.querySelector('#hud-timer') as HTMLElement,
      slots,
      comboHost: hud.querySelector('#hud-combo') as HTMLElement,
      bannerHost: hud.querySelector('#hud-banner') as HTMLElement,
      resultHost: hud.querySelector('#hud-result') as HTMLElement,
    };
    this.lastBannerSig = '';
    this.lastResultVisible = false;
    this.lastComboCount = 0;
  }
}
