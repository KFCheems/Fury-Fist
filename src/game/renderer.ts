import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { gameConfig } from '../config/gameConfig';
import { gameData } from '../data/gameData';
import { getStageTheme, type StageTheme } from '../data/stageThemes';
import type { BattleVfxEvent, MineRuntimeState, RenderFighterView, StageDefinition } from '../types';
import {
  AFTERIMAGE_FRAGMENT_SHADER,
  FIGHTER_FRAGMENT_SHADER,
  FIGHTER_VERTEX_SHADER,
  FLOOR_SHIMMER_FRAGMENT_SHADER,
  FURY_POST_SHADER,
  REFLECTION_FRAGMENT_SHADER,
  SHAFT_FRAGMENT_SHADER,
  SHOCKWAVE_FRAGMENT_SHADER,
  SKY_FRAGMENT_SHADER,
  SKY_VERTEX_SHADER,
  SLASH_ARC_FRAGMENT_SHADER,
  STARBURST_FRAGMENT_SHADER,
} from './shaders';

interface FighterVisual {
  group: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
  reflection: THREE.Mesh;
  reflectionMat: THREE.ShaderMaterial;
  shadow: THREE.Mesh;
  ring: THREE.Mesh;
  hitBoxMesh: THREE.Mesh;
  hitBoxEdges: THREE.LineSegments;
  atkBoxMesh: THREE.Mesh;
  atkBoxEdges: THREE.LineSegments;
  lastTexture: THREE.Texture | null;
}

interface AfterimageItem {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
}

interface DynamicParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: THREE.Color;
  drag: number;
}

interface AmbientParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  phase: number;
  color: THREE.Color;
}

