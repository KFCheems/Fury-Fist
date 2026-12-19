import * as THREE from 'three';
import { ACTION_ALIASES } from '../game/constants';
import type { ActionData, LoadedRole, RoleDefinition, StageDefinition } from '../types';

export interface LoadedTextureInfo {
  texture: THREE.Texture;
  width: number;
  height: number;
}

class GameDataManager {
  private roles: RoleDefinition[] = [];
  private loadedRoles = new Map<string, LoadedRole>();
  private stages: StageDefinition[] = [];
  private textureCache = new Map<string, LoadedTextureInfo>();
  private pendingTextures = new Map<string, Promise<LoadedTextureInfo>>();
  private digitTextures = new Map<string, LoadedTextureInfo>();
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    const [rolesRes, stagesRes] = await Promise.all([
      fetch('./resources/data/roles.json').then((r) => r.json() as Promise<{ roles: RoleDefinition[] }>),
      fetch('./resources/data/stages.json').then((r) => r.json() as Promise<{ stages: StageDefinition[] }>),
    ]);
    this.roles = rolesRes.roles ?? [];
    this.stages = stagesRes.stages ?? [];

    // Preload all role JSON definitions + bitmap font digits
    await Promise.all([
      ...this.roles.map((role) => this.loadRole(role.id)),
      this.preloadDigits(),
    ]);
    this.initialized = true;
  }

  getRoles(): RoleDefinition[] {
    return this.roles;
  }

  getRoleDef(roleId: string): RoleDefinition | undefined {
    return this.roles.find((r) => r.id === roleId);
  }

  getStages(): StageDefinition[] {
    return this.stages;
  }

  getStage(stageId: string): StageDefinition {
    return this.stages.find((s) => s.id === stageId) ?? this.stages[0];
  }

  async loadRole(roleId: string): Promise<LoadedRole> {
    const cached = this.loadedRoles.get(roleId);
    if (cached) return cached;

    const def = this.getRoleDef(roleId) ?? this.roles[0];
    const res = await fetch(`./${def.action_data}`);
    const payload = (await res.json()) as { actions: Record<string, ActionData> };
    const actions: Record<string, ActionData> = {};
    for (const [key, val] of Object.entries(payload.actions ?? {})) {
      actions[key] = val;
    }
    for (const [alias, src] of Object.entries(ACTION_ALIASES)) {
      if (!actions[alias] && actions[src]) {
        actions[alias] = actions[src];
      }
    }
    const loaded: LoadedRole = { ...def, actions };
    this.loadedRoles.set(def.id, loaded);
    return loaded;
  }

  getLoadedRole(roleId: string): LoadedRole | undefined {
    return this.loadedRoles.get(roleId);
  }

  getAvatarUrl(roleId: string): string {
    return `./assets/extracted/main/avatar-${roleId}.png`;
  }

  getStagePreviewUrl(stageId: string): string {
    return `./assets/extracted/scenes/arenas/${stageId}.gif`;
  }

  getDigitTexture(key: string): LoadedTextureInfo | undefined {
    return this.digitTextures.get(key);
  }

  private async preloadDigits(): Promise<void> {
    const keys: string[] = [];
    for (let i = 0; i <= 9; i++) {
      keys.push(String(i));
      keys.push(`red-${i}`);
    }
    keys.push('x');
    await Promise.all(
      keys.map(async (k) => {
        try {
          const info = await this.loadTexture(`assets/extracted/font/${k}.png`);
          this.digitTextures.set(k, info);
        } catch {
          // ignore optional missing glyph
        }
      })
    );
  }

  async preloadRoleTextures(roleId: string): Promise<void> {
    const role = await this.loadRole(roleId);
    const paths = new Set<string>();
    for (const action of Object.values(role.actions)) {
      for (const frame of action.frames) {
        if (frame.texture) paths.add(frame.texture);
      }
    }
    await Promise.all(Array.from(paths).map((p) => this.loadTexture(p).catch(() => null)));
  }

  async preloadStageTextures(stage: StageDefinition): Promise<LoadedTextureInfo[]> {
    const frameCount = Math.max(1, stage.anim_frames ?? 1);
    const paths: string[] = [];
    if (frameCount > 1 && stage.anim_pattern) {
      for (let i = 0; i < frameCount; i++) {
        paths.push(stage.anim_pattern.replace('%d', String(i)));
      }
    } else {
      paths.push(stage.background);
    }
    const results = await Promise.allSettled(paths.map((p) => this.loadTexture(p)));
    return results
      .filter((r): r is PromiseFulfilledResult<LoadedTextureInfo> => r.status === 'fulfilled')
      .map((r) => r.value);
  }

  getTextureSync(relPath: string): LoadedTextureInfo | undefined {
    return this.textureCache.get(relPath);
  }

  loadTexture(relPath: string, retriesLeft = 1): Promise<LoadedTextureInfo> {
    const cached = this.textureCache.get(relPath);
    if (cached) return Promise.resolve(cached);
    const pending = this.pendingTextures.get(relPath);
    if (pending) return pending;

    const promise = new Promise<LoadedTextureInfo>((resolve, reject) => {
      const attempt = (left: number) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const tex = new THREE.Texture(img);
          tex.magFilter = THREE.NearestFilter;
          tex.minFilter = THREE.NearestFilter;
          tex.generateMipmaps = false;
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.needsUpdate = true;
          const info: LoadedTextureInfo = {
            texture: tex,
            width: img.naturalWidth || img.width,
            height: img.naturalHeight || img.height,
          };
          this.textureCache.set(relPath, info);
          this.pendingTextures.delete(relPath);
          resolve(info);
        };
        img.onerror = (err) => {
          if (left > 0) {
            setTimeout(() => attempt(left - 1), 160);
            return;
          }
          this.pendingTextures.delete(relPath);
          reject(err);
        };
        const base = relPath.startsWith('./') || relPath.startsWith('/') ? relPath : `./${relPath}`;
        img.src = left < retriesLeft ? `${base}?r=${Date.now()}` : base;
      };
      attempt(retriesLeft);
    });

    this.pendingTextures.set(relPath, promise);
    return promise;
  }
}

export const gameData = new GameDataManager();
