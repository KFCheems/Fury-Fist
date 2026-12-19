import { audioEngine } from '../audio/audioEngine';
import { DEFAULT_P1_KEYS, formatKeyCode, gameConfig, INPUT_ACTIONS } from '../config/gameConfig';
import { gameData } from '../data/gameData';
import { getStageTheme } from '../data/stageThemes';
import { FIGHTER_ACCENT_COLORS, FIGHTER_SIGNATURE_SKILLS, ROLE_ORDER } from '../game/constants';
import { BattleEngine } from '../game/battleEngine';
import { t } from '../i18n/localization';
import { defaultWsUrl, type NetLobbyState } from '../net/netProtocol';
import { OnlineClient, type OnlineStatus } from '../net/onlineClient';
import type {
  AiDifficulty,
  BattleHudSnapshot,
  BattleMode,
  BattleSession,
  BloomQuality,
  InputAction,
  TrainingTelemetry,
} from '../types';

type Screen = 'title' | 'select' | 'online' | 'battle';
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

  // WebSocket online lobby state
  private onlineClient: OnlineClient;
  private onlineUrl = defaultWsUrl();
  private onlineStatus: OnlineStatus = 'disconnected';
  private onlineError = '';
  private onlineNotice = '';
  private onlineJoinCode = '';
  private onlineLobby: NetLobbyState | null = null;
  private onlineRole: 'host' | 'guest' | null = null;
  private onlineCopied = false;
  private onlineCopyTimer = 0;
  private onlinePingMs: number | null = null;
  private lastOnlineSession: BattleSession | null = null;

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
    ping?: HTMLElement;
    slots?: Map<number, { card: HTMLElement; fill: HTMLElement; lag: HTMLElement; hpNum: HTMLElement; bar: HTMLElement; koStamp: HTMLElement }>;
    comboHost?: HTMLElement;
    bannerHost?: HTMLElement;
    resultHost?: HTMLElement;
    trainHitboxBtn?: HTMLButtonElement;
    trainFramesBtn?: HTMLButtonElement;
    trainDummyBtn?: HTMLButtonElement;
    trainMetrics?: HTMLElement;
    trainLog?: HTMLElement;
  } = {};
  private lastBannerSig = '';
  private lastResultVisible = false;
  private lastComboCount = 0;
  private lastTrainLogSig = '';
  private lastSnapshot: BattleHudSnapshot | null = null;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.root = uiRoot;
    this.engine = new BattleEngine(canvas, (snap) => this.onHudSnapshot(snap));
    this.onlineClient = new OnlineClient({
      onStatus: (status, err) => {
        this.onlineStatus = status;
        if (status === 'error' && err) {
          this.onlineError = t('net.connect_err');
        }
        if (status === 'disconnected' && this.screen === 'online' && !this.onlineLobby) {
          this.onlinePingMs = null;
        }
        if (this.screen === 'online') this.render();
      },
      onLobby: (lobby, role) => {
        this.onlineLobby = lobby;
        this.onlineRole = role;
        this.onlineError = '';
        this.onlineNotice = '';
        if (role === 'host') {
          this.selectedP1 = lobby.hostRole;
          this.selectedStage = lobby.stageId;
        } else {
          this.selectedP1 = lobby.guestRole;
        }
        if (this.screen === 'online') this.render();
      },
      onMatchStart: (payload) => {
        audioEngine.playUiTick('confirm');
        this.stopPreviewLoop();
        const session: BattleSession = {
          mode: 'online',
          stageId: payload.stageId,
          playerRoleId: payload.hostRole,
          player2RoleId: payload.guestRole,
          aiDifficulty: gameConfig.get().aiDifficulty,
          stageHazards: payload.hazards,
          onlineRole: payload.role,
        };
        this.lastOnlineSession = session;
        this.onlineRole = payload.role;
        this.selectedMode = 'online';
        this.startBattle(session);
      },
      onPeerLeft: () => {
        audioEngine.playUiTick('cancel');
        this.onlineNotice = t('net.peer_left');
        this.onlineError = '';
        if (this.screen === 'battle' && this.engine.getCurrentSession()?.mode === 'online') {
          this.lastOnlineSession = null;
          this.onlineClient.disconnect();
          this.onlineLobby = null;
          this.onlineRole = null;
          this.openOnline();
          return;
        }
        if (this.screen === 'online' && this.onlineLobby) {
          this.onlineLobby = { ...this.onlineLobby, hasGuest: false };
          if (this.onlineRole === 'guest') {
            this.onlineClient.disconnect();
            this.onlineLobby = null;
            this.onlineRole = null;
          }
          this.render();
        }
      },
      onRemoteInput: (input) => this.engine.applyRemoteInput(input),
      onRemoteState: (pkt) => this.engine.applyRemoteState(pkt),
      onRemoteVfx: (ev) => this.engine.applyRemoteVfx(ev),
      onRematch: () => {
        if (this.lastOnlineSession) {
          audioEngine.playUiTick('confirm');
          this.startBattle({ ...this.lastOnlineSession });
        }
      },
      onPing: (rttMs) => {
        this.onlinePingMs = rttMs;
        const lobbyPing = this.root.querySelector('#lobby-ping') as HTMLElement | null;
        if (lobbyPing) {
          lobbyPing.textContent = `${t('net.ping')} ${rttMs}ms`;
          lobbyPing.className = `net-ping-pill ${rttMs > 160 ? 'bad' : rttMs > 80 ? 'warn' : ''}`;
        }
      },
      onError: (message) => {
        audioEngine.playUiTick('cancel');
        this.onlineError = message;
        if (this.screen === 'online') this.render();
      },
    });
    this.engine.attachOnlineClient(this.onlineClient);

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
      else if (this.screen === 'title' || this.screen === 'select' || this.screen === 'online') this.render();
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
      if (this.screen === 'online') {
        e.preventDefault();
        audioEngine.playUiTick('cancel');
        this.leaveOnlineRoom();
        this.goToTitle();
        return;
      }
      if (this.screen === 'battle' && this.engine.getCurrentSession()?.mode === 'online') {
        e.preventDefault();
        audioEngine.playUiTick('cancel');
        this.leaveOnlineRoom();
        this.openOnline();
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

    // Training mode live hotkeys
    if (this.screen === 'battle' && this.modal === 'none' && !e.repeat && this.engine.getCurrentSession()?.mode === 'training') {
      if (e.code === 'KeyH') {
        e.preventDefault();
        audioEngine.playUiTick('select');
        this.engine.toggleHitboxes();
        return;
      }
      if (e.code === 'KeyT') {
        e.preventDefault();
        audioEngine.playUiTick('select');
        this.engine.cycleDummyMode();
        return;
      }
      if (e.code === 'KeyF') {
        e.preventDefault();
        audioEngine.playUiTick('select');
        this.engine.toggleFrameData();
        return;
      }
      if (e.code === 'KeyR') {
        e.preventDefault();
        audioEngine.playUiTick('confirm');
        this.engine.resetTraining();
        return;
      }
    }

    if (e.code === 'KeyR' && this.screen === 'battle' && (this.modal === 'pause' || this.engine.getPhase() === 'finished')) {
      e.preventDefault();
      if (this.engine.getCurrentSession()?.mode === 'online') {
        this.onlineClient.requestRematch();
      } else {
        this.restartBattle();
      }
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
    this.leaveOnlineRoom();
    this.screen = 'title';
    this.modal = 'none';
    this.hudBuiltKey = '';
    this.startTitleDemo();
    this.render();
  }

  private openSelect(mode?: BattleMode): void {
    audioEngine.playUiTick('confirm');
    this.leaveOnlineRoom();
    if (mode) this.selectedMode = mode;
    this.pickTargetSlot = 1;
    this.screen = 'select';
    this.modal = 'none';
    this.previewRoleId = this.selectedP1;
    this.render();
    this.startPreviewLoop();
  }

  private openOnline(): void {
    audioEngine.playUiTick('confirm');
    this.stopPreviewLoop();
    this.screen = 'online';
    this.modal = 'none';
    this.onlineError = '';
    this.hudBuiltKey = '';
    this.render();
  }

  private leaveOnlineRoom(): void {
    if (this.onlineCopyTimer) {
      window.clearTimeout(this.onlineCopyTimer);
      this.onlineCopyTimer = 0;
    }
    this.onlineCopied = false;
    this.onlineLobby = null;
    this.onlineRole = null;
    this.onlinePingMs = null;
    this.lastOnlineSession = null;
    if (this.onlineClient.isConnected() || this.onlineClient.getStatus() === 'connecting') {
      this.onlineClient.disconnect();
    }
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
    this.lastTrainLogSig = '';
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
    } else if (this.screen === 'online') {
      this.root.innerHTML = this.renderOnlineHtml();
      this.bindOnlineEvents();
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
            <button class="arcade-btn" data-act="online"><span>${t('menu.online')}</span><span class="arrow">▶</span></button>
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
        else if (act === 'online') this.openOnline();
        else if (act === 'training') this.openSelect('training');
        else if (act === 'movelist') this.openModal('help');
        else if (act === 'options') this.openModal('options');
      });
    });
  }

  private renderOnlineHtml(): string {
    const cfg = gameConfig.get();
    const roles = gameData.getRoles();
    const stages = gameData.getStages();
    const lobby = this.onlineLobby;
    const isHost = this.onlineRole === 'host';
    const pingClass =
      this.onlinePingMs == null ? '' : this.onlinePingMs > 160 ? 'bad' : this.onlinePingMs > 80 ? 'warn' : '';
    const pingBadge =
      this.onlinePingMs != null
        ? `<span class="net-ping-pill ${pingClass}" id="lobby-ping">${t('net.ping')} ${this.onlinePingMs}ms</span>`
        : `<span class="net-ping-pill" id="lobby-ping" style="opacity:0.55">${this.onlineStatus.toUpperCase()}</span>`;

    const peerCard = (label: string, roleId: string | null, ready: boolean) => {
      const c = roleId ? (FIGHTER_ACCENT_COLORS[roleId] ?? '#ff9d4d') : 'rgba(255,255,255,0.25)';
      const name = roleId ? t(`role.name.${roleId}`) : t('net.waiting');
      return `
        <div class="lobby-peer ${ready ? 'ready' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <span class="hud-tag ${label === t('net.host_tag') ? 'p1' : 'p2'}">${label}</span>
            <span style="font-size:11px;font-weight:800;color:${ready ? '#59e28c' : 'var(--ff-muted)'}">${ready ? 'READY' : 'WAIT'}</span>
          </div>
          <div style="display:flex;align-items:center;gap:10px;margin-top:4px">
            <div class="hud-avatar-wrap" style="--av-color:${c}">
              <span class="avatar-fallback">${roleId ? name.slice(0, 1) : '?'}</span>
              ${roleId ? `<img class="pixelated" src="${gameData.getAvatarUrl(roleId)}" alt="" onerror="this.style.display='none'" />` : ''}
            </div>
            <div>
              <div style="font-weight:800;font-size:18px;color:${ready ? '#fff8ea' : 'var(--ff-muted)'}">${name}</div>
              ${roleId ? `<div style="font-size:12px;color:var(--ff-amber)">${t(`role.title.${roleId}`)}</div>` : ''}
            </div>
          </div>
        </div>`;
    };

    const bodyHtml = !lobby
      ? `
        <div class="modal-panel wide" style="margin:auto;max-width:640px;width:100%">
          <h2 class="modal-title">${t('net.title')}</h2>
          <p class="mode-desc">${t('mode.desc.online')}</p>
          ${this.onlineError ? `<div class="lobby-error">${this.onlineError}</div>` : ''}
          ${this.onlineNotice ? `<div class="lobby-status">${this.onlineNotice}</div>` : ''}
          <div class="lobby-grid">
            <div>
              <div class="section-label"><span>${t('net.server_url')}</span></div>
              <input class="lobby-input" id="net-url-input" type="text" value="${this.onlineUrl}" placeholder="ws://127.0.0.1:8787" />
            </div>
            <div style="display:flex;gap:10px;align-items:center">
              <button class="go-btn" style="font-size:18px;padding:10px 26px;flex:1" id="btn-net-create" ${this.onlineStatus === 'connecting' ? 'disabled' : ''}>${t('net.create')}</button>
            </div>
            <div style="border-top:1px solid rgba(255,227,138,0.16);padding-top:12px">
              <div class="section-label"><span>${t('net.room_code')}</span></div>
              <div style="display:flex;gap:10px">
                <input class="lobby-input" id="net-code-input" type="text" maxlength="4" value="${this.onlineJoinCode}" placeholder="ABCD" style="text-transform:uppercase;letter-spacing:0.25em;text-align:center;max-width:170px" />
                <button class="arcade-btn primary" style="flex:1;justify-content:center" id="btn-net-join" ${this.onlineStatus === 'connecting' ? 'disabled' : ''}>${t('net.join')}</button>
              </div>
            </div>
            <p class="tip-line">Local relay: <code>npm run server</code> (port 8787) · Vite proxies <code>/ws</code> automatically.</p>
          </div>
        </div>`
      : `
        <div class="modal-panel wide" style="margin:auto;max-width:860px;width:100%">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:2px solid rgba(255,157,77,0.45);padding-bottom:8px">
            <h2 class="modal-title" style="border:none;padding:0">${t('net.title')}</h2>
            <span class="lobby-status">${isHost ? (lobby.hasGuest ? t('net.ready') : t('net.waiting')) : t('net.guest_wait')}</span>
          </div>
          ${this.onlineError ? `<div class="lobby-error">${this.onlineError}</div>` : ''}
          ${this.onlineNotice ? `<div class="lobby-status">${this.onlineNotice}</div>` : ''}
          <div class="lobby-code-card">
            <div>
              <div style="font-size:11px;font-weight:800;color:var(--ff-muted);letter-spacing:0.14em">${t('net.room_code')}</div>
              <div class="lobby-code-big">${lobby.code}</div>
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              <button class="chip-btn ${this.onlineCopied ? 'active' : ''}" id="btn-net-copy">${this.onlineCopied ? t('net.copied') : t('net.copy')}</button>
              <button class="pill-btn" id="btn-net-leave">${t('net.leave')}</button>
            </div>
          </div>
          <div class="lobby-peers">
            ${peerCard(t('net.host_tag'), lobby.hostRole, true)}
            ${peerCard(t('net.guest_tag'), lobby.hasGuest ? lobby.guestRole : null, lobby.hasGuest)}
          </div>
          <div>
            <div class="section-label"><span>${t('menu.select_fighter')} (${isHost ? t('net.host_tag') : t('net.guest_tag')})</span></div>
            <div class="roster-grid">
              ${roles
                .map((r) => {
                  const mine = (isHost ? lobby.hostRole : lobby.guestRole) === r.id;
                  const c = FIGHTER_ACCENT_COLORS[r.id] ?? '#ff9d4d';
                  return `<button class="fighter-card ${mine ? (isHost ? 'selected-p1' : 'selected-p2') : ''}" data-net-role="${r.id}" style="--card-accent:${c}">
                    ${mine ? `<div class="fc-badges"><span class="fc-badge ${isHost ? '' : 'p2'}">${isHost ? '1P' : '2P'}</span></div>` : ''}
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
            <div class="section-label">
              <span>${t('menu.select_stage')}</span>
              ${isHost ? `<button class="chip-btn ${lobby.hazards ? 'active' : ''}" id="btn-net-hazards">${t('menu.hazards')}: ${t(lobby.hazards ? 'menu.on' : 'menu.off')}</button>` : `<span class="tip-line">${t('menu.hazards')}: ${t(lobby.hazards ? 'menu.on' : 'menu.off')}</span>`}
            </div>
            <div class="stage-grid">
              ${stages
                .map((st) => {
                  const th = getStageTheme(st.id);
                  const active = lobby.stageId === st.id;
                  return `<button class="stage-card ${active ? 'selected' : ''}" data-net-stage="${st.id}" ${isHost ? '' : 'disabled style="opacity:0.75;cursor:default"'}>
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
            </div>
          </div>
          ${
            isHost
              ? `<div style="display:flex;justify-content:flex-end">
                  <button class="go-btn" id="btn-net-start" ${lobby.hasGuest ? '' : 'disabled style="opacity:0.45;cursor:not-allowed"'}>${t('net.start')}</button>
                </div>`
              : ''
          }
        </div>`;

    return `
      <div class="select-screen">
        <div class="select-header">
          <button class="pill-btn" id="btn-online-back">← ${t('menu.back')}</button>
          <div style="display:flex;align-items:center;gap:10px">
            <span class="hud-mode-label" style="font-size:15px">${t('mode.online')}</span>
            ${pingBadge}
          </div>
          <button class="pill-btn" id="btn-online-lang">${cfg.language === 'zh_CN' ? 'EN' : '中文'}</button>
        </div>
        <div style="flex:1;display:flex;overflow-y:auto;padding:10px 0">
          ${bodyHtml}
        </div>
      </div>`;
  }

  private bindOnlineEvents(): void {
    this.root.querySelector('#btn-online-back')?.addEventListener('click', () => {
      audioEngine.playUiTick('cancel');
      this.leaveOnlineRoom();
      this.goToTitle();
    });
    this.root.querySelector('#btn-online-lang')?.addEventListener('click', () => {
      audioEngine.playUiTick('select');
      gameConfig.toggleLanguage();
    });

    const urlInp = this.root.querySelector('#net-url-input') as HTMLInputElement | null;
    urlInp?.addEventListener('input', () => {
      this.onlineUrl = urlInp.value.trim();
    });
    const codeInp = this.root.querySelector('#net-code-input') as HTMLInputElement | null;
    codeInp?.addEventListener('input', () => {
      this.onlineJoinCode = codeInp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      codeInp.value = this.onlineJoinCode;
    });

    this.root.querySelector('#btn-net-create')?.addEventListener('click', async () => {
      audioEngine.playUiTick('confirm');
      this.onlineError = '';
      this.onlineNotice = '';
      const targetUrl = (urlInp?.value || this.onlineUrl || defaultWsUrl()).trim();
      this.onlineUrl = targetUrl;
      try {
        await this.onlineClient.connect(targetUrl);
        this.onlineClient.createRoom(
          this.selectedP1,
          this.selectedStage === 'random' ? 'arena_1' : this.selectedStage,
          gameConfig.get().stageHazards
        );
      } catch {
        this.onlineError = t('net.connect_err');
        if (this.screen === 'online') this.render();
      }
    });

    this.root.querySelector('#btn-net-join')?.addEventListener('click', async () => {
      const code = (codeInp?.value || this.onlineJoinCode).trim().toUpperCase();
      if (code.length < 4) {
        this.onlineError = `${t('net.room_code')} (4 chars)`;
        this.render();
        return;
      }
      audioEngine.playUiTick('confirm');
      this.onlineError = '';
      this.onlineNotice = '';
      const targetUrl = (urlInp?.value || this.onlineUrl || defaultWsUrl()).trim();
      this.onlineUrl = targetUrl;
      try {
        await this.onlineClient.connect(targetUrl);
        this.onlineClient.joinRoom(code, this.selectedP1);
      } catch {
        this.onlineError = t('net.connect_err');
        if (this.screen === 'online') this.render();
      }
    });

    this.root.querySelector('#btn-net-copy')?.addEventListener('click', () => {
      if (!this.onlineLobby) return;
      audioEngine.playUiTick('select');
      void navigator.clipboard?.writeText(this.onlineLobby.code).catch(() => {});
      this.onlineCopied = true;
      this.render();
      if (this.onlineCopyTimer) window.clearTimeout(this.onlineCopyTimer);
      this.onlineCopyTimer = window.setTimeout(() => {
        this.onlineCopied = false;
        if (this.screen === 'online') this.render();
      }, 1500);
    });

    this.root.querySelector('#btn-net-leave')?.addEventListener('click', () => {
      audioEngine.playUiTick('cancel');
      this.leaveOnlineRoom();
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-net-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const roleId = btn.dataset.netRole!;
        audioEngine.playUiTick('select');
        this.selectedP1 = roleId;
        this.onlineClient.updateLobby({ roleId });
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-net-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.onlineRole !== 'host') return;
        const stageId = btn.dataset.netStage!;
        audioEngine.playUiTick('select');
        this.selectedStage = stageId;
        this.onlineClient.updateLobby({ stageId });
      });
    });

    this.root.querySelector('#btn-net-hazards')?.addEventListener('click', () => {
      if (this.onlineRole !== 'host' || !this.onlineLobby) return;
      audioEngine.playUiTick('select');
      this.onlineClient.updateLobby({ hazards: !this.onlineLobby.hazards });
    });

    this.root.querySelector('#btn-net-start')?.addEventListener('click', () => {
      if (this.onlineRole !== 'host' || !this.onlineLobby?.hasGuest) return;
      audioEngine.playUiTick('confirm');
      this.onlineClient.startMatch();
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

    // Update online RTT ping pill
    if (this.hudRefs.ping && snap.mode === 'online') {
      const ping = snap.netPingMs ?? this.onlinePingMs;
      if (ping != null) {
        this.hudRefs.ping.textContent = `${t('net.ping')} ${ping}ms`;
        this.hudRefs.ping.className = `net-ping-pill ${ping > 160 ? 'bad' : ping > 80 ? 'warn' : ''}`;
      }
    }

    // Update training panel in-place
    if (snap.mode === 'training' && snap.training) {
      this.patchTrainingHud(snap.training);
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
          const winColor = FIGHTER_ACCENT_COLORS[r.winnerRoleId] ?? '#ff9d4d';
          this.hudRefs.resultHost.innerHTML = `
            <div class="modal-backdrop">
              <div class="modal-panel wide">
                <div class="result-hero">
                  <div class="hud-avatar-wrap" style="width:72px;height:72px;--av-color:${winColor}">
                    <span class="avatar-fallback" style="font-size:32px">${r.winnerName.slice(0, 1)}</span>
                    <img class="pixelated" src="${gameData.getAvatarUrl(r.winnerRoleId)}" alt="" onerror="this.style.display='none'" />
                  </div>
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
                  <button class="arcade-btn" style="justify-content:center" id="res-change">${r.mode === 'online' ? t('net.leave') : t('result.change')}</button>
                  <button class="arcade-btn" style="justify-content:center" id="res-menu">${t('result.menu')}</button>
                </div>
              </div>
            </div>`;
          this.hudRefs.resultHost.querySelector('#res-rematch')?.addEventListener('click', () => {
            if (r.mode === 'online') {
              audioEngine.playUiTick('confirm');
              this.onlineClient.requestRematch();
            } else {
              this.restartBattle();
            }
          });
          this.hudRefs.resultHost.querySelector('#res-change')?.addEventListener('click', () => {
            if (r.mode === 'online') {
              this.leaveOnlineRoom();
              this.openOnline();
            } else {
              this.openSelect(this.selectedMode);
            }
          });
          this.hudRefs.resultHost.querySelector('#res-menu')?.addEventListener('click', () => this.goToTitle());
        } else {
          this.hudRefs.resultHost.innerHTML = '';
        }
      }
    }
  }

  private patchTrainingHud(tr: TrainingTelemetry): void {
    if (this.hudRefs.trainHitboxBtn) {
      this.hudRefs.trainHitboxBtn.classList.toggle('active', tr.showHitboxes);
    }
    if (this.hudRefs.trainFramesBtn) {
      this.hudRefs.trainFramesBtn.classList.toggle('active', tr.showFrameData);
    }
    if (this.hudRefs.trainDummyBtn) {
      this.hudRefs.trainDummyBtn.textContent = `${t('train.dummy')}: ${t(`train.dummy.${tr.dummyMode}`)}`;
      this.hudRefs.trainDummyBtn.classList.toggle('active', tr.dummyMode !== 'stand');
    }
    if (this.hudRefs.trainMetrics) {
      const frameCells = tr.showFrameData
        ? `<div class="train-metric"><span>${t('train.state')}</span><strong style="font-size:13px">${tr.p1State}</strong></div>
           <div class="train-metric"><span>${t('train.frame')} / FPS</span><strong style="font-size:13px">${tr.p1Frame} · ${tr.fps}</strong></div>`
        : '';
      this.hudRefs.trainMetrics.innerHTML = `
        <div class="train-metric"><span>${t('train.combo_dmg')}</span><strong>${tr.comboDamage}</strong></div>
        <div class="train-metric"><span>${t('train.max_combo')}</span><strong>${tr.maxCombo}</strong></div>
        ${frameCells}`;
    }
    if (this.hudRefs.trainLog) {
      const sig = tr.moveLog.map((m) => m.id).join(',');
      if (sig !== this.lastTrainLogSig) {
        this.lastTrainLogSig = sig;
        this.hudRefs.trainLog.innerHTML = tr.moveLog
          .map(
            (entry) => `<div class="train-log-item ${entry.kind}" style="--log-c:${entry.color}">
              <span>${entry.label}</span>
              <span>${entry.damage > 0 ? `${entry.damage}` : ''}</span>
            </div>`
          )
          .join('');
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
          <span><span class="key-cap">ESC</span>${snap.mode === 'online' ? t('net.leave') : t('hud.hints.pause')}</span>
          ${snap.mode === 'local2p' ? `<span>| ${t('hud.hints.p2_info')}</span>` : ''}
        </div>`
      : '<div></div>';

    const trainingPanelHtml =
      snap.mode === 'training'
        ? `<div class="training-panel" id="hud-training">
            <div class="training-head">
              <span>${t('train.title')}</span>
              <button class="train-btn" id="btn-train-reset" style="padding:2px 8px;font-size:11px">${t('train.reset')}</button>
            </div>
            <div class="train-actions">
              <button class="train-btn" id="btn-train-hitbox">${t('train.hitbox')}</button>
              <button class="train-btn" id="btn-train-frames">${t('train.frames')}</button>
            </div>
            <button class="train-btn" id="btn-train-dummy">${t('train.dummy')}</button>
            <div class="train-metrics" id="train-metrics"></div>
            <div class="train-head" style="border:none;padding:0;font-size:11px;color:var(--ff-muted)"><span>${t('train.log')}</span></div>
            <div class="train-log" id="train-log"></div>
          </div>`
        : '';

    const pingHtml =
      snap.mode === 'online'
        ? `<span class="net-ping-pill" id="hud-ping">${t('net.ping')} ${snap.netPingMs ?? this.onlinePingMs ?? '--'}ms</span>`
        : '';

    hud.innerHTML = `
      <div class="hud-top">
        <div class="hud-side left">${leftFighters.map(renderCard).join('')}</div>
        <div class="hud-center">
          <span class="hud-mode-label">${t(`mode.${snap.mode}`)}${snap.netRole ? ` · ${snap.netRole.toUpperCase()}` : ''}</span>
          <span class="hud-timer" id="hud-timer">0:00</span>
          ${pingHtml}
        </div>
        <div class="hud-side right">${rightFighters.map(renderCard).join('')}</div>
      </div>
      ${trainingPanelHtml}
      <div id="hud-combo"></div>
      <div id="hud-banner"></div>
      <div id="hud-result"></div>
      ${hintsHtml}
      <button class="hud-pause-mini" id="btn-hud-pause">ESC · ${snap.mode === 'online' ? t('net.leave') : t('hud.hints.pause')}</button>
    `;

    hud.querySelector('#btn-hud-pause')?.addEventListener('click', () => {
      if (snap.mode === 'online') {
        audioEngine.playUiTick('cancel');
        this.leaveOnlineRoom();
        this.openOnline();
        return;
      }
      if (this.engine.getPhase() === 'finished') return;
      this.engine.setPaused(true);
      this.modal = 'pause';
      this.renderModalOnly();
    });

    if (snap.mode === 'training') {
      hud.querySelector('#btn-train-hitbox')?.addEventListener('click', () => {
        audioEngine.playUiTick('select');
        this.engine.toggleHitboxes();
      });
      hud.querySelector('#btn-train-frames')?.addEventListener('click', () => {
        audioEngine.playUiTick('select');
        this.engine.toggleFrameData();
      });
      hud.querySelector('#btn-train-dummy')?.addEventListener('click', () => {
        audioEngine.playUiTick('select');
        this.engine.cycleDummyMode();
      });
      hud.querySelector('#btn-train-reset')?.addEventListener('click', () => {
        audioEngine.playUiTick('confirm');
        this.engine.resetTraining();
      });
    }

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
      ping: (hud.querySelector('#hud-ping') as HTMLElement | null) ?? undefined,
      slots,
      comboHost: hud.querySelector('#hud-combo') as HTMLElement,
      bannerHost: hud.querySelector('#hud-banner') as HTMLElement,
      resultHost: hud.querySelector('#hud-result') as HTMLElement,
      trainHitboxBtn: (hud.querySelector('#btn-train-hitbox') as HTMLButtonElement | null) ?? undefined,
      trainFramesBtn: (hud.querySelector('#btn-train-frames') as HTMLButtonElement | null) ?? undefined,
      trainDummyBtn: (hud.querySelector('#btn-train-dummy') as HTMLButtonElement | null) ?? undefined,
      trainMetrics: (hud.querySelector('#train-metrics') as HTMLElement | null) ?? undefined,
      trainLog: (hud.querySelector('#train-log') as HTMLElement | null) ?? undefined,
    };
    this.lastBannerSig = '';
    this.lastResultVisible = false;
    this.lastComboCount = 0;
    this.lastTrainLogSig = '';
  }
}
