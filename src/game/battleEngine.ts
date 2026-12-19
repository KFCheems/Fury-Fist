import { audioEngine } from '../audio/audioEngine';
import { gameConfig } from '../config/gameConfig';
import { gameData } from '../data/gameData';
import { getStageTheme } from '../data/stageThemes';
import { t } from '../i18n/localization';
import { InputManager } from '../input/inputManager';
import type {
  BannerEvent,
  BattleHudSnapshot,
  BattleMode,
  BattleSession,
  BattleStatsSummary,
  BattleVfxEvent,
  FighterHudSnapshot,
  MineRuntimeState,
  StageDefinition,
} from '../types';
import { Fighter } from './fighter';
import { HD2DRenderer } from './renderer';

const FIXED_DT = 1 / 60;

export type HudListener = (snapshot: BattleHudSnapshot) => void;

export class BattleEngine {
  private renderer: HD2DRenderer;
  private input: InputManager;
  private onHud: HudListener;

  private rafId = 0;
  private lastTs = 0;
  private accumulator = 0;
  private running = false;
  private paused = false;

  private session: BattleSession | null = null;
  private stage: StageDefinition | null = null;
  private fighters: Fighter[] = [];
  private mines: MineRuntimeState[] = [];

  private phase: 'intro' | 'fighting' | 'ko' | 'finished' = 'intro';
  private phaseTimer = 0;
  private elapsedSec = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private timeScale = 1.0;
  private banner: BannerEvent | null = null;
  private bannerTimer = 0;
  private demoRestartTimer = 0;
  private hudEmitTimer = 0;
  private resultSummary: BattleStatsSummary | null = null;
  private pendingFightSfx = false;
  private sessionSeq = 0;

  constructor(canvas: HTMLCanvasElement, onHud: HudListener) {
    this.renderer = new HD2DRenderer(canvas);
    this.input = new InputManager();
    this.onHud = onHud;
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.renderer.resize();
  };