interface RingFx {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface BurstFx {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  scale: number;
  rotSpeed: number;
}

interface DamagePopup {
  group: THREE.Group;
  life: number;
  maxLife: number;
  vy: number;
  baseScale: number;
  targetId: number;
  totalDamage: number;
  isCrit: boolean;
  isHazard: boolean;
}

interface MineVisual {
  ring: THREE.Mesh;
  core: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
  x: number;
  y: number;
}

const MAX_DYNAMIC_PARTICLES = 420;
const MAX_AMBIENT_PARTICLES = 160;
const DEPTH_SCALE = 0.24;

function createSoftCircleTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.45, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createRingIndicatorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 64);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(64, 32, 54, 24, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(64, 32, 42, 18, 0, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class HD2DRenderer {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private postPass: ShaderPass;

  private stageGroup = new THREE.Group();
  private fightersGroup = new THREE.Group();
  private fxGroup = new THREE.Group();
  private damageGroup = new THREE.Group();

  private skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private stagePlane: THREE.Mesh;
  private stageMat: THREE.MeshBasicMaterial;
  private stageFloorGlow: THREE.Mesh;
  private stageFloorMat: THREE.ShaderMaterial;
  private shaftMeshes: THREE.Mesh[] = [];
  private showHitboxes = false;
  private lightningLines: THREE.Line[] = [];
  private mineVisuals: MineVisual[] = [];
  private beaconMeshes: Array<{ mesh: THREE.Mesh; phase: number }> = [];

  private stageFrames: THREE.Texture[] = [];
  private stageAnimTimer = 0;
  private stageAnimIndex = 0;
  private stageAnimInterval = 0.28;
  private stageW = 992;
  private stageH = 352;
  private landMidY = 270;
  private theme: StageTheme = getStageTheme('arena_1');

  private fighterVisuals = new Map<number, FighterVisual>();
  private afterimages: AfterimageItem[] = [];
  private ringFxPool: RingFx[] = [];
  private burstFxPool: BurstFx[] = [];
  private damagePopups: DamagePopup[] = [];

  private particleMesh: THREE.InstancedMesh;
  private dynamicParticles: DynamicParticle[] = [];
  private ambientMesh: THREE.InstancedMesh;
  private ambientParticles: AmbientParticle[] = [];

  private shadowTex: THREE.CanvasTexture;
  private ringTex: THREE.CanvasTexture;
  private sharedQuad = new THREE.PlaneGeometry(1, 1);
  private dummy = new THREE.Object3D();

  // Camera state
  private camTargetX = 0;
  private camTargetY = 176;
  private camDist = 520;
  private shakeAmount = 0;
  private shakeDirX = 0;
  private shakeDirY = 0;
  private chromaticAmount = 0;
  private flashAmount = 0;
  private flashColor = new THREE.Color('#ffe8a3');
  private speedLinesAmount = 0;
  private koZoomTimer = 0;
  private koFocusX = 0;
  private koFocusY = 120;
  private elapsedTime = 0;
  private waterfallTimer = 0;
  private electricSparkTimer = 0;
  private lightningRefreshTimer = 0;
  private width = 1280;
  private height = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#140706');

    this.camera = new THREE.PerspectiveCamera(34, 16 / 9, 10, 4000);
    this.camera.position.set(0, 185, 560);

    // Sky gradient backdrop
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTopColor: { value: new THREE.Color('#160908') },
        uBottomColor: { value: new THREE.Color('#3e1810') },
        uAccentColor: { value: new THREE.Color('#ff7a33') },
        uTime: { value: 0 },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(3600, 1800), this.skyMat);
    this.skyMesh.position.set(0, 180, -320);
    this.skyMesh.renderOrder = -100;
    this.scene.add(this.skyMesh);

    // Main pixel-art stage backdrop plane
    this.stageMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: false,
      side: THREE.FrontSide,
    });
    this.stagePlane = new THREE.Mesh(new THREE.PlaneGeometry(992, 352), this.stageMat);
    this.stagePlane.position.set(0, 176, -42);
    this.stagePlane.renderOrder = -20;
    this.stageGroup.add(this.stagePlane);

    // Animated reflective floor sheen & water caustics apron beneath the arena
    this.stageFloorMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#e8792f') },
        uTime: { value: 0 },
        uIntensity: { value: 0.45 },
        uRippleSpeed: { value: 1.8 },
      },
      vertexShader: FIGHTER_VERTEX_SHADER,
      fragmentShader: FLOOR_SHIMMER_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.stageFloorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1400, 220), this.stageFloorMat);
    this.stageFloorGlow.rotation.x = -Math.PI / 2;
    this.stageFloorGlow.position.set(0, -1, 18);
    this.stageFloorGlow.renderOrder = -15;
    this.stageGroup.add(this.stageFloorGlow);

    this.scene.add(this.stageGroup);
    this.scene.add(this.fightersGroup);
    this.scene.add(this.fxGroup);
    this.scene.add(this.damageGroup);

    this.shadowTex = createSoftCircleTexture('rgba(8,2,2,0.72)', 'rgba(8,2,2,0)');
    this.ringTex = createRingIndicatorTexture();

    // Dynamic VFX particle pool (InstancedMesh)
    const pGeo = new THREE.PlaneGeometry(1, 1);
    const pMat = new THREE.MeshBasicMaterial({
      map: createSoftCircleTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexColors: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_DYNAMIC_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.renderOrder = 40;
    this.fxGroup.add(this.particleMesh);
    for (let i = 0; i < MAX_DYNAMIC_PARTICLES; i++) {
      this.dynamicParticles.push({
        active: false,
        x: 0,
        y: -9999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        life: 0,
        maxLife: 1,
        gravity: 0,
        color: new THREE.Color(1, 1, 1),
        drag: 1,
      });
      this.dummy.position.set(0, -9999, 0);
      this.dummy.scale.set(0.001, 0.001, 0.001);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, new THREE.Color(1, 1, 1));
    }

    // Ambient stage particle pool (InstancedMesh)
    const aMat = new THREE.MeshBasicMaterial({
      map: createSoftCircleTexture('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: 0.72,
    });
    this.ambientMesh = new THREE.InstancedMesh(pGeo, aMat, MAX_AMBIENT_PARTICLES);
    this.ambientMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ambientMesh.frustumCulled = false;
    this.ambientMesh.renderOrder = 25;
    this.fxGroup.add(this.ambientMesh);

    // Post-processing pipeline (Render -> Selective HDR Bloom -> Fury FX -> sRGB OutputPass)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.36, 0.45, 0.98);
    this.composer.addPass(this.bloomPass);
    this.postPass = new ShaderPass(FURY_POST_SHADER);
    this.postPass.uniforms.uFlashColor.value = new THREE.Color('#ffe8a3');
    this.composer.addPass(this.postPass);
    this.composer.addPass(new OutputPass());

    this.resize();
    this.applyQuality();
    gameConfig.subscribe(() => this.applyQuality());
  }

  private applyQuality(): void {
    const q = gameConfig.get().bloomQuality;
    if (q === 'high') {
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.38;
      this.bloomPass.radius = 0.46;
      this.bloomPass.threshold = 0.98;
    } else if (q === 'balanced') {
      this.bloomPass.enabled = true;
      this.bloomPass.strength = 0.22;
      this.bloomPass.radius = 0.34;
      this.bloomPass.threshold = 1.05;
    } else {
      this.bloomPass.enabled = false;
    }
  }

  resize(): void {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    this.width = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
  }

  async loadStage(stage: StageDefinition): Promise<void> {
    this.theme = getStageTheme(stage.id);
    this.stageW = stage.size[0];
    this.stageH = stage.size[1];
    this.landMidY = stage.land_origin[1] + stage.land_size[1] * 0.5;
    this.stageAnimInterval = stage.anim_interval ?? 0.28;
    this.stageAnimIndex = 0;
    this.stageAnimTimer = 0;

    // Reset stage visual props and clear any stale previous stage texture immediately
    this.clearStageProps();
    this.stageFrames = [];
    this.stageMat.map = null;
    this.stageMat.color.set('#1a1012');
    this.stageMat.needsUpdate = true;

    // Update sky and background mood
    this.scene.background = new THREE.Color(this.theme.skyTop);
    this.skyMat.uniforms.uTopColor.value.set(this.theme.skyTop);
    this.skyMat.uniforms.uBottomColor.value.set(this.theme.skyBottom);
    this.skyMat.uniforms.uAccentColor.value.set(this.theme.accentColor);

    // Load animated frames (with fallback to static stage.background)
    let loaded = await gameData.preloadStageTextures(stage);
    if (loaded.length === 0) {
      try {
        loaded = [await gameData.loadTexture(stage.background)];
      } catch {
        loaded = [];
      }
    }
    this.stageFrames = loaded.map((l) => l.texture);
    this.stagePlane.geometry.dispose();
    this.stagePlane.geometry = new THREE.PlaneGeometry(this.stageW, this.stageH);
    this.stagePlane.position.set(0, this.stageH * 0.5, -42);
    if (this.stageFrames.length > 0) {
      this.stageMat.map = this.stageFrames[0];
      this.stageMat.color.set('#ffffff');
      this.stageMat.needsUpdate = true;
    }

    // Floor reflective sheen & animated caustic shader configured per stage
    this.stageFloorMat.uniforms.uColor.value.set(this.theme.floorGlowColor);
    this.stageFloorMat.uniforms.uIntensity.value = this.theme.id === 'arena_6' ? 0.95 : this.theme.id === 'arena_2' || this.theme.id === 'arena_5' ? 0.72 : 0.42;
    this.stageFloorMat.uniforms.uRippleSpeed.value = this.theme.id === 'arena_6' ? 3.4 : this.theme.id === 'arena_2' ? 2.8 : 1.4;
    this.stageFloorGlow.position.set(0, -2, 18);

    // Build volumetric god-ray light shafts
    for (let i = 0; i < this.theme.shafts.length; i++) {
      const sh = this.theme.shafts[i];
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(sh.color) },
          uOpacity: { value: sh.opacity },
          uTime: { value: 0 },
          uSeed: { value: i * 1.9 },
        },
        vertexShader: FIGHTER_VERTEX_SHADER,
        fragmentShader: SHAFT_FRAGMENT_SHADER,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sh.width, this.stageH * 1.45), mat);
      mesh.position.set((sh.xNorm - 0.5) * this.stageW, this.stageH * 0.52, -24 + i * 0.5);
      mesh.rotation.z = sh.angle;
      mesh.renderOrder = -8;
      this.stageGroup.add(mesh);
      this.shaftMeshes.push(mesh);
    }

    // Arena 2: 3D crackling electric lightning bolts on both side rails
    if (this.theme.electricRails) {
      const rails = this.theme.electricRails;
      for (const sideX of [rails.leftX, rails.rightX]) {
        for (let b = 0; b < 2; b++) {
          const pts: THREE.Vector3[] = [];
          for (let s = 0; s <= 12; s++) pts.push(new THREE.Vector3(0, 0, 0));
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const mat = new THREE.LineBasicMaterial({
            color: b === 0 ? '#a8ffff' : '#00f2ff',
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
          });
          const line = new THREE.Line(geo, mat);
          line.userData = { sideX, seed: b * 3.7 };
          line.renderOrder = 22;
          this.stageGroup.add(line);
          this.lightningLines.push(line);
        }
      }
      this.rebuildLightning();
    }

    // Arena 3: pulsing industrial warning beacons
    if (this.theme.conveyorGlows) {
      for (let i = 0; i < this.theme.conveyorGlows.length; i++) {
        const g = this.theme.conveyorGlows[i];
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(110, 110),
          new THREE.MeshBasicMaterial({
            map: createSoftCircleTexture('rgba(255,255,255,0.85)', 'rgba(255,255,255,0)'),
            color: g.color,
            transparent: true,
            opacity: 0.32,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        m.position.set((g.xNorm - 0.5) * this.stageW, (1 - g.yNorm) * this.stageH, -30);
        m.renderOrder = -6;
        this.stageGroup.add(m);
        this.beaconMeshes.push({ mesh: m, phase: i * 2.1 });
      }
    }

    // Arena 4: pixel-accurate glowing mine beacons & arming rings
    if (this.theme.mines) {
      for (const mine of this.theme.mines) {
        const wy = this.stageH - mine.y;
        const wx = mine.x - this.stageW * 0.5;
        const wz = (mine.y - this.landMidY) * DEPTH_SCALE - 10;

        const coreMat = new THREE.MeshBasicMaterial({
          color: '#ff3b1f',
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const core = new THREE.Mesh(new THREE.CircleGeometry(7, 16), coreMat);
        core.position.set(wx, wy + 2, wz);
        core.renderOrder = -4;

        const ringMat = new THREE.MeshBasicMaterial({
          map: this.ringTex,
          color: '#ff7043',
          transparent: true,
          opacity: 0.35,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(new THREE.PlaneGeometry(54, 24), ringMat);
        ring.position.set(wx, wy - 1, wz - 0.5);
        ring.renderOrder = -5;

        this.stageGroup.add(ring);
        this.stageGroup.add(core);
        this.mineVisuals.push({ ring, core, ringMat, coreMat, x: mine.x, y: mine.y });
      }
    }

    // Initialize ambient stage particles
    this.initAmbientParticles();

    // Reset camera
    this.camTargetX = 0;
    this.camTargetY = this.stageH * 0.48;
    this.camDist = this.computeBaseCameraDist();
    this.koZoomTimer = 0;
  }

  private clearStageProps(): void {
    for (const m of this.shaftMeshes) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      this.stageGroup.remove(m);
    }
    this.shaftMeshes = [];

    for (const l of this.lightningLines) {
      l.geometry.dispose();
      (l.material as THREE.Material).dispose();
      this.stageGroup.remove(l);
    }
    this.lightningLines = [];

    for (const b of this.beaconMeshes) {
      b.mesh.geometry.dispose();
      (b.mesh.material as THREE.Material).dispose();
      this.stageGroup.remove(b.mesh);
    }
    this.beaconMeshes = [];

    for (const mv of this.mineVisuals) {
      mv.ring.geometry.dispose();
      mv.core.geometry.dispose();
      mv.ringMat.dispose();
      mv.coreMat.dispose();
      this.stageGroup.remove(mv.ring);
      this.stageGroup.remove(mv.core);
    }
    this.mineVisuals = [];
  }

  private initAmbientParticles(): void {
    this.ambientParticles = [];
    const c1 = new THREE.Color(this.theme.particleColor);
    const c2 = new THREE.Color(this.theme.particleColorAlt);
    const count = Math.min(MAX_AMBIENT_PARTICLES, this.theme.particleCount);
    for (let i = 0; i < MAX_AMBIENT_PARTICLES; i++) {
      if (i >= count) {
        this.dummy.position.set(0, -9999, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.ambientMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const mixC = c1.clone().lerp(c2, Math.random());
      const ap: AmbientParticle = {
        x: (Math.random() - 0.5) * (this.stageW + 180),
        y: Math.random() * (this.stageH + 60),
        z: -32 + Math.random() * 88,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 3 + Math.random() * 5,
        phase: Math.random() * Math.PI * 2,
        color: mixC,
      };
      switch (this.theme.particleKind) {
        case 'snow':
          ap.vx = -14 - Math.random() * 22;
          ap.vy = -26 - Math.random() * 28;
          ap.size = 3 + Math.random() * 4.5;
          break;
        case 'mist':
          ap.vx = 6 + Math.random() * 14;
          ap.vy = 18 + Math.random() * 26;
          ap.size = 10 + Math.random() * 16;
          break;
        case 'ember':
          ap.vx = 10 + Math.random() * 24;
          ap.vy = 26 + Math.random() * 38;
          ap.size = 3 + Math.random() * 4.5;
          break;
        case 'electric_spark':
          ap.vx = (Math.random() - 0.5) * 40;
          ap.vy = 10 + Math.random() * 30;
          ap.size = 2.5 + Math.random() * 4;
          break;
        case 'leaf_firefly':
          ap.vx = -12 + Math.random() * 24;
          ap.vy = -8 + Math.random() * 16;
          ap.size = 4 + Math.random() * 5.5;
          break;
        default:
          ap.vx = -8 + Math.random() * 16;
          ap.vy = 6 + Math.random() * 14;
          ap.size = 3.5 + Math.random() * 6;
      }
      this.ambientParticles.push(ap);
      this.ambientMesh.setColorAt(i, mixC);
    }
    if (this.ambientMesh.instanceColor) this.ambientMesh.instanceColor.needsUpdate = true;
  }

  setShowHitboxes(enabled: boolean): void {
    this.showHitboxes = enabled;
  }

  clearFighters(): void {
    for (const fv of this.fighterVisuals.values()) {
      fv.mesh.geometry.dispose();
      fv.material.dispose();
      fv.reflection.geometry.dispose();
      fv.reflectionMat.dispose();
      fv.shadow.geometry.dispose();
      (fv.shadow.material as THREE.Material).dispose();
      fv.ring.geometry.dispose();
      (fv.ring.material as THREE.Material).dispose();
      fv.hitBoxMesh.geometry.dispose();
      (fv.hitBoxMesh.material as THREE.Material).dispose();
      fv.hitBoxEdges.geometry.dispose();
      (fv.hitBoxEdges.material as THREE.Material).dispose();
      fv.atkBoxMesh.geometry.dispose();
      (fv.atkBoxMesh.material as THREE.Material).dispose();
      fv.atkBoxEdges.geometry.dispose();
      (fv.atkBoxEdges.material as THREE.Material).dispose();
      this.fightersGroup.remove(fv.group);
    }
    this.fighterVisuals.clear();

    for (const ai of this.afterimages) {
      ai.mesh.geometry.dispose();
      ai.mat.dispose();
      this.fxGroup.remove(ai.mesh);
    }
    this.afterimages = [];

    for (const dp of this.damagePopups) {
      this.disposeGroup(dp.group);
      this.damageGroup.remove(dp.group);
    }
    this.damagePopups = [];
  }

  private ensureFighterVisual(f: RenderFighterView): FighterVisual {
    const existing = this.fighterVisuals.get(f.id);
    if (existing) return existing;

    const group = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 32, 1 / 56) },
        uFlipX: { value: 0 },
        uFlash: { value: 0 },
        uFlashColor: { value: new THREE.Color('#fff5d6') },
        uRimColor: { value: new THREE.Color(this.theme.rimLightColor) },
        uRimStrength: { value: this.theme.rimLightStrength },
        uAuraColor: { value: new THREE.Color(f.accentColor) },
        uAuraStrength: { value: 0 },
        uAmbientTint: { value: new THREE.Color(this.theme.ambientTint) },
        uOpacity: { value: 1 },
        uDefeated: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: FIGHTER_VERTEX_SHADER,
      fragmentShader: FIGHTER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(40, 56), mat);
    mesh.renderOrder = 10;

    // Planar mirrored floor reflection mesh with stage-tailored ripple & vertical fade shader
    const reflectionMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: null },
        uFlipX: { value: 0 },
        uTint: { value: new THREE.Color(this.theme.reflectionTint) },
        uStrength: { value: this.theme.reflectionStrength },
        uRipple: { value: this.theme.reflectionRipple },
        uHeightFade: { value: 1 },
        uTime: { value: 0 },
      },
      vertexShader: FIGHTER_VERTEX_SHADER,
      fragmentShader: REFLECTION_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const reflection = new THREE.Mesh(new THREE.PlaneGeometry(40, 56), reflectionMat);
    reflection.renderOrder = 1;

    // Ground contact shadow
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(54, 18), shadowMat);
    shadow.renderOrder = 2;

    // Player / Ally / Enemy floor indicator ring
    const ringColor =
      f.controlSlot === 1
        ? '#ffd56f'
        : f.controlSlot === 2
          ? '#4fd1ff'
          : f.teamId === 0
            ? '#47d9ff'
            : f.controlMode === 'dummy'
              ? '#a3a8b8'
              : f.accentColor;
    const ringMat = new THREE.MeshBasicMaterial({
      map: this.ringTex,
      color: ringColor,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: f.controlSlot > 0 ? 0.78 : 0.28,
    });
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(52, 20), ringMat);
    ring.renderOrder = 3;

    // Training Mode 3D Hitbox (emerald) & Attackbox (crimson) overlays
    const boxGeo = new THREE.PlaneGeometry(1, 1);
    const hitBoxMesh = new THREE.Mesh(
      boxGeo,
      new THREE.MeshBasicMaterial({
        color: '#46f08c',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const hitBoxEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo),
      new THREE.LineBasicMaterial({ color: '#59ff9c', transparent: true, opacity: 0.92 })
    );
    hitBoxMesh.renderOrder = 50;
    hitBoxEdges.renderOrder = 51;
    hitBoxMesh.visible = false;
    hitBoxEdges.visible = false;

    const atkGeo = new THREE.PlaneGeometry(1, 1);
    const atkBoxMesh = new THREE.Mesh(
      atkGeo,
      new THREE.MeshBasicMaterial({
        color: '#ff3434',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const atkBoxEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(atkGeo),
      new THREE.LineBasicMaterial({ color: '#ff5252', transparent: true, opacity: 0.96 })
    );
    atkBoxMesh.renderOrder = 52;
    atkBoxEdges.renderOrder = 53;
    atkBoxMesh.visible = false;
    atkBoxEdges.visible = false;

    group.add(reflection);
    group.add(shadow);
    group.add(ring);
    group.add(mesh);
    group.add(hitBoxMesh);
    group.add(hitBoxEdges);
    group.add(atkBoxMesh);
    group.add(atkBoxEdges);
    this.fightersGroup.add(group);

    const fv: FighterVisual = {
      group,
      mesh,
      material: mat,
      reflection,
      reflectionMat,
      shadow,
      ring,
      hitBoxMesh,
      hitBoxEdges,
      atkBoxMesh,
      atkBoxEdges,
      lastTexture: null,
    };
    this.fighterVisuals.set(f.id, fv);
    return fv;
  }

  private toWorld(gx: number, gy: number, gz = 0): { x: number; y: number; z: number } {
    return {
      x: gx - this.stageW * 0.5,
      y: this.stageH - gy + gz,
      z: (gy - this.landMidY) * DEPTH_SCALE,
    };
  }

  handleEvent(ev: BattleVfxEvent, fighters: RenderFighterView[]): void {
    switch (ev.type) {
      case 'hit': {
        const w = this.toWorld(ev.x, ev.y, ev.z);
        const isHeavy = ev.isCrit || Boolean(ev.isFinalBlow) || ev.effect === 'long_fly';
        if (ev.isDefended) {
          this.spawnSparks(w.x, w.y, w.z + 6, '#7cefff', 10, 240);
          this.spawnRing(w.x, w.y, w.z + 5, '#7cefff', 0.22, 16, 66);
        } else {
          this.spawnStarburst(
            w.x,
            w.y,
            w.z + 8,
            ev.isFinalBlow ? '#ffd56f' : ev.attackerColor,
            isHeavy ? 96 : 58,
            isHeavy ? 0.22 : 0.14,
            isHeavy ? 8 : 6
          );
          this.spawnRing(w.x, w.y, w.z + 6, ev.attackerColor, isHeavy ? 0.34 : 0.2, 14, isHeavy ? 128 : 74);
          this.spawnSlashArc(w.x, w.y, w.z + 7, ev.facing, ev.attackerColor, isHeavy ? 110 : 72, 0.18);
          this.spawnSparks(w.x, w.y, w.z + 6, ev.isFinalBlow ? '#ffe07d' : ev.attackerColor, isHeavy ? 26 : 12, isHeavy ? 420 : 280);
          this.shake(isHeavy ? 11 : 4, ev.facing, 0.4);
          if (ev.isFinalBlow) {
            this.chromaticAmount = Math.max(this.chromaticAmount, 0.9);
            this.speedLinesAmount = Math.max(this.speedLinesAmount, 0.95);
            this.flashAmount = Math.max(this.flashAmount, 0.72);
            this.flashColor.set('#ffe499');
          } else if (isHeavy) {
            this.chromaticAmount = Math.max(this.chromaticAmount, 0.42);
            this.speedLinesAmount = Math.max(this.speedLinesAmount, 0.35);
          }
        }
        if (ev.damage > 0) {
          this.spawnDamageNumber(ev.damage, w.x, w.y + 34, w.z + 18, ev.targetId, isHeavy, ev.attackName === 'mine_blast');
        }
        break;
      }
      case 'jump': {
        const w = this.toWorld(ev.x, ev.y, 0);
        this.spawnDust(w.x, w.y + 2, w.z + 2, ev.isSprint ? 11 : 6, ev.facing * -80);
        break;
      }
      case 'land': {
        const w = this.toWorld(ev.x, ev.y, 0);
        this.spawnDust(w.x, w.y + 2, w.z + 2, ev.heavy ? 14 : 6, 0);
        if (ev.heavy) {
          this.spawnRingFlat(w.x, w.y + 1, w.z + 2, '#ffd59e', 0.28, 22, 108);
          this.shake(6, 0, 1);
        }
        break;
      }
      case 'step': {
        const w = this.toWorld(ev.x, ev.y, 0);
        this.spawnDust(w.x - ev.facing * 8, w.y + 1, w.z + 1, ev.sprinting ? 4 : 2, -ev.facing * 50);
        break;
      }
      case 'special': {
        const w = this.toWorld(ev.x, ev.y, ev.z);
        this.spawnRing(w.x, w.y, w.z + 4, ev.color, 0.34, 18, 120);
        this.spawnSlashArc(w.x, w.y, w.z + 5, ev.facing, ev.color, 94, 0.22);
        this.spawnSparks(w.x, w.y, w.z + 4, ev.color, 16, 260);
        if (ev.attackName === 'final_blow') {
          this.speedLinesAmount = Math.max(this.speedLinesAmount, 0.65);
        }
        break;
      }
      case 'afterimage': {
        const f = fighters.find((item) => item.id === ev.fighterId);
        if (f) this.spawnAfterimage(f, ev.color, ev.duration);
        break;
      }
      case 'slam': {
        const w = this.toWorld(ev.x, ev.y, 0);
        this.spawnRingFlat(w.x, w.y + 2, w.z + 2, ev.color, 0.38, 20, 128 * ev.intensity);
        this.spawnDust(w.x, w.y + 3, w.z + 3, Math.round(14 * ev.intensity), 0);
        this.spawnSparks(w.x, w.y + 6, w.z + 6, ev.color, 14, 240 * ev.intensity);
        this.shake(10 * ev.intensity, 0, 1);
        this.chromaticAmount = Math.max(this.chromaticAmount, 0.38 * ev.intensity);
        break;
      }
      case 'electric_zap': {
        const w = this.toWorld(ev.x, ev.y, ev.z);
        this.spawnStarburst(w.x, w.y, w.z + 10, '#62f8ff', 110, 0.28, 10);
        this.spawnSparks(w.x, w.y, w.z + 8, '#8dffff', 30, 420);
        this.spawnRing(w.x, w.y, w.z + 6, '#00f2ff', 0.36, 16, 130);
        this.spawnDamageNumber(ev.damage, w.x, w.y + 36, w.z + 20, ev.targetId, true, true);
        this.shake(10, -ev.side, 0.2);
        this.chromaticAmount = Math.max(this.chromaticAmount, 0.65);
        this.flashAmount = Math.max(this.flashAmount, 0.52);
        this.flashColor.set('#96fcff');
        break;
      }
      case 'mine_explode': {
        const w = this.toWorld(ev.x, ev.y, 12);
        this.spawnStarburst(w.x, w.y + 10, w.z + 12, '#ff682b', 190, 0.44, 12);
        this.spawnRingFlat(w.x, w.y - 6, w.z + 2, '#ff9838', 0.52, 24, 230);
        this.spawnRing(w.x, w.y + 12, w.z + 10, '#ffd478', 0.42, 20, 175);
        this.spawnSparks(w.x, w.y + 6, w.z + 8, '#ff9b42', 42, 520);
        this.spawnSparks(w.x, w.y + 14, w.z + 6, '#fff099', 22, 340);
        this.shake(16, 0, 1);
        this.chromaticAmount = Math.max(this.chromaticAmount, 0.95);
        this.flashAmount = Math.max(this.flashAmount, 0.72);
        this.flashColor.set('#ffb86c');
        this.speedLinesAmount = Math.max(this.speedLinesAmount, 0.6);
        break;
      }
      case 'grapple_burst': {
        const w = this.toWorld(ev.x, ev.y, ev.z);
        this.spawnRing(w.x, w.y, w.z + 5, ev.color, 0.3, 12, 92);
        this.spawnSparks(w.x, w.y, w.z + 5, '#ffe596', 14, 260);
        this.shake(5.5, 0, 0.5);
        break;
      }
      case 'ko': {
        const w = this.toWorld(ev.x, ev.y, ev.z);
        this.koZoomTimer = 1.6;
        this.koFocusX = w.x;
        this.koFocusY = w.y;
        this.spawnStarburst(w.x, w.y, w.z + 14, ev.winnerColor, 220, 0.58, 12);
        this.spawnRing(w.x, w.y, w.z + 12, '#ffe07a', 0.62, 20, 260);
        this.spawnSparks(w.x, w.y, w.z + 10, '#ffd56f', 48, 560);
        this.shake(18, 0.4, 1.0);
        this.chromaticAmount = 1.2;
        this.speedLinesAmount = 1.25;
        this.flashAmount = 0.92;
        this.flashColor.set('#fff3c4');
        break;
      }
      case 'shake':
        this.shake(ev.amount * 8, ev.dirX ?? 0, ev.dirY ?? 1);
        break;
      case 'chromatic':
        this.chromaticAmount = Math.max(this.chromaticAmount, ev.amount);
        break;
      case 'flash':
        this.flashAmount = Math.max(this.flashAmount, ev.amount);
        this.flashColor.set(ev.color);
        break;
    }
  }

  private shake(amount: number, dirX = 0, dirY = 1): void {
    this.shakeAmount = Math.min(24, Math.max(this.shakeAmount, amount));
    this.shakeDirX = dirX;
    this.shakeDirY = dirY;
  }

  private spawnAfterimage(f: RenderFighterView, color: string, duration: number): void {
    const texPath = f.currentFrameData.texture;
    if (!texPath) return;
    const info = gameData.getTextureSync(texPath);
    if (!info) return;
    const wPos = this.toWorld(f.groundX, f.groundY, f.zHeight);
    const frameFlip = Boolean(f.currentFrameData.horiz_flip);
    const finalFlip = f.facing < 0 !== frameFlip;
    const offset = f.currentFrameData.offset ?? [0, 0];
    const visX = finalFlip ? offset[0] : -offset[0];
    const visY = info.height * 0.5 + offset[1];

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: info.texture },
        uFlipX: { value: finalFlip ? 1 : 0 },
        uColor: { value: new THREE.Color(color) },
        uAlpha: { value: 0.55 },
      },
      vertexShader: FIGHTER_VERTEX_SHADER,
      fragmentShader: AFTERIMAGE_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(info.width, info.height), mat);
    mesh.position.set(wPos.x + visX, wPos.y + visY, wPos.z - 1.2);
    mesh.renderOrder = 6;
    this.fxGroup.add(mesh);
    this.afterimages.push({ mesh, mat, life: duration, maxLife: duration });
  }

  private spawnSparks(x: number, y: number, z: number, colorHex: string, count: number, speed: number): void {
    const col = new THREE.Color(colorHex);
    let spawned = 0;
    for (const p of this.dynamicParticles) {
      if (p.active) continue;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z + (Math.random() - 0.5) * 6;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd * 0.85 + 60;
      p.vz = (Math.random() - 0.5) * 80;
      p.size = 4 + Math.random() * 8;
      p.life = 0.22 + Math.random() * 0.26;
      p.maxLife = p.life;
      p.gravity = 520;
      p.drag = 3.2;
      p.color.copy(col).lerp(new THREE.Color('#ffffff'), Math.random() * 0.45);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnDust(x: number, y: number, z: number, count: number, biasVx: number): void {
    let spawned = 0;
    for (const p of this.dynamicParticles) {
      if (p.active) continue;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 18;
      p.y = y + Math.random() * 6;
      p.z = z + (Math.random() - 0.5) * 4;
      p.vx = biasVx + (Math.random() - 0.5) * 90;
      p.vy = 22 + Math.random() * 58;
      p.vz = (Math.random() - 0.5) * 20;
      p.size = 8 + Math.random() * 14;
      p.life = 0.28 + Math.random() * 0.25;
      p.maxLife = p.life;
      p.gravity = -40;
      p.drag = 3.8;
      p.color.set('#e8d5bd').lerp(new THREE.Color(this.theme.floorGlowColor), 0.22);
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnRing(x: number, y: number, z: number, colorHex: string, duration: number, startScale: number, endScale: number): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uProgress: { value: 0 },
        uThickness: { value: 0.14 },
      },
      vertexShader: FIGHTER_VERTEX_SHADER,
      fragmentShader: SHOCKWAVE_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.sharedQuad, mat);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 32;
    this.fxGroup.add(mesh);
    this.ringFxPool.push({ mesh, mat, life: duration, maxLife: duration, startScale, endScale });
  }

  private spawnRingFlat(x: number, y: number, z: number, colorHex: string, duration: number, startScale: number, endScale: number): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uProgress: { value: 0 },
        uThickness: { value: 0.16 },
      },
      vertexShader: FIGHTER_VERTEX_SHADER,
      fragmentShader: SHOCKWAVE_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.sharedQuad, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.x = -Math.PI * 0.42;
    mesh.renderOrder = 6;
    this.fxGroup.add(mesh);
    this.ringFxPool.push({ mesh, mat, life: duration, maxLife: duration, startScale, endScale });
  }

  private spawnStarburst(x: number, y: number, z: number, colorHex: string, scale: number, duration: number, spikes: number): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uCoreColor: { value: new THREE.Color('#fffbe0') },
        uProgress: { value: 0 },
        uSpikes: { value: spikes },
      },
      vertexShader: FIGHTER_VERTEX_SHADER,
      fragmentShader: STARBURST_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.sharedQuad, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.renderOrder = 36;
    this.fxGroup.add(mesh);
    this.burstFxPool.push({ mesh, mat, life: duration, maxLife: duration, scale, rotSpeed: (Math.random() - 0.5) * 4 });
  }

  private spawnSlashArc(x: number, y: number, z: number, facing: number, colorHex: string, scale: number, duration: number): void {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uProgress: { value: 0 },
      },
      vertexShader: FIGHTER_VERTEX_SHADER,
      fragmentShader: SLASH_ARC_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.sharedQuad, mat);
    mesh.position.set(x + facing * 14, y, z);
    mesh.scale.set(facing * scale, scale, 1);
    mesh.rotation.z = (Math.random() - 0.5) * 0.45;
    mesh.renderOrder = 35;
    this.fxGroup.add(mesh);
    this.burstFxPool.push({ mesh, mat, life: duration, maxLife: duration, scale, rotSpeed: facing * 3.5 });
  }

  private spawnDamageNumber(damage: number, x: number, y: number, z: number, targetId: number, isCrit: boolean, isHazard: boolean): void {
    // Accumulate quick hits on same fighter
    for (const dp of this.damagePopups) {
      if (dp.targetId === targetId && dp.life > dp.maxLife * 0.58) {
        dp.totalDamage += damage;
        dp.life = dp.maxLife;
        dp.vy = 82;
        dp.isCrit = dp.isCrit || isCrit;
        this.rebuildDamageDigits(dp);
        return;
      }
    }

    if (this.damagePopups.length > 18) {
      const oldest = this.damagePopups.shift()!;
      this.disposeGroup(oldest.group);
      this.damageGroup.remove(oldest.group);
    }

    const group = new THREE.Group();
    group.position.set(x + (Math.random() - 0.5) * 14, y, z);
    const popup: DamagePopup = {
      group,
      life: isCrit ? 0.92 : 0.72,
      maxLife: isCrit ? 0.92 : 0.72,
      vy: isCrit ? 96 : 68,
      baseScale: isCrit ? 1.48 : 1.08,
      targetId,
      totalDamage: damage,
      isCrit,
      isHazard,
    };
    this.rebuildDamageDigits(popup);
    this.damageGroup.add(group);
    this.damagePopups.push(popup);
  }

  private rebuildDamageDigits(dp: DamagePopup): void {
    this.disposeGroup(dp.group);
    const str = String(dp.totalDamage);
    const prefix = dp.isCrit || dp.isHazard ? 'red-' : '';
    let totalW = 0;
    const infos = str.split('').map((ch) => {
      const info = gameData.getDigitTexture(`${prefix}${ch}`) ?? gameData.getDigitTexture(ch);
      const w = info ? info.width * 0.92 : 10;
      totalW += w + 1;
      return { ch, info, w };
    });
    let cursor = -totalW * 0.5;
    for (const item of infos) {
      if (item.info) {
        const mat = new THREE.MeshBasicMaterial({
          map: item.info.texture,
          transparent: true,
          depthWrite: false,
          color: dp.isCrit ? '#fff2cc' : '#ffffff',
        });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(item.info.width, item.info.height), mat);
        m.position.set(cursor + item.w * 0.5, 0, 0);
        m.renderOrder = 60;
        dp.group.add(m);
      }
      cursor += item.w + 1;
    }
  }

  private disposeGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children[0] as THREE.Mesh;
      if (child.geometry) child.geometry.dispose();
      if (child.material) (child.material as THREE.Material).dispose();
      g.remove(child);
    }
  }

  private rebuildLightning(): void {
    for (const line of this.lightningLines) {
      const sideX = line.userData.sideX as number;
      const wx = sideX - this.stageW * 0.5;
      const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const t = i / (posAttr.count - 1);
        const y = 10 + t * (this.stageH - 20);
        const jitter = i === 0 || i === posAttr.count - 1 ? 0 : (Math.random() - 0.5) * 26;
        posAttr.setXYZ(i, wx + jitter, y, -26 + Math.random() * 14);
      }
      posAttr.needsUpdate = true;
    }
  }

  private computeBaseCameraDist(): number {
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const heightFitDist = (this.stageH * 0.99) / (2 * Math.tan(fovRad * 0.5));
    const widthFitDist = (this.stageW * 0.94) / (2 * Math.tan(fovRad * 0.5) * this.camera.aspect);
    return THREE.MathUtils.clamp(Math.min(heightFitDist, Math.max(widthFitDist, heightFitDist * 0.82)), 440, 680);
  }

  render(dt: number, fighters: RenderFighterView[], mines: MineRuntimeState[], isDemo: boolean): void {
    this.elapsedTime += dt;
    this.skyMat.uniforms.uTime.value = this.elapsedTime;
    this.stageFloorMat.uniforms.uTime.value = this.elapsedTime;

    // Animated stage background frames
    if (this.stageFrames.length > 1) {
      this.stageAnimTimer += dt;
      if (this.stageAnimTimer >= this.stageAnimInterval) {
        this.stageAnimTimer = 0;
        this.stageAnimIndex = (this.stageAnimIndex + 1) % this.stageFrames.length;
        this.stageMat.map = this.stageFrames[this.stageAnimIndex];
        this.stageMat.needsUpdate = true;
      }
    }

    // Update light shafts shimmer
    for (const sh of this.shaftMeshes) {
      (sh.material as THREE.ShaderMaterial).uniforms.uTime.value = this.elapsedTime;
    }

    // Arena 2 lightning animation
    if (this.lightningLines.length > 0) {
      this.lightningRefreshTimer -= dt;
      if (this.lightningRefreshTimer <= 0) {
        this.lightningRefreshTimer = 0.055;
        this.rebuildLightning();
      }
      this.electricSparkTimer -= dt;
      if (this.electricSparkTimer <= 0 && this.theme.electricRails) {
        this.electricSparkTimer = 0.14;
        const r = this.theme.electricRails;
        const sx = (Math.random() > 0.5 ? r.leftX : r.rightX) - this.stageW * 0.5;
        this.spawnSparks(sx, 40 + Math.random() * 240, -14, '#7bfaff', 3, 180);
      }
    }

    // Arena 3 beacon glow pulse
    for (const b of this.beaconMeshes) {
      const m = b.mesh.material as THREE.MeshBasicMaterial;
      m.opacity = 0.16 + 0.24 * (0.5 + 0.5 * Math.sin(this.elapsedTime * 3.8 + b.phase));
    }

    // Arena 4 mines visual feedback
    for (let i = 0; i < this.mineVisuals.length; i++) {
      const mv = this.mineVisuals[i];
      const st = mines[i];
      if (!st || st.state === 'idle') {
        const pulse = 0.45 + 0.45 * Math.sin(this.elapsedTime * 4 + i);
        mv.coreMat.color.set('#ff3b1f');
        mv.coreMat.opacity = 0.4 + 0.35 * pulse;
        mv.ringMat.color.set('#ff6a33');
        mv.ringMat.opacity = 0.16 + 0.14 * pulse;
        mv.ring.scale.setScalar(0.85 + 0.1 * pulse);
      } else if (st.state === 'armed') {
        const flash = Math.sin(this.elapsedTime * 28) > 0 ? 1 : 0.3;
        mv.coreMat.color.set(flash > 0.5 ? '#fff29e' : '#ff2200');
        mv.coreMat.opacity = 1;
        mv.ringMat.color.set('#ff3314');
        mv.ringMat.opacity = 0.92;
        const p = Math.min(1, 1 - st.timer / st.armDuration);
        mv.ring.scale.setScalar(0.95 + p * 0.65);
      } else {
        mv.coreMat.opacity = 0.08;
        mv.ringMat.opacity = 0.05;
      }
    }

    // Arena 6 waterfall mist spray
    if (this.theme.waterfall) {
      this.waterfallTimer -= dt;
      if (this.waterfallTimer <= 0) {
        this.waterfallTimer = 0.09;
        const wf = this.theme.waterfall;
        const wx = wf.mouthX - this.stageW * 0.5;
        const wy = this.stageH - wf.mouthY;
        this.spawnSparks(wx, wy - 80, -24, '#aef4ff', 2, 110);
      }
    }

    // Update fighters
    for (const f of fighters) {
      const fv = this.ensureFighterVisual(f);
      const wPos = this.toWorld(f.groundX, f.groundY, f.zHeight);
      const groundPos = this.toWorld(f.groundX, f.groundY, 0);

      const texPath = f.currentFrameData.texture;
      const info = texPath ? gameData.getTextureSync(texPath) : undefined;
      if (info) {
        if (fv.lastTexture !== info.texture) {
          fv.lastTexture = info.texture;
          fv.mesh.geometry.dispose();
          fv.mesh.geometry = new THREE.PlaneGeometry(info.width, info.height);
          fv.reflection.geometry.dispose();
          fv.reflection.geometry = new THREE.PlaneGeometry(info.width, info.height);
          fv.material.uniforms.uMap.value = info.texture;
          fv.material.uniforms.uTexelSize.value.set(1 / Math.max(1, info.width), 1 / Math.max(1, info.height));
          fv.reflectionMat.uniforms.uMap.value = info.texture;
        }
        const frameFlip = Boolean(f.currentFrameData.horiz_flip);
        const finalFlip = f.facing < 0 !== frameFlip;
        const offset = f.currentFrameData.offset ?? [0, 0];
        const visX = finalFlip ? offset[0] : -offset[0];
        const visY = info.height * 0.5 + offset[1];

        fv.mesh.position.set(wPos.x + visX, wPos.y + visY, wPos.z);
        fv.mesh.scale.set(f.squashX, f.squashY, 1);
        fv.mesh.rotation.z = f.tiltAngle;
        fv.mesh.renderOrder = 10 + Math.round(f.groundY * 0.1);

        fv.material.uniforms.uFlipX.value = finalFlip ? 1 : 0;
        fv.material.uniforms.uFlash.value = f.hitFlash;
        fv.material.uniforms.uAuraStrength.value = f.auraStrength;
        fv.material.uniforms.uDefeated.value = f.isDefeated() ? 1 : 0;
        fv.material.uniforms.uTime.value = this.elapsedTime;
        fv.material.uniforms.uRimColor.value.set(this.theme.rimLightColor);
        fv.material.uniforms.uRimStrength.value = this.theme.rimLightStrength + (f.controlSlot === 1 ? 0.18 : 0);
        fv.material.uniforms.uOpacity.value =
          f.invulnerableTime > 0 && !f.isDefeated() && Math.floor(this.elapsedTime * 18) % 2 === 0 ? 0.65 : 1.0;

        // Planar mirrored floor reflection anchored directly beneath feet
        const refScaleY = 0.58;
        const refHeightFade = THREE.MathUtils.clamp(1 - f.zHeight / 170, 0, 1);
        fv.reflection.position.set(
          groundPos.x + visX,
          groundPos.y - 2 - (info.height * 0.5) * refScaleY * f.squashY - f.zHeight * 0.12,
          groundPos.z - 0.9
        );
        fv.reflection.scale.set(f.squashX, -f.squashY * refScaleY, 1);
        fv.reflection.rotation.z = -f.tiltAngle * 0.4;
        fv.reflectionMat.uniforms.uFlipX.value = finalFlip ? 1 : 0;
        fv.reflectionMat.uniforms.uTint.value.set(this.theme.reflectionTint);
        fv.reflectionMat.uniforms.uStrength.value = f.isDefeated()
          ? this.theme.reflectionStrength * 0.55
          : this.theme.reflectionStrength;
        fv.reflectionMat.uniforms.uRipple.value = this.theme.reflectionRipple;
        fv.reflectionMat.uniforms.uHeightFade.value = refHeightFade;
        fv.reflectionMat.uniforms.uTime.value = this.elapsedTime;
      }

      // Ground contact shadow & ring indicator
      const gFactor = THREE.MathUtils.clamp(1 - f.zHeight / 260, 0, 1);
      fv.shadow.position.set(groundPos.x, groundPos.y - 2, groundPos.z - 0.6);
      fv.shadow.scale.set(THREE.MathUtils.lerp(0.55, 1.15, gFactor), THREE.MathUtils.lerp(0.42, 1.0, gFactor), 1);
      (fv.shadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(0.22, 0.78, gFactor);

      fv.ring.position.set(groundPos.x, groundPos.y - 1, groundPos.z - 0.4);
      const ringPulse = f.controlSlot > 0 ? 0.96 + 0.08 * Math.sin(this.elapsedTime * 6) : 1;
      fv.ring.scale.set(ringPulse, ringPulse, 1);
      (fv.ring.material as THREE.MeshBasicMaterial).opacity = f.isDefeated()
        ? 0.08
        : f.controlSlot > 0
          ? 0.72 + 0.18 * Math.sin(this.elapsedTime * 5)
          : 0.22;

      // Training mode 3D Hitbox / Attackbox wireframe overlays
      if (this.showHitboxes && !f.isDefeated()) {
        const hb = f.currentFrameData.hit_box ?? [0, 0, 0, 32, 12, 56];
        const hw = Math.max(12, hb[3] || 32);
        const hh = Math.max(16, hb[5] || 56);
        const hxOff = f.facing < 0 ? -(hb[0] || 0) - hw : hb[0] || 0;
        const hzOff = hb[2] || 0;
        fv.hitBoxMesh.position.set(wPos.x + hxOff + hw * 0.5, wPos.y + hzOff + hh * 0.5, wPos.z + 2.5);
        fv.hitBoxMesh.scale.set(hw, hh, 1);
        fv.hitBoxEdges.position.copy(fv.hitBoxMesh.position);
        fv.hitBoxEdges.scale.copy(fv.hitBoxMesh.scale);
        fv.hitBoxMesh.visible = true;
        fv.hitBoxEdges.visible = true;

        const ab = f.currentFrameData.attack_box;
        if (ab && ab.length >= 6 && ab[3] > 0) {
          const aw = ab[3];
          const ah = Math.max(10, ab[5] || 20);
          const axOff = f.facing < 0 ? -(ab[0] || 0) - aw : ab[0] || 0;
          const azOff = ab[2] || 0;
          fv.atkBoxMesh.position.set(wPos.x + axOff + aw * 0.5, wPos.y + azOff + ah * 0.5, wPos.z + 3.2);
          fv.atkBoxMesh.scale.set(aw, ah, 1);
          fv.atkBoxEdges.position.copy(fv.atkBoxMesh.position);
          fv.atkBoxEdges.scale.copy(fv.atkBoxMesh.scale);
          fv.atkBoxMesh.visible = true;
          fv.atkBoxEdges.visible = true;
        } else {
          fv.atkBoxMesh.visible = false;
          fv.atkBoxEdges.visible = false;
        }
      } else {
        fv.hitBoxMesh.visible = false;
        fv.hitBoxEdges.visible = false;
        fv.atkBoxMesh.visible = false;
        fv.atkBoxEdges.visible = false;
      }
    }

    // Update afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const ai = this.afterimages[i];
      ai.life -= dt;
      if (ai.life <= 0) {
        ai.mesh.geometry.dispose();
        ai.mat.dispose();
        this.fxGroup.remove(ai.mesh);
        this.afterimages.splice(i, 1);
      } else {
        ai.mat.uniforms.uAlpha.value = 0.52 * (ai.life / ai.maxLife);
      }
    }

    // Update shockwave rings
    for (let i = this.ringFxPool.length - 1; i >= 0; i--) {
      const r = this.ringFxPool[i];
      r.life -= dt;
      if (r.life <= 0) {
        r.mat.dispose();
        this.fxGroup.remove(r.mesh);
        this.ringFxPool.splice(i, 1);
      } else {
        const p = 1 - r.life / r.maxLife;
        r.mat.uniforms.uProgress.value = p;
        const s = THREE.MathUtils.lerp(r.startScale, r.endScale, 1 - Math.pow(1 - p, 2.5));
        r.mesh.scale.set(s, s, 1);
      }
    }

    // Update starbursts & slash arcs
    for (let i = this.burstFxPool.length - 1; i >= 0; i--) {
      const b = this.burstFxPool[i];
      b.life -= dt;
      if (b.life <= 0) {
        b.mat.dispose();
        this.fxGroup.remove(b.mesh);
        this.burstFxPool.splice(i, 1);
      } else {
        const p = 1 - b.life / b.maxLife;
        b.mat.uniforms.uProgress.value = p;
        const sc = b.scale * (0.7 + p * 0.6);
        const signX = b.mesh.scale.x < 0 ? -1 : 1;
        b.mesh.scale.set(signX * sc, sc, 1);
        b.mesh.rotation.z += b.rotSpeed * dt;
      }
    }

    // Update dynamic particles
    for (let i = 0; i < MAX_DYNAMIC_PARTICLES; i++) {
      const p = this.dynamicParticles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.position.set(0, -9999, 0);
        this.dummy.scale.set(0.001, 0.001, 0.001);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vz *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      const sz = p.size * (0.35 + t * 0.9);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.set(sz, sz, 1);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // Update ambient stage particles
    for (let i = 0; i < this.ambientParticles.length; i++) {
      const ap = this.ambientParticles[i];
      ap.x += (ap.vx + Math.sin(this.elapsedTime * 1.4 + ap.phase) * 10) * dt;
      ap.y += ap.vy * dt;
      const halfW = this.stageW * 0.5 + 110;
      if (ap.x < -halfW) ap.x = halfW;
      if (ap.x > halfW) ap.x = -halfW;
      if (ap.y < -20) ap.y = this.stageH + 40;
      if (ap.y > this.stageH + 60) ap.y = -10;
      const pulse = this.theme.particleKind === 'leaf_firefly' ? 0.55 + 0.55 * Math.sin(this.elapsedTime * 4 + ap.phase) : 1;
      this.dummy.position.set(ap.x, ap.y, ap.z);
      this.dummy.scale.set(ap.size * pulse, ap.size * pulse, 1);
      this.dummy.updateMatrix();
      this.ambientMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.ambientMesh.instanceMatrix.needsUpdate = true;

    // Update bitmap damage popups
    for (let i = this.damagePopups.length - 1; i >= 0; i--) {
      const dp = this.damagePopups[i];
      dp.life -= dt;
      if (dp.life <= 0) {
        this.disposeGroup(dp.group);
        this.damageGroup.remove(dp.group);
        this.damagePopups.splice(i, 1);
        continue;
      }
      dp.vy -= 180 * dt;
      dp.group.position.y += dp.vy * dt;
      const ratio = dp.life / dp.maxLife;
      const pop = ratio > 0.8 ? 1 + (1 - (ratio - 0.8) / 0.2) * 0.45 : ratio < 0.25 ? ratio / 0.25 : 1;
      dp.group.scale.setScalar(dp.baseScale * pop);
    }

    // Dynamic cinematic HD-2D camera
    this.updateCamera(dt, fighters, isDemo);

    // Decay post-processing impulses
    this.chromaticAmount = Math.max(0, this.chromaticAmount - dt * 3.2);
    this.flashAmount = Math.max(0, this.flashAmount - dt * 3.6);
    this.speedLinesAmount = Math.max(0, this.speedLinesAmount - dt * 2.8);
    this.postPass.uniforms.uTime.value = this.elapsedTime;
    this.postPass.uniforms.uChromatic.value = this.chromaticAmount;
    this.postPass.uniforms.uFlash.value = this.flashAmount;
    (this.postPass.uniforms.uFlashColor.value as THREE.Color).copy(this.flashColor);
    this.postPass.uniforms.uSpeedLines.value = this.speedLinesAmount;

    this.composer.render();
  }

  private updateCamera(dt: number, fighters: RenderFighterView[], isDemo: boolean): void {
    const alive = fighters.filter((f) => !f.isDefeated());
    const list = alive.length > 0 ? alive : fighters;
    let minX = 0;
    let maxX = 0;
    let avgY = 120;
    if (list.length > 0) {
      const xs = list.map((f) => f.groundX - this.stageW * 0.5);
      minX = Math.min(...xs);
      maxX = Math.max(...xs);
      avgY = list.reduce((sum, f) => sum + (this.stageH - f.groundY + f.zHeight * 0.35), 0) / list.length;
    }

    const baseDist = this.computeBaseCameraDist();
    let targetX = (minX + maxX) * 0.5;
    let targetY = THREE.MathUtils.clamp(avgY * 0.38 + this.stageH * 0.33, this.stageH * 0.36, this.stageH * 0.56);
    let targetDist = baseDist;

    if (this.koZoomTimer > 0) {
      this.koZoomTimer = Math.max(0, this.koZoomTimer - dt);
      targetX = THREE.MathUtils.lerp(targetX, this.koFocusX, 0.72);
      targetY = THREE.MathUtils.lerp(targetY, this.koFocusY + 34, 0.65);
      targetDist = baseDist * 0.68;
    } else if (isDemo) {
      const spread = maxX - minX;
      targetDist = THREE.MathUtils.clamp(baseDist * (0.82 + spread / 900), baseDist * 0.78, baseDist * 1.04);
      targetX += Math.sin(this.elapsedTime * 0.32) * 32;
    } else {
      const spread = maxX - minX;
      targetDist = THREE.MathUtils.clamp(baseDist * (0.86 + spread / 1200), baseDist * 0.84, baseDist * 1.06);
    }

    // Clamp horizontally so stage frame fills nicely
    const maxPan = Math.max(0, this.stageW * 0.5 - 240);
    targetX = THREE.MathUtils.clamp(targetX, -maxPan, maxPan);

    const k = 1 - Math.exp(-5.6 * dt);
    this.camTargetX = THREE.MathUtils.lerp(this.camTargetX, targetX, k);
    this.camTargetY = THREE.MathUtils.lerp(this.camTargetY, targetY, k);
    this.camDist = THREE.MathUtils.lerp(this.camDist, targetDist, k);

    // Subtle HD-2D perspective tilt & diorama parallax
    const tiltEnabled = gameConfig.get().cameraTilt;
    const parallaxX = tiltEnabled ? this.camTargetX * 0.08 + (isDemo ? Math.sin(this.elapsedTime * 0.45) * 18 : 0) : 0;
    const elevation = tiltEnabled ? 18 : 0;

    // Camera shake
    let sx = 0;
    let sy = 0;
    if (this.shakeAmount > 0.15) {
      sx = (Math.random() * 2 - 1) * this.shakeAmount + this.shakeDirX * this.shakeAmount * 0.35;
      sy = (Math.random() * 2 - 1) * this.shakeAmount + this.shakeDirY * this.shakeAmount * 0.35;
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 36);
    } else {
      this.shakeAmount = 0;
    }

    this.camera.position.set(this.camTargetX + parallaxX + sx, this.camTargetY + elevation + sy, this.camDist);
    this.camera.lookAt(this.camTargetX + sx * 0.3, this.camTargetY - 4 + sy * 0.3, -12);
  }
}
