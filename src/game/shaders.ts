export const FIGHTER_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const FIGHTER_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uTexelSize;
  uniform float uFlipX;
  uniform float uFlash;
  uniform vec3 uFlashColor;
  uniform vec3 uRimColor;
  uniform float uRimStrength;
  uniform vec3 uAuraColor;
  uniform float uAuraStrength;
  uniform vec3 uAmbientTint;
  uniform float uOpacity;
  uniform float uDefeated;
  uniform float uTime;

  varying vec2 vUv;

  float sampleAlpha(vec2 uv) {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0;
    return texture2D(uMap, uv).a;
  }

  void main() {
    vec2 uv = vec2(uFlipX > 0.5 ? (1.0 - vUv.x) : vUv.x, vUv.y);
    vec4 col = texture2D(uMap, uv);
    if (col.a < 0.12) discard;

    // Detect top/side silhouette edge for crisp HD-2D pixel rim light
    float aUp = sampleAlpha(uv + vec2(0.0, uTexelSize.y));
    float aLeft = sampleAlpha(uv + vec2(-uTexelSize.x, 0.0));
    float aRight = sampleAlpha(uv + vec2(uTexelSize.x, 0.0));
    float aDown = sampleAlpha(uv + vec2(0.0, -uTexelSize.y));
    float edgeTop = 1.0 - aUp;
    float edgeSide = max(1.0 - aLeft, 1.0 - aRight);
    float edgeAny = clamp(max(max(edgeTop, edgeSide), 1.0 - aDown), 0.0, 1.0);

    vec3 rgb = col.rgb * mix(vec3(1.0), uAmbientTint, 0.25);

    // Subtle rim light hugging pixel-art silhouette
    float rimMask = clamp(edgeTop * 0.85 + edgeSide * 0.45, 0.0, 1.0);
    rgb += uRimColor * rimMask * uRimStrength * 0.72;

    // Dynamic special-move fiery aura rim (HDR > 1.0 so only specials bloom!)
    if (uAuraStrength > 0.01) {
      float pulse = 0.75 + 0.25 * sin(uTime * 28.0 + vUv.y * 12.0);
      rgb += uAuraColor * edgeAny * uAuraStrength * pulse * 1.9;
      rgb += uAuraColor * uAuraStrength * 0.16;
    }

    // Desaturate slightly on KO
    if (uDefeated > 0.01) {
      float luma = dot(rgb, vec3(0.299, 0.587, 0.114));
      rgb = mix(rgb, vec3(luma * 0.65, luma * 0.6, luma * 0.62), uDefeated * 0.65);
    }

    // Incandescent hit flash (HDR boost for crisp impact glow)
    rgb = mix(rgb, uFlashColor * 1.85, clamp(uFlash, 0.0, 1.0));

    gl_FragColor = vec4(rgb, col.a * uOpacity);
  }
`;

export const AFTERIMAGE_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uFlipX;
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec2 vUv;

  void main() {
    vec2 uv = vec2(uFlipX > 0.5 ? (1.0 - vUv.x) : vUv.x, vUv.y);
    float a = texture2D(uMap, uv).a;
    if (a < 0.15) discard;
    gl_FragColor = vec4(uColor * 1.65, a * uAlpha);
  }
`;

export const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  uniform vec3 uAccentColor;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    float g = smoothstep(0.0, 1.0, vUv.y);
    vec3 col = mix(uBottomColor, uTopColor, pow(g, 0.85));

    // Soft atmospheric horizon glow band
    float band = exp(-pow((vUv.y - 0.36) * 4.2, 2.0));
    col += uAccentColor * band * 0.22;

    // Subtle moving horizontal light shimmer
    float wave = sin(vUv.x * 6.0 + uTime * 0.45) * 0.5 + 0.5;
    col += uAccentColor * band * wave * 0.06;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const SHAFT_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;

  void main() {
    float across = sin(vUv.x * 3.14159265);
    across = pow(max(across, 0.0), 1.6);
    float vertical = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
    float shimmer = 0.82 + 0.18 * sin(uTime * 1.3 + uSeed + vUv.y * 3.5);
    float alpha = across * vertical * uOpacity * shimmer;
    gl_FragColor = vec4(uColor * 1.3, alpha);
  }
`;

export const SHOCKWAVE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uProgress;
  uniform float uThickness;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    float radius = mix(0.12, 0.96, uProgress);
    float ring = smoothstep(radius - uThickness, radius, d) * smoothstep(radius + uThickness * 0.5, radius, d);
    float fade = pow(max(1.0 - uProgress, 0.0), 1.45);
    float alpha = ring * fade;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor * 2.1, alpha);
  }
`;