  getInputManager(): InputManager {
    return this.input;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  dispose(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
  }

  setPaused(paused: boolean): void {
    if (this.session?.isDemo) return;
    this.paused = paused;
    audioEngine.setPaused(paused);
    this.input.setEnabled(!paused);
    this.emitHud();
  }

  isPaused(): boolean {
    return this.paused;
  }

  getCurrentSession(): BattleSession | null {
    return this.session;
  }

  getPhase(): 'intro' | 'fighting' | 'ko' | 'finished' {
    return this.phase;
  }

  private loadingSession = false;

  async startSession(session: BattleSession): Promise<void> {
    const mySeq = ++this.sessionSeq;
    this.loadingSession = true;
    this.session = { ...session };
    this.paused = false;
    audioEngine.setPaused(false);
    audioEngine.setSlowMoDuck(false);
    this.input.setEnabled(!session.isDemo);

    // Clear old session fighters immediately so demo CPU units never bleed into battle HUD
    this.renderer.clearFighters();
    this.fighters = [];
    this.mines = [];
    this.elapsedSec = 0;
    this.resultSummary = null;
    this.banner = null;
    this.bannerTimer = 0;
    this.emitHud();

    this.stage = gameData.getStage(session.stageId);
    const theme = getStageTheme(this.stage.id);

    // Build roster
    const roster = this.buildRoster(session);
    await Promise.allSettled([
      this.renderer.loadStage(this.stage),
      ...roster.map((r) => gameData.preloadRoleTextures(r.roleId)),
    ]);
    if (mySeq !== this.sessionSeq) return;
    this.loadingSession = false;

    this.renderer.clearFighters();
    this.fighters = [];
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.timeScale = 1;
    this.elapsedSec = 0;
    this.demoRestartTimer = 0;
    this.resultSummary = null;

    const padX = theme.innerPaddingX ?? 28;
    const stageRect = {
      x: Math.max(this.stage.land_origin[0], padX),
      y: this.stage.land_origin[1],
      w: Math.max(200, this.stage.size[0] - padX * 2),
      h: this.stage.land_size[1],
    };

    const emit = (ev: BattleVfxEvent) => this.handleBattleEvent(ev);

    roster.forEach((entry, idx) => {
      const role = gameData.getLoadedRole(entry.roleId);
      if (!role) return;
      const f = new Fighter(
        idx + 1,
        role,
        stageRect,
        entry.controlMode,
        entry.controlSlot,
        entry.teamId,
        session.aiDifficulty,
        emit
      );
      this.fighters.push(f);
    });

    // Assign opponents
    for (const f of this.fighters) {
      f.opponents = this.fighters.filter((other) => {
        if (other === f) return false;
        if (session.mode === '2v2') return other.teamId !== f.teamId;
        return true;
      });
    }

    // Spawn positions
    const midX = stageRect.x + stageRect.w * 0.5;
    const baseY = stageRect.y + stageRect.h * 0.52;
    const spawns =
      this.fighters.length === 2
        ? [
            { x: midX - 150, y: baseY, facing: 1 },
            { x: midX + 150, y: baseY, facing: -1 },
          ]
        : [
            { x: midX - 190, y: baseY - 40, facing: 1 },
            { x: midX - 105, y: baseY + 34, facing: 1 },
            { x: midX + 190, y: baseY - 40, facing: -1 },
            { x: midX + 105, y: baseY + 34, facing: -1 },
          ];
    this.fighters.forEach((f, i) => {
      const sp = spawns[i % spawns.length];
      f.setSpawn(sp.x, sp.y, sp.facing);
    });

    // Initialize Arena 4 mine states
    this.mines = (theme.mines ?? []).map((m) => ({
      x: m.x,
      y: m.y,
      radius: m.radius,
      state: 'idle',
      timer: 0,
      armDuration: 1.05,
      cooldownDuration: 5.5,
    }));

    if (session.isDemo) {
      this.phase = 'fighting';
      this.banner = null;
      this.bannerTimer = 0;
      this.pendingFightSfx = false;
      audioEngine.stopBgm();
    } else {
      this.phase = 'intro';
      this.phaseTimer = 1.25;
      this.pendingFightSfx = true;
      this.showBanner({ textKey: 'banner.ready', tone: 'gold', duration: 0.95 });
      if (!session.muteAudio) {
        audioEngine.playSfx('start01', { gain: 0.72, pitchJitter: 0.01 });
        void audioEngine.playBgm(this.stage.bgm, false);
      }
    }

    this.emitHud();
  }

  private buildRoster(session: BattleSession): Array<{
    roleId: string;
    controlMode: 'human' | 'cpu' | 'dummy';
    controlSlot: number;
    teamId: number;
  }> {
    const allIds = gameData.getRoles().map((r) => r.id);
    const pickOthers = (exclude: string[], count: number) => {
      const pool = allIds.filter((id) => !exclude.includes(id));
      const out: string[] = [];
      let i = 0;
      while (out.length < count) {
        const src = pool.length > 0 ? pool : allIds;
        out.push(src[i % src.length]);
        i++;
      }
      return out;
    };

    if (session.isDemo) {
      const shuffled = [...allIds].sort(() => Math.random() - 0.5).slice(0, 4);
      return shuffled.map((id, i) => ({
        roleId: id,
        controlMode: 'cpu',
        controlSlot: 0,
        teamId: i < 2 ? 0 : 1,
      }));
    }

    if (session.mode === 'training') {
      const p1 = session.playerRoleId;
      const opp = session.cpuRoleIds?.[0] ?? pickOthers([p1], 1)[0];
      return [
        { roleId: p1, controlMode: 'human', controlSlot: 1, teamId: 0 },
        { roleId: opp, controlMode: 'dummy', controlSlot: 0, teamId: 1 },
      ];
    }

    if (session.mode === '1v1') {
      const p1 = session.playerRoleId;
      const opp = session.cpuRoleIds?.[0] ?? pickOthers([p1], 1)[0];
      return [
        { roleId: p1, controlMode: 'human', controlSlot: 1, teamId: 0 },
        { roleId: opp, controlMode: 'cpu', controlSlot: 0, teamId: 1 },
      ];
    }

    if (session.mode === 'local2p') {
      const p1 = session.playerRoleId;
      const p2 = session.player2RoleId ?? pickOthers([p1], 1)[0];
      return [
        { roleId: p1, controlMode: 'human', controlSlot: 1, teamId: 0 },
        { roleId: p2, controlMode: 'human', controlSlot: 2, teamId: 1 },
      ];
    }

    if (session.mode === '2v2') {
      const p1 = session.playerRoleId;
      const ally = session.partnerRoleId ?? pickOthers([p1], 1)[0];
      const enemies = session.enemyRoleIds?.length ? session.enemyRoleIds : pickOthers([p1, ally], 2);
      return [
        { roleId: p1, controlMode: 'human', controlSlot: 1, teamId: 0 },
        { roleId: ally, controlMode: 'cpu', controlSlot: 0, teamId: 0 },
        { roleId: enemies[0], controlMode: 'cpu', controlSlot: 0, teamId: 1 },
        { roleId: enemies[1] ?? enemies[0], controlMode: 'cpu', controlSlot: 0, teamId: 1 },
      ];
    }

    // Default: 4-player scuffle (FFA)
    const p1 = session.playerRoleId;
    const cpus = session.cpuRoleIds?.length ? session.cpuRoleIds : pickOthers([p1], 3);
    return [
      { roleId: p1, controlMode: 'human', controlSlot: 1, teamId: -1 },
      ...cpus.slice(0, 3).map((id) => ({
        roleId: id,
        controlMode: 'cpu' as const,
        controlSlot: 0,
        teamId: -1,
      })),
    ];
  }

  private showBanner(banner: BannerEvent): void {
    this.banner = banner;
    this.bannerTimer = banner.duration;
  }

  private handleBattleEvent(ev: BattleVfxEvent): void {
    if (ev.type === 'sfx') {
      if (!this.session?.muteAudio && !this.session?.isDemo) {
        audioEngine.playSfx(ev.key, { heavy: ev.heavy, pitchJitter: ev.pitchJitter });
      }
      return;
    }

    if (ev.type === 'hit' && !ev.isDefended) {
      if (ev.isFinalBlow) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.13);
        if (!this.session?.isDemo) {
          this.showBanner({ textKey: 'banner.final_blow', tone: 'gold', duration: 0.9 });
        }
      } else if (ev.effect === 'long_fly' || ev.isCrit) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.068);
      } else {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
      }
    } else if (ev.type === 'electric_zap') {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.075);
      if (!this.session?.muteAudio && !this.session?.isDemo) {
        audioEngine.playElectricZap();
      }
    } else if (ev.type === 'mine_explode') {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.095);
      if (!this.session?.muteAudio && !this.session?.isDemo) {
        audioEngine.playExplosion();
      }
    } else if (ev.type === 'ko') {
      this.hitstopTimer = 0.18;
      this.slowMoTimer = 1.25;
      this.timeScale = 0.28;
      if (!this.session?.isDemo) {
        audioEngine.setSlowMoDuck(true);
        this.showBanner({ textKey: 'banner.ko', tone: 'crimson', duration: 1.4 });
      }
    }

    this.renderer.handleEvent(ev, this.fighters);
  }

  private loop = (ts: number): void => {
    if (!this.running) return;
    const rawDt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    if (!this.paused) {
      // Update slow-mo timer in real time
      if (this.slowMoTimer > 0) {
        this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
        if (this.slowMoTimer <= 0) {
          this.timeScale = 1.0;
          audioEngine.setSlowMoDuck(false);
        }
      }

      // Hitstop freezes combat sim while allowing juicy camera shake & flashes to keep running!
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
        for (const f of this.fighters) f.tickVisualOnly(rawDt * 0.45);
      } else {
        this.accumulator += rawDt * this.timeScale;
        let subSteps = 0;
        while (this.accumulator >= FIXED_DT && subSteps < 4) {
          this.fixedUpdate(FIXED_DT);
          this.accumulator -= FIXED_DT;
          subSteps += 1;
        }
        this.input.consumeEdgeInputs();
      }

      // Banner timer ticks in real time
      if (this.bannerTimer > 0) {
        this.bannerTimer = Math.max(0, this.bannerTimer - rawDt);
        if (this.bannerTimer <= 0) this.banner = null;
      }

      // Render HD-2D scene
      this.renderer.render(rawDt, this.fighters, this.mines, Boolean(this.session?.isDemo));

      // Throttled HUD updates (~20-30Hz for crisp HP bar animation without DOM spam)
      this.hudEmitTimer -= rawDt;
      if (this.hudEmitTimer <= 0) {
        this.hudEmitTimer = 0.04;
        this.emitHud();
      }
    } else {
      // Keep scene rendered softly while paused
      this.renderer.render(0, this.fighters, this.mines, false);
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private fixedUpdate(dt: number): void {
    if (!this.session || !this.stage || this.loadingSession || this.fighters.length === 0) return;

    if (this.phase === 'intro') {
      this.phaseTimer -= dt;
      for (const f of this.fighters) f.tickVisualOnly(dt);
      if (this.phaseTimer <= 0.35 && this.pendingFightSfx) {
        this.pendingFightSfx = false;
        this.showBanner({ textKey: 'banner.fight', tone: 'gold', duration: 0.72 });
        if (!this.session.muteAudio) {
          audioEngine.playSfx('final_blow', { gain: 0.55, pitchJitter: 0.01 });
        }
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fighting';
      }
      return;
    }

    if (this.phase === 'finished') {
      if (this.session.loopDemo) {
        this.demoRestartTimer -= dt;
        if (this.demoRestartTimer <= 0) {
          void this.startSession({
            ...this.session,
            stageId: this.pickRandomStageId(),
          });
        }
      }
      for (const f of this.fighters) f.step(dt, null);
      return;
    }

    this.elapsedSec += dt;

    // Sample human inputs once per fixed tick
    const p1Input = this.input.sampleSlot(1);
    const p2Input = this.input.sampleSlot(2);

    for (const f of this.fighters) {
      if (f.controlMode === 'human') {
        f.step(dt, f.controlSlot === 2 ? p2Input : p1Input);
      } else {
        f.step(dt, null);
      }
    }

    // Interactive stage hazards (Arena 2 electric rails + Arena 4 active mines)
    const hazardsOn = this.session.stageHazards ?? gameConfig.get().stageHazards;
    if (hazardsOn && this.phase === 'fighting') {
      this.updateStageHazards(dt);
    }

    this.checkBattleEnd();
  }

  private updateStageHazards(dt: number): void {
    if (!this.stage || this.fighters.length === 0) return;
    const theme = getStageTheme(this.stage.id);

    // Arena 2: Electric side walls shock fighters shoved near edges
    if (theme.electricRails) {
      const padX = theme.innerPaddingX ?? 76;
      const leftBound = padX + 16;
      const rightBound = this.stage.size[0] - padX - 16;
      for (const f of this.fighters) {
        if (!f.canReceiveHazard()) continue;
        if (f.groundX <= leftBound && (f.vx < -30 || f.currentState === 'hit_fly' || f.currentState === 'hit')) {
          f.applyHazardShock(-1, 95);
        } else if (f.groundX >= rightBound && (f.vx > 30 || f.currentState === 'hit_fly' || f.currentState === 'hit')) {
          f.applyHazardShock(1, 95);
        }
      }
    }

    // Arena 4: Landmines arm when stepped on / slammed near, then detonate!
    if (this.mines.length > 0) {
      for (let i = 0; i < this.mines.length; i++) {
        const m = this.mines[i];
        if (m.state === 'cooldown') {
          m.timer -= dt;
          if (m.timer <= 0) m.state = 'idle';
          continue;
        }
        if (m.state === 'idle') {
          const triggered = this.fighters.some(
            (f) => !f.isDefeated() && f.zHeight < 18 && Math.hypot(f.groundX - m.x, f.groundY - m.y) < m.radius
          );
          if (triggered) {
            m.state = 'armed';
            m.timer = m.armDuration;
            this.renderer.handleEvent(
              { type: 'mine_arm', mineIndex: i, x: m.x, y: m.y, progress: 0 },
              this.fighters
            );
          }
        } else if (m.state === 'armed') {
          m.timer -= dt;
          if (m.timer <= 0) {
            m.state = 'cooldown';
            m.timer = m.cooldownDuration;
            this.renderer.handleEvent(
              { type: 'mine_explode', mineIndex: i, x: m.x, y: m.y },
              this.fighters
            );
            for (const f of this.fighters) {
              if (!f.isDefeated() && f.zHeight < 68 && Math.hypot(f.groundX - m.x, f.groundY - m.y) < 88) {
                f.applyHazardBlast(m.x, m.y, 175);
              }
            }
          }
        }
      }
    }
  }

  private checkBattleEnd(): void {
    if (!this.session || this.session.mode === 'training') return;

    const isTeam = this.session.mode === '2v2';
    const alive = this.fighters.filter((f) => !f.isDefeated());
    let ended = false;
    let isDraw = false;
    let isPlayerWin = false;
    let winner: Fighter | null = null;

    if (isTeam) {
      const t0 = alive.some((f) => f.teamId === 0);
      const t1 = alive.some((f) => f.teamId === 1);
      if (!t0 || !t1) {
        ended = true;
        if (!t0 && !t1) {
          isDraw = true;
        } else if (t0) {
          isPlayerWin = true;
          winner = alive.find((f) => f.teamId === 0) ?? alive[0] ?? null;
        } else {
          isPlayerWin = false;
          winner = alive.find((f) => f.teamId === 1) ?? alive[0] ?? null;
        }
      }
    } else {
      if (alive.length <= 1) {
        ended = true;
        if (alive.length === 0) {
          isDraw = true;
        } else {
          winner = alive[0];
          isPlayerWin = winner.controlMode === 'human' && winner.controlSlot === 1;
        }
      }
    }

    if (!ended) return;

    this.phase = 'finished';
    if (this.session.loopDemo) {
      this.demoRestartTimer = 2.0;
      return;
    }

    const winnerName = winner ? t(`role.name.${winner.role.id}`) : '';
    const winnerTag = winner ? this.getFighterTag(winner) : '';
    const summary: BattleStatsSummary = {
      winnerName,
      winnerRoleId: winner?.role.id ?? 'kunio',
      winnerTag,
      isDraw,
      isPlayerWin,
      elapsedSec: this.elapsedSec,
      stageId: this.session.stageId,
      mode: this.session.mode,
      fighters: this.buildFighterSnapshots(),
    };
    this.resultSummary = summary;

    if (!this.session.muteAudio) {
      audioEngine.stopBgm();
      audioEngine.playSfx(isDraw ? 'lost' : isTeam ? (isPlayerWin ? 'win' : 'lost') : winner?.controlMode === 'human' ? 'win' : 'lost', {
        pitchJitter: 0,
        gain: 0.9,
      });
    }

    if (isDraw) {
      this.showBanner({ textKey: 'banner.draw', tone: 'cyan', duration: 2.2 });
    } else if (isTeam) {
      this.showBanner({
        textKey: isPlayerWin ? 'banner.team_win' : 'banner.team_lose',
        tone: isPlayerWin ? 'gold' : 'crimson',
        duration: 2.2,
      });
    } else {
      this.showBanner({
        textKey: 'banner.wins',
        textOverride: t('banner.wins', { name: winnerName }),
        tone: isPlayerWin || winner?.controlMode === 'human' ? 'gold' : 'crimson',
        duration: 2.2,
      });
    }

    this.emitHud();
  }

  private pickRandomStageId(): string {
    const stages = gameData.getStages();
    if (stages.length === 0) return 'arena_1';
    return stages[Math.floor(Math.random() * stages.length)].id;
  }

  private getFighterTag(f: Fighter): string {
    if (f.controlMode === 'dummy') return t('hud.tag.dummy');
    if (f.controlSlot === 1) return t('hud.tag.p1');
    if (f.controlSlot === 2) return t('hud.tag.p2');
    if (this.session?.mode === '2v2') {
      return f.teamId === 0 ? t('hud.tag.ally') : t('hud.tag.enemy');
    }
    return t('hud.tag.cpu');
  }

  private buildFighterSnapshots(): FighterHudSnapshot[] {
    return this.fighters.map((f) => ({
      id: f.id,
      roleId: f.role.id,
      name: t(`role.name.${f.role.id}`),
      tag: this.getFighterTag(f),
      hp: f.hp,
      maxHp: f.maxHp,
      hpRatio: f.getHpRatio(),
      teamId: f.teamId,
      controlMode: f.controlMode,
      controlSlot: f.controlSlot,
      defeated: f.isDefeated(),
      state: f.currentState,
      accentColor: f.accentColor,
      damageDealt: f.damageDealt,
      kos: f.kos,
      maxCombo: f.maxCombo,
      currentCombo: f.currentCombo,
    }));
  }

  private emitHud(): void {
    if (!this.session) return;
    let bestCombo: BattleHudSnapshot['activeCombo'] = null;
    for (const f of this.fighters) {
      if (f.currentCombo >= 2 && f.comboTimer > 0) {
        if (!bestCombo || f.currentCombo > bestCombo.count || f.controlSlot > 0) {
          bestCombo = {
            fighterId: f.id,
            fighterName: t(`role.name.${f.role.id}`),
            count: f.currentCombo,
            accentColor: f.accentColor,
            timerRatio: Math.min(1, f.comboTimer / 2.4),
          };
        }
      }
    }

    this.onHud({
      phase: this.phase,
      mode: this.session.mode,
      stageId: this.session.stageId,
      elapsedSec: this.elapsedSec,
      paused: this.paused,
      isDemo: Boolean(this.session.isDemo),
      fighters: this.buildFighterSnapshots(),
      activeCombo: bestCombo,
      banner: this.banner,
      result: this.resultSummary,
    });
  }
}