export const STARBURST_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  uniform float uProgress;
  uniform float uSpikes;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    float angle = atan(p.y, p.x);
    float spikes = 0.55 + 0.45 * pow(abs(cos(angle * uSpikes)), 2.2);
    float maxR = mix(0.18, 0.98, 1.0 - pow(1.0 - uProgress, 2.2)) * spikes;
    float star = smoothstep(maxR, maxR * 0.18, d);
    float core = smoothstep(0.32 * (1.0 - uProgress * 0.6), 0.0, d);
    float fade = pow(max(1.0 - uProgress, 0.0), 1.35);
    vec3 col = mix(uColor * 1.8, uCoreColor * 2.4, core);
    float alpha = clamp(star * 0.85 + core, 0.0, 1.0) * fade;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

export const SLASH_ARC_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uProgress;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float d = length(p);
    float angle = atan(p.y, p.x);
    // Crescent sweeping arc on right side (-1.1..1.1 rad)
    float arcMask = smoothstep(1.35, 0.35, abs(angle));
    float ring = smoothstep(0.38, 0.72, d) * smoothstep(0.98, 0.76, d);
    float head = smoothstep(-1.1 + uProgress * 1.6, 0.4 + uProgress * 1.4, angle);
    float fade = pow(max(1.0 - uProgress, 0.0), 1.2);
    float alpha = arcMask * ring * (0.45 + 0.55 * head) * fade;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor * 2.2, alpha);
  }
`;

export const REFLECTION_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uFlipX;
  uniform vec3 uTint;
  uniform float uStrength;
  uniform float uRipple;
  uniform float uHeightFade;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    // Inverted mesh draws top of reflection near feet (vUv.y == 0) fading toward vUv.y == 1
    float distFromFeet = vUv.y;
    float wave = sin(vUv.y * 28.0 - uTime * 5.2) * uRipple * (0.3 + distFromFeet);
    wave += sin(vUv.y * 54.0 + uTime * 7.8) * uRipple * 0.45 * distFromFeet;

    vec2 uv = vec2(uFlipX > 0.5 ? (1.0 - vUv.x) : vUv.x, vUv.y);
    uv.x += wave;
    if (uv.x < 0.0 || uv.x > 1.0) discard;

    vec4 col = texture2D(uMap, uv);
    if (col.a < 0.15) discard;

    // Fade smoothly away from the fighter's feet + soften on jumps
    float verticalFade = pow(max(1.0 - distFromFeet, 0.0), 1.45);
    float alpha = col.a * verticalFade * uStrength * uHeightFade;
    if (alpha < 0.01) discard;

    vec3 rgb = mix(col.rgb, uTint, 0.32);
    // Subtle shimmering highlight streak near waterline
    float sheen = 0.08 * exp(-pow((distFromFeet - 0.12) * 8.0, 2.0));
    rgb += uTint * sheen;

    gl_FragColor = vec4(rgb, alpha);
  }
`;

export const FLOOR_SHIMMER_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uRippleSpeed;
  varying vec2 vUv;

  void main() {
    float waveA = sin(vUv.x * 26.0 + uTime * uRippleSpeed) * 0.5 + 0.5;
    float waveB = sin(vUv.x * 42.0 - uTime * (uRippleSpeed * 1.35) + vUv.y * 18.0) * 0.5 + 0.5;
    float caustic = pow(waveA * waveB, 2.2);
    float edgeFade = sin(vUv.x * 3.14159265);
    float depthFade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.08, vUv.y);
    float alpha = (0.09 + caustic * 0.28) * uIntensity * edgeFade * depthFade;
    gl_FragColor = vec4(uColor * (1.0 + caustic * 0.6), alpha);
  }
`;

export const FURY_POST_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChromatic: { value: 0 },
    uFlash: { value: 0 },
    uFlashColor: { value: [1.0, 0.9, 0.65] },
    uSpeedLines: { value: 0 },
    uVignette: { value: 0.34 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChromatic;
    uniform float uFlash;
    uniform vec3 uFlashColor;
    uniform float uSpeedLines;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      vec2 offset = centered * uChromatic * 0.025;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 col = vec3(r, g, b);

      // Subtle radial anime speed lines on Final Blow / KO
      if (uSpeedLines > 0.01) {
        float ang = atan(centered.y, centered.x);
        float rays = pow(abs(sin(ang * 26.0 + uTime * 18.0)), 6.0);
        float mask = smoothstep(0.24, 0.72, dist);
        col += vec3(1.0, 0.94, 0.76) * rays * mask * uSpeedLines * 0.75;
      }

      // Warm cinema vignette
      float vig = smoothstep(0.92, 0.34, dist * 1.15);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Impact flash tint
      col = mix(col, uFlashColor, clamp(uFlash * 0.48, 0.0, 0.65));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};
