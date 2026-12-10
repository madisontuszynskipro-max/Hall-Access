/* ==========================================================================
   Hall Access Paris — le monde continu
   Un seul monde WebGL persistant, une seule caméra.
   Le défilement ne change jamais d'image : il déplace la caméra le long d'une
   spline Catmull-Rom (position) et d'une spline d'orientation (cap, tangage,
   focale). Tout est fonction de la progression p ∈ [0, 1] : déterministe et
   réversible.

   Le décor est de la « photographie en relief » : chaque photo est
   re-projetée dans l'espace à partir d'une carte de profondeur (Depth Anything
   V2), depuis la position de l'appareil qui l'a prise. Quand la caméra passe
   par ce point de vue, l'image est exacte ; autour, le relief crée la
   parallaxe. Voir ASSETS.md pour la chaîne de production des assets finaux
   (captation photogrammétrique / Gaussian splats, Urus GLB sous licence).
   ========================================================================== */

const THREE_URL = window.HA_THREE_URL || "./assets/js/three.module.min.js";
const asset = (n) => (window.HA_ASSETS && window.HA_ASSETS[n]) || "assets/world/" + n;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const D2R = Math.PI / 180;

/* --------------------------------------------------------------- Le monde --
   Unités : mètres. L'avenue suit l'axe −Z. Façades à x = ±15. */
const AV = { half: 15, road: 9.6, end: -480, start: 60, lampStep: 24, lampX: 9.9 };

/* Points de vue photographiques (position de l'appareil, cap, focale, plage de profondeur) */
const VIEWS = {
  urus:    { pos: [-1.2, 0.72, -95], yaw: 32, pitch: 0, vfov: 21, aspect: 2, near: 6, far: 40 },
  hotel:   { pos: [-3, 6.0, -181], yaw: -90, pitch: 0, vfov: 50.9, aspect: 1170 / 609, near: 12, far: 120 },
  bar:     { pos: [12, 1.9, -271], yaw: 90, pitch: 0, vfov: 55, aspect: 1170 / 749, near: 3, far: 22 },
  member:  { pos: [-2.13, 5.35, -462.8], yaw: 0, pitch: 0, vfov: 46, aspect: 4 / 3, near: 8, far: 30, relief: 0.22 },
  stair:   { pos: [0, 2.6, -481.2], yaw: 0, pitch: 0, vfov: 45.7, aspect: 1600 / 1001, near: 3, far: 30 },
  rooftop: { pos: [0, 0, 0], yaw: 0, pitch: 0, vfov: 45, aspect: 1170 / 651, near: 2.5, far: 420 }
};

export async function boot(api) {
  const THREE = await import(THREE_URL);
  const {
    WebGLRenderer, Scene, PerspectiveCamera, Vector3, Vector2, Object3D, Color, BufferGeometry, BufferAttribute,
    ShaderMaterial, Mesh, PlaneGeometry, SphereGeometry, BackSide, DoubleSide, FrontSide, TextureLoader, SRGBColorSpace,
    NoColorSpace, LinearFilter, LinearMipmapLinearFilter, CatmullRomCurve3, InstancedMesh, MeshStandardMaterial,
    MeshBasicMaterial, CylinderGeometry, LatheGeometry, HemisphereLight, Sprite, SpriteMaterial, CanvasTexture,
    AdditiveBlending, FogExp2, Matrix4, Raycaster, MeshPhysicalMaterial, Shape, ShapeGeometry, ExtrudeGeometry,
    PMREMGenerator, EquirectangularReflectionMapping, PointLight, DirectionalLight, BoxGeometry, Group,
    AlwaysStencilFunc, EqualStencilFunc, WebGLRenderTarget, HalfFloatType, ReplaceStencilOp, KeepStencilOp, Quaternion, Euler
  } = THREE;

  const canvas = api.canvas;
  const isSmall = () => window.innerWidth < 760;
  const tier = api.tier; // "high" | "mid" | "low"
  const MAX_DPR = { high: 2, mid: 1.6, low: 1.15 }[tier];
  const SEG = { high: 1, mid: 0.75, low: 0.5 }[tier];

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: tier !== "low", alpha: false, stencil: true, powerPreference: "high-performance" });
  } catch (e) { api.fail("webgl"); return; }
  renderer.setClearColor(0x05080b, 1);
  renderer.autoClear = false;
  let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  renderer.setPixelRatio(dpr);

  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); api.fail("context"); }, false);

  const scene = new Scene();
  const roofScene = new Scene();
  const FOG = new Color(0x0b1218);
  const FOG_RAW = new Vector3(0x0b / 255, 0x12 / 255, 0x18 / 255);
  const FOG_DEN = 0.0036;
  scene.fog = new FogExp2(FOG.getHex(), FOG_DEN);

  const camera = new PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.08, 6000);
  camera.rotation.order = "YXZ";

  /* -------------------------------------------------------- Chargement -- */
  const loader = new TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function loadTex(name, color = true) {
    return new Promise((res, rej) => loader.load(asset(name), (t) => {
      t.colorSpace = color === "srgb" ? SRGBColorSpace : NoColorSpace;
      t.anisotropy = Math.min(8, maxAniso);
      t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
      res(t);
    }, undefined, rej));
  }
  function readData(tex) {
    const img = tex.image, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, w, h).data;
    return {
      w, h,
      d(u, v) { // bilinéaire ; v = 0 en haut de l'image
        const x = clamp(u * (w - 1), 0, w - 1), y = clamp(v * (h - 1), 0, h - 1);
        const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, w - 1), y1 = Math.min(y0 + 1, h - 1);
        const fx = x - x0, fy = y - y0;
        const p = (xx, yy) => px[(yy * w + xx) * 4] / 255;
        return (p(x0, y0) * (1 - fx) + p(x1, y0) * fx) * (1 - fy) + (p(x0, y1) * (1 - fx) + p(x1, y1) * fx) * fy;
      }
    };
  }

  /* --------------------------------------------------- Matériau photo ---- */
  const photoVert = /* glsl */`
    attribute float aStretch;
    varying vec2 vUv; varying vec3 vW; varying float vStretch;
    void main() {
      vUv = uv; vStretch = aStretch;
      vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const photoFrag = /* glsl */`
    uniform sampler2D map; uniform sampler2D dataMap;
    uniform float uHasData, uAux, uNight, uExposure, uOff, uCut, uFogOn, uLampOn, uGlow, uSat;
    uniform vec4 uFade; uniform vec3 uFogCol, uTint; uniform float uFogDen, uLampZ0;
    uniform vec3 uViewFrom; uniform float uMed;
    varying vec2 vUv; varying vec3 vW; varying float vStretch;
    void main() {
      vec4 c = texture2D(map, vUv);
      float a = 1.0; vec3 dt = vec3(0.5, 1.0, 0.0);
      if (uHasData > 0.5) { dt = texture2D(dataMap, vUv).rgb; a = uAux > 0.5 ? dt.b : dt.g; }
      a *= smoothstep(0.0, uFade.x + 1e-4, vUv.x) * smoothstep(0.0, uFade.y + 1e-4, 1.0 - vUv.x)
         * smoothstep(0.0, uFade.z + 1e-4, 1.0 - vUv.y) * smoothstep(0.0, uFade.w + 1e-4, vUv.y);
      float off = clamp(distance(cameraPosition, uViewFrom) * uOff, 0.0, 1.0);
      a *= 1.0 - smoothstep(0.05, 0.2, vStretch) * off;
      if (a < uCut) discard;
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, uSat);
      if (uNight > 0.0) {
        // Étalonnage « heure bleue » : lumière du ciel froide, lanternes chaudes depuis le bas
        vec3 sky = col * vec3(0.17, 0.215, 0.31);
        float h = max(vW.y, 0.0);
        float zz = mod(vW.z - uLampZ0 + 12.0, 24.0) - 12.0;
        float pool = exp(-zz * zz / 60.0) * exp(-h / 6.0);
        vec3 warm = col * vec3(1.0, 0.64, 0.33) * (0.55 * exp(-h / 3.6) + 1.05 * pool * uLampOn);
        // fenêtres : le verre, sombre et neutre de jour, s'allume au hasard la nuit
        float sat = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
        float green = c.g - max(c.r, c.b);
        float glass = smoothstep(0.40, 0.16, l) * smoothstep(0.12, 0.04, sat) * smoothstep(0.03, -0.01, green) * smoothstep(2.2, 4.0, h)
                    * (1.0 - smoothstep(uMed + 0.05, uMed + 0.12, dt.r));
        vec2 cell = floor(vec2(vW.z + vW.x * 0.7, vW.y) / vec2(1.9, 3.3));
        float lit = step(0.6, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453));
        vec3 win = glass * lit * vec3(1.0, 0.70, 0.40) * 0.62 * uLampOn;
        col = mix(col, sky + warm + win, uNight);
      }
      col = col * uTint * uExposure + uGlow * vec3(1.0, 0.72, 0.42) * 0.0;
      if (uFogOn > 0.5) {
        float fd = distance(vW, cameraPosition) * uFogDen;
        col = mix(col, uFogCol, 1.0 - exp(-fd * fd));
      }
      gl_FragColor = vec4(col, a);
    }`;
  function photoMaterial(map, data, o = {}) {
    return new ShaderMaterial({
      uniforms: {
        map: { value: map }, dataMap: { value: data || map }, uHasData: { value: data ? 1 : 0 },
        uAux: { value: o.aux ? 1 : 0 }, uNight: { value: o.night || 0 }, uExposure: { value: o.exposure || 1 },
        uSat: { value: o.sat == null ? 1 : o.sat }, uTint: { value: new Vector3(...(o.tint || [1, 1, 1])) },
        uOff: { value: o.off == null ? 0.35 : o.off }, uCut: { value: o.cut == null ? 0.5 : o.cut },
        uFade: { value: new THREE.Vector4(...(o.fade || [0, 0, 0, 0])) },
        uFogOn: { value: o.fog === false ? 0 : 1 }, uFogCol: { value: FOG_RAW }, uFogDen: { value: FOG_DEN },
        uLampOn: { value: o.lamps === false ? 0 : 1 }, uLampZ0: { value: 0 }, uGlow: { value: 0 },
        uViewFrom: { value: new Vector3(...(o.viewFrom || [0, 0, 0])) }, uMed: { value: o.med == null ? 0.3 : o.med }
      },
      vertexShader: photoVert, fragmentShader: photoFrag,
      transparent: !!o.transparent, depthWrite: o.depthWrite !== false, side: o.side || FrontSide
    });
  }

  /* Grille déformée par la profondeur : place(u, v, d) → Vector3 (v = 0 en haut). */
  function reliefGeometry(data, nx, ny, place, u0 = 0, u1 = 1, v0 = 0, v1 = 1) {
    nx = Math.max(8, Math.round(nx)); ny = Math.max(8, Math.round(ny));
    const cnt = (nx + 1) * (ny + 1);
    const pos = new Float32Array(cnt * 3), uv = new Float32Array(cnt * 2), st = new Float32Array(cnt);
    const dv = new Float32Array(cnt);
    const tmp = new Vector3();
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      const u = u0 + (u1 - u0) * (i / nx), v = v0 + (v1 - v0) * (j / ny);
      const d = data ? data.d(u, v) : 0.5;
      dv[k] = d;
      place(u, v, d, tmp);
      pos[k * 3] = tmp.x; pos[k * 3 + 1] = tmp.y; pos[k * 3 + 2] = tmp.z;
      uv[k * 2] = u; uv[k * 2 + 1] = 1 - v;
    }
    // Étirement local (discontinuités de profondeur) → rendu transparent hors axe
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      const a = dv[k], r = dv[j * (nx + 1) + Math.min(i + 1, nx)], b = dv[Math.min(j + 1, ny) * (nx + 1) + i];
      const l = dv[j * (nx + 1) + Math.max(i - 1, 0)], t = dv[Math.max(j - 1, 0) * (nx + 1) + i];
      st[k] = Math.max(Math.abs(a - r), Math.abs(a - b), Math.abs(a - l), Math.abs(a - t)) / (0.15 + a);
    }
    const idx = new (cnt > 65535 ? Uint32Array : Uint16Array)(nx * ny * 6);
    let n = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d;
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("uv", new BufferAttribute(uv, 2));
    g.setAttribute("aStretch", new BufferAttribute(st, 1));
    g.setIndex(new BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }

  /* Re-projection depuis un point de vue photographique */
  function viewBasis(V) {
    const o = new Object3D();
    o.position.set(...V.pos); o.rotation.order = "YXZ"; o.rotation.y = -V.yaw * D2R; o.rotation.x = V.pitch * D2R;
    o.updateMatrixWorld(true);
    V.matrix = o.matrixWorld.clone();
    V.ty = Math.tan(V.vfov * D2R / 2); V.tx = V.ty * V.aspect;
    V.inear = 1 / V.near; V.ifar = 1 / V.far;
    return V;
  }
  function unproject(V, u, v, d, out) {
    let z = 1 / (V.ifar + d * (V.inear - V.ifar));
    if (V.relief != null) { const z0 = 1 / (V.ifar + 0.27 * (V.inear - V.ifar)); z = z0 + (z - z0) * V.relief; }
    out.set((u * 2 - 1) * V.tx * z, (1 - v * 2) * V.ty * z, -z).applyMatrix4(V.matrix);
    return out;
  }
  Object.values(VIEWS).forEach(viewBasis);

  /* ------------------------------------------------------------ Le ciel -- */
  const sky = new Mesh(new SphereGeometry(3000, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: `varying vec3 vD; void main(){
      float e = vD.y;
      vec3 hz = vec3(0.42, 0.40, 0.42), mid = vec3(0.30, 0.39, 0.44), top = vec3(0.075, 0.24, 0.30), zen = vec3(0.02, 0.10, 0.14);
      vec3 c = mix(hz, mid, smoothstep(0.0, 0.07, e));
      c = mix(c, top, smoothstep(0.07, 0.30, e));
      c = mix(c, zen, smoothstep(0.30, 0.75, e));
      c = mix(vec3(0.045,0.065,0.08), c, smoothstep(-0.04, 0.0, e));
      gl_FragColor = vec4(c, 1.); }`
  }));
  sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky);

  /* ------------------------------------------------------------- Le sol -- */
  const LAMPS = [];
  for (let z = AV.start - 12; z > AV.end + 10; z -= AV.lampStep) { LAMPS.push([-AV.lampX, z]); LAMPS.push([AV.lampX, z]); }
  const groundMat = new ShaderMaterial({
    uniforms: { uFogCol: { value: FOG_RAW }, uFogDen: { value: FOG_DEN }, uDoor: { value: 0 }, uLampZ0: { value: AV.start - 12 }, uRefl: { value: null }, uReflOn: { value: 0 }, uRes: { value: new Vector2(1, 1) } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uFogCol; uniform float uFogDen, uDoor, uLampZ0, uReflOn; uniform sampler2D uRefl; uniform vec2 uRes; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float streak(vec2 L, vec3 cam){
        vec2 to = cam.xz - L; float len = length(to); vec2 dir = to / max(len, 1e-3);
        vec2 r = vW.xz - L; float t = dot(r, dir); float s = dot(r, vec2(-dir.y, dir.x));
        float k = smoothstep(-0.6, 0.4, t) * exp(-max(t, 0.) / 9.) * exp(-s*s / (0.10 + 0.02*max(t,0.)));
        return k + exp(-dot(r,r) / 14.) * 0.45;
      }
      void main(){
        float ax = abs(vW.x);
        float side = smoothstep(9.45, 9.6, ax);                      // trottoirs
        float curb = smoothstep(9.42, 9.48, ax) * (1. - smoothstep(9.6, 9.7, ax));
        float grain = n(vW.xz * 2.3) * 0.6 + n(vW.xz * 9.) * 0.4;
        vec3 asphalt = vec3(0.040, 0.044, 0.050) * (0.8 + 0.45 * grain);
        vec2 paver = abs(fract(vW.xz * vec2(1.6, 1.6)) - 0.5);
        float joint = smoothstep(0.47, 0.5, max(paver.x, paver.y));
        vec3 walk = vec3(0.06, 0.058, 0.055) * (0.85 + 0.3 * grain) * (1. - 0.35 * joint);
        vec3 c = mix(asphalt, walk, side) + curb * 0.05;
        // flaques : reflets allongés des lanternes (sol mouillé)
        float wet = smoothstep(0.35, 0.75, n(vW.xz * 0.18 + 3.1)) * (1. - side * 0.6);
        float zz = vW.z - uLampZ0; float k0 = floor(-zz / 24.);
        float L = 0.;
        for (int i = 0; i < 3; i++) {
          float lz = uLampZ0 - (k0 + float(i) - 0.) * 24.;
          L += streak(vec2(-9.9, lz), cameraPosition) + streak(vec2(9.9, lz), cameraPosition);
        }
        c += vec3(1.0, 0.62, 0.30) * L * (0.04 + (0.22 - 0.12 * uReflOn) * wet);
        // flaques de lumière chaude au pied des réverbères
        float zl = mod(vW.z - uLampZ0 + 12., 24.) - 12.;
        float dx = ax - 9.9;
        c += vec3(1.0, 0.66, 0.36) * exp(-(zl * zl + dx * dx * 1.4) / 26.) * 0.16;
        // chaussée mouillée : vrai reflet du monde (rendu miroir), sinon reflet du ciel
        vec3 V = normalize(cameraPosition - vW);
        float fres = 0.05 + 0.95 * pow(1. - clamp(V.y, 0., 1.), 4.);
        vec3 R = vec3(0.07, 0.10, 0.12);
        if (uReflOn > 0.5) {
          vec2 suv = gl_FragCoord.xy / uRes;
          vec2 q = vec2(suv.x, 1. - suv.y) + (vec2(n(vW.xz * vec2(3.1, 0.9)), n(vW.xz * 2.2 + 9.1)) - 0.5) * vec2(0.008, 0.02);
          // flou vertical : les reflets sur l'asphalte s'étirent vers le spectateur
          R = (texture2D(uRefl, q).rgb * 2. + texture2D(uRefl, q + vec2(0., 0.006)).rgb + texture2D(uRefl, q - vec2(0., 0.006)).rgb
             + texture2D(uRefl, q + vec2(0.002, 0.014)).rgb + texture2D(uRefl, q - vec2(0.002, 0.014)).rgb) / 6.;
        }
        float patchy = smoothstep(0.2, 0.8, n(vW.xz * vec2(0.35, 0.12) + 7.3));
        c = mix(c, R * vec3(0.9, 0.92, 0.98), fres * (0.14 + 0.62 * wet * patchy) * (1. - side * 0.6));
        // lumière qui s'échappe de la porte du Cercle
        vec2 dp = vW.xz - vec2(0., -478.5);
        c += vec3(1.0, 0.78, 0.5) * uDoor * exp(-dot(dp * vec2(0.45, 0.32), dp * vec2(0.45, 0.32))) * 0.7;
        float fd = distance(vW, cameraPosition) * uFogDen;
        c = mix(c, uFogCol, 1. - exp(-fd * fd));
        gl_FragColor = vec4(c, 1.);
      }`
  });
  const ground = new Mesh(new PlaneGeometry(220, AV.start - AV.end + 160, 1, 1), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, (AV.start + AV.end) / 2 - 40);
  scene.add(ground);
  // Reflet planaire (qualité haute) : la scène est rendue une seconde fois, en miroir, à demi-résolution
  const REFL = tier !== "low";
  const REFL_SCALE = tier === "high" ? 0.5 : 0.34;
  const reflRT = REFL ? new WebGLRenderTarget(2, 2) : null;
  const mirror = new PerspectiveCamera();
  if (REFL) { groundMat.uniforms.uRefl.value = reflRT.texture; groundMat.uniforms.uReflOn.value = 1; }

  /* ------------------------------------------------------- Réverbères -- */
  scene.add(new HemisphereLight(0x8fa7c0, 0x3a2a1c, 0.9));
  {
    const prof = [[0.17, 0], [0.17, 0.22], [0.12, 0.3], [0.075, 0.38], [0.065, 1.1], [0.05, 1.2], [0.055, 3.6], [0.08, 3.72], [0.04, 3.86]].map((p) => new Vector2(p[0], p[1]));
    const colG = new LatheGeometry(prof, 12);
    const lanG = new CylinderGeometry(0.26, 0.17, 0.62, 4, 1, true); lanG.rotateY(Math.PI / 4);
    const capG = new CylinderGeometry(0.03, 0.33, 0.2, 4); capG.rotateY(Math.PI / 4);
    const iron = new MeshStandardMaterial({ color: 0x1b201d, metalness: 0.7, roughness: 0.45 });
    const glassM = new MeshBasicMaterial({ color: 0xffd39a });
    const cols = new InstancedMesh(colG, iron, LAMPS.length), lans = new InstancedMesh(lanG, glassM, LAMPS.length), caps = new InstancedMesh(capG, iron, LAMPS.length);
    const m = new Matrix4();
    LAMPS.forEach(([x, z], i) => {
      m.makeTranslation(x, 0, z); cols.setMatrixAt(i, m);
      m.makeTranslation(x, 4.2, z); lans.setMatrixAt(i, m);
      m.makeTranslation(x, 4.6, z); caps.setMatrixAt(i, m);
    });
    scene.add(cols, lans, caps);
    const gc = document.createElement("canvas"); gc.width = gc.height = 128;
    const g = gc.getContext("2d"); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,226,180,1)"); gr.addColorStop(0.18, "rgba(255,196,120,.55)"); gr.addColorStop(0.5, "rgba(255,170,90,.12)"); gr.addColorStop(1, "rgba(255,160,80,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const glowTex = new CanvasTexture(gc); glowTex.colorSpace = SRGBColorSpace;
    const glowMat = new SpriteMaterial({ map: glowTex, blending: AdditiveBlending, depthWrite: false, transparent: true, fog: true });
    LAMPS.forEach(([x, z]) => { const s = new Sprite(glowMat); s.position.set(x, 4.2, z); s.scale.set(3.2, 3.2, 1); scene.add(s); });
    var glowMaterial = glowMat;
  }

  /* ---------------------------------------------- Toile de fond : la tour -- */
  const eiffelTex = await loadTex("eiffel.webp");
  {
    const H = 430, W = H * 1.5;
    const mat = photoMaterial(eiffelTex, null, { fog: false, fade: [0.14, 0.14, 0.12, 0], cut: 0.0, transparent: true, depthWrite: false, lamps: false, off: 0 });
    const m = new Mesh(new PlaneGeometry(W, H), mat);
    m.position.set(0, H / 2 - 0.17 * H + 4, -1320);
    m.renderOrder = -5;
    scene.add(m);
    var eiffel = m;
  }

  /* ------------------------------------------------------------ Façades -- */
  const FAC = {
    "f-a": { aspect: 1400 / 1867, w: 20.5, med: 0.30, drop: 1.6 },
    "f-c": { aspect: 1400 / 1050, w: 31, med: 0.28, drop: 1.4 },
    "f-b": { aspect: 1400 / 873, w: 29, med: 0.60, drop: 0.6 }
  };
  const facTex = {};
  async function facadeAssets(name) {
    if (!facTex[name]) facTex[name] = Promise.all([loadTex(name + ".webp"), loadTex(name + "-d.webp")]).then(([c, d]) => ({ c, d, data: readData(d) }));
    return facTex[name];
  }
  /* Un pan de façade entre zA et zB (zA > zB) sur un côté de l'avenue, ou un mur de fond. */
  async function facade(name, o) {
    const F = FAC[name], A = await facadeAssets(name);
    const W = o.w || F.w, H = W / F.aspect;
    const flip = !!o.flip;
    const relief = o.relief == null ? 0.9 : o.relief;
    const place = (u, v, d, out) => {
      const uu = flip ? 1 - u : u;
      const along = uu * W, up = (1 - v) * H - F.drop + (o.y || 0);
      const disp = clamp((d - F.med) * relief, -0.6, 2.6);
      if (o.side === -1) out.set(-AV.half + disp, up, o.z0 - along);
      else if (o.side === 1) out.set(AV.half - disp, up, o.z0 - W + along);
      else out.set(o.x0 + along, up, o.z + disp); // mur de fond, face à +Z
      return out;
    };
    const geo = reliefGeometry(A.data, 70 * SEG * W / 20, 70 * SEG * H / 20, place);
    const mat = photoMaterial(A.c, A.d, { night: 1, exposure: o.exposure || 1.0, sat: 0.62, off: 0, cut: 0.5, fade: [0.01, 0.01, 0, 0], side: DoubleSide, med: F.med });
    const m = new Mesh(geo, mat);
    scene.add(m);
    return m;
  }
  const SEQ = ["f-c", "f-a", "f-b", "f-a", "f-c", "f-b"];
  async function wall(side, zA, zB, start) {
    let z = zA, i = start, jobs = [];
    while (z > zB + 2) {
      const name = SEQ[i % SEQ.length]; let w = FAC[name].w;
      if (z - w < zB) w = Math.max(6, z - zB);
      jobs.push(facade(name, { side, z0: z + 0.4, w: w + 0.8, flip: (i + (side > 0 ? 1 : 0)) % 2 === 1 }));
      z -= w; i++;
    }
    return Promise.all(jobs);
  }

  /* ------------------------------------------------------- Dioramas photo -- */
  async function diorama(key, opts = {}) {
    const V = VIEWS[key];
    const [c, d] = await Promise.all([loadTex(opts.file + ".webp"), opts.noData ? null : loadTex(opts.file + "-d.webp")]);
    const data = d ? readData(d) : null;
    const nx = (opts.nx || 220) * SEG, ny = nx / V.aspect;
    const geo = reliefGeometry(data, nx, ny, (u, v, dd, out) => unproject(V, u, v, dd, out));
    const mat = photoMaterial(c, d, Object.assign({ viewFrom: V.pos, off: 0.3 }, opts.mat || {}));
    const m = new Mesh(geo, mat);
    (opts.scene || scene).add(m);
    return { mesh: m, tex: c, data: d, V };
  }

  /* -------------------------------------------- Construction progressive -- */
  const built = {};
  const pending = [];
  let needsRender = true;
  const mark = (p) => p.then(() => { needsRender = true; }).catch((e) => console.warn("[world]", e));

  // Groupe 0 : ce que l'on voit dès l'arrivée
  const g0 = Promise.all([
    wall(-1, AV.start, -150, 0),
    wall(1, AV.start, -262, 3),
    diorama("urus", { file: "urus", nx: 240, mat: { transparent: true, cut: 0.02, off: 0.4, lamps: false, exposure: 1.06 } }).then((r) => { built.urus = r; })
  ]);

  // Ombre portée de la voiture
  {
    const c = document.createElement("canvas"); c.width = 128; c.height = 64;
    const g = c.getContext("2d"); const gr = g.createRadialGradient(64, 32, 4, 64, 32, 62);
    gr.addColorStop(0, "rgba(0,0,0,.85)"); gr.addColorStop(0.6, "rgba(0,0,0,.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
    const t = new CanvasTexture(c);
    const sh = new Mesh(new PlaneGeometry(6.2, 2.9), new MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: true }));
    const carC = new Vector3(); unproject(VIEWS.urus, 0.48, 0.66, 0.62, carC);
    sh.rotation.x = -Math.PI / 2; sh.rotation.z = -(VIEWS.urus.yaw + 72) * D2R; sh.position.set(carC.x, 0.02, carC.z);
    scene.add(sh);
  }

  const g1 = () => Promise.all([
    // Rive gauche : la cour de l'hôtel s'ouvre entre z = −150 et −212, puis les façades reprennent
    facade("f-c", { side: 0, x0: -27.5, z: -212, w: 12.9, relief: 0.6 }),
    wall(-1, -212, -310, 2),
    // au-dessus de la grande baie du bar
    facade("f-b", { side: 1, z0: -261.4, w: 21.2, y: 6.6, relief: 0.8 }),
    wall(-1, -337, AV.end, 4),
    wall(1, -282, AV.end, 1),
    diorama("hotel", { file: "hotel", nx: 240, mat: { cut: 0.5, off: 0.35, exposure: 1.05 } }).then((r) => { built.hotel = r; }),
    diorama("bar", { file: "bar", nx: 200, mat: { cut: 0.5, off: 0.25, lamps: false, fade: [0.0, 0.0, 0.0, 0.0], exposure: 1.1 } }).then((r) => { built.bar = r; })
  ]);

  /* ---------------------------------------------- Vitrine aviation (jet) -- */
  async function vitrine() {
    const t = await loadTex("jet.webp");
    const g = new Group();
    const W = 7.2, H = 5.4;
    const panel = new Mesh(new PlaneGeometry(W, H), photoMaterial(t, null, { exposure: 1.02, cut: 0, lamps: false, off: 0, sat: 0.95 }));
    g.add(panel);
    const frameM = new MeshStandardMaterial({ color: 0x2a2219, metalness: 0.8, roughness: 0.35 });
    [[0, H / 2 + 0.09, W + 0.36, 0.18], [0, -H / 2 - 0.09, W + 0.36, 0.18], [-W / 2 - 0.09, 0, 0.18, H], [W / 2 + 0.09, 0, 0.18, H]].forEach(([x, y, w, h]) => {
      const b = new Mesh(new BoxGeometry(w, h, 0.25), frameM); b.position.set(x, y, 0.06); g.add(b);
    });
    // reflet de vitre
    const rc = document.createElement("canvas"); rc.width = 256; rc.height = 256;
    const rg = rc.getContext("2d"); const lg = rg.createLinearGradient(0, 0, 256, 256);
    lg.addColorStop(0, "rgba(255,255,255,0)"); lg.addColorStop(0.42, "rgba(255,255,255,0)"); lg.addColorStop(0.5, "rgba(255,255,255,.16)"); lg.addColorStop(0.58, "rgba(255,255,255,0)"); lg.addColorStop(1, "rgba(255,255,255,.05)");
    rg.fillStyle = lg; rg.fillRect(0, 0, 256, 256);
    const rt = new CanvasTexture(rc);
    const glass = new Mesh(new PlaneGeometry(W, H), new MeshBasicMaterial({ map: rt, transparent: true, blending: AdditiveBlending, depthWrite: false }));
    glass.position.z = 0.12; g.add(glass);
    g.position.set(-AV.half + 0.35, 3.35, -330); g.rotation.y = Math.PI / 2;
    scene.add(g);
    built.vitrine = g;
  }

  /* ----------------------------------------------- Vitrage du bar ------ */
  function barWindow() {
    const g = new Group();
    const frameM = new MeshStandardMaterial({ color: 0x15130f, metalness: 0.75, roughness: 0.4 });
    const W = 20.4, H = 6.2;
    [[0, H, W, 0.35], [0, 0.15, W, 0.3]].forEach(([z, y, w, h]) => { const b = new Mesh(new BoxGeometry(0.3, h, w), frameM); b.position.set(0, y, z); g.add(b); });
    for (let k = -2; k <= 2; k++) { const b = new Mesh(new BoxGeometry(0.22, H, 0.16), frameM); b.position.set(0, H / 2, k * (W / 5)); g.add(b); }
    g.position.set(AV.half + 0.05, 0, -272);
    // volume intérieur sombre autour de la photo du bar
    const room = new Mesh(new BoxGeometry(20, 7.4, 21.6), new MeshBasicMaterial({ color: 0x0d0907, side: BackSide, fog: false }));
    room.position.set(AV.half + 10.2, 3.6, -272); scene.add(room);
    scene.add(g);
  }

  /* ------------------------------------------------- Le Cercle (fond) -- */
  const DOOR = { u0: 0.527, u1: 0.691, vtop: 0.424, vbot: 0.866 };
  async function member() {
    const r = await diorama("member", { file: "member", nx: 260, mat: { night: 0.85, exposure: 1.08, sat: 0.85, cut: 0.5, off: 0, fade: [0.02, 0.02, 0.08, 0] } });
    built.member = r;
    const V = VIEWS.member;
    // Vantaux : deux demi-portes taillées dans la photo, pivotant vers l'intérieur
    const a = new Vector3(), b = new Vector3(), c = new Vector3();
    unproject(V, DOOR.u0, DOOR.vbot, 0.27, a); unproject(V, DOOR.u1, DOOR.vbot, 0.27, b); unproject(V, DOOR.u0, DOOR.vtop, 0.27, c);
    const dw = b.x - a.x, dh = c.y - a.y, um = (DOOR.u0 + DOOR.u1) / 2;
    const leafMat = photoMaterial(r.tex, r.data, { aux: true, night: 0.85, exposure: 1.08, sat: 0.85, cut: 0.5, off: 0, side: DoubleSide });
    const leaves = [];
    [[DOOR.u0, um, -1], [um, DOOR.u1, 1]].forEach(([u0, u1, s]) => {
      const hinge = new Group();
      const w = dw / 2;
      hinge.position.set(s < 0 ? a.x : b.x, a.y, a.z - 0.06);
      const geo = new PlaneGeometry(w, dh);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) { uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), (1 - DOOR.vbot) + (DOOR.vbot - DOOR.vtop) * uv.getY(i)); }
      const leaf = new Mesh(geo, leafMat);
      leaf.position.set(s < 0 ? w / 2 : -w / 2, dh / 2, 0);
      hinge.add(leaf);
      const edge = new Mesh(new BoxGeometry(0.11, dh * 0.82, 0.12), new MeshStandardMaterial({ color: 0x3b2614, roughness: 0.6 }));
      edge.position.set(s < 0 ? w : -w, dh * 0.41, -0.06); hinge.add(edge);
      hinge.userData.s = s;
      scene.add(hinge); leaves.push(hinge);
    });
    built.leaves = leaves;
    built.doorCenter = new Vector3((a.x + b.x) / 2, a.y, a.z);
    built.doorSize = [dw, dh];
    // Murs de fond de part et d'autre, et étages supérieurs
    const L = new Vector3(), R = new Vector3(), T = new Vector3();
    unproject(V, 0, 0.866, 0.27, L); unproject(V, 1, 0.866, 0.27, R); unproject(V, 0.5, 0.0, 0.27, T);
    const zf = L.z - 0.25;
    await Promise.all([
      facade("f-c", { side: 0, x0: -AV.half - 1, z: zf, w: L.x + AV.half + 1.4, relief: 0.8 }),
      facade("f-a", { side: 0, x0: R.x - 0.4, z: zf, w: AV.half + 1 - R.x + 0.4, relief: 0.8 }),
      facade("f-c", { side: 0, x0: L.x - 0.2, z: zf - 0.1, w: R.x - L.x + 0.4, y: T.y - 2.2, relief: 0.6, exposure: 1.35 })
    ]);
  }

  /* ---------------------------------------- Intérieur : escalier, cartes -- */
  async function interior() {
    const r = await diorama("stair", { file: "stair", nx: 240, mat: { cut: 0.5, off: 0.2, lamps: false, fade: [0.03, 0.03, 0.02, 0], exposure: 1.0, fog: false } });
    built.stair = r;
    // vestibule sombre qui entoure le point de vue (hors du champ de la photo)
    const vm = new MeshBasicMaterial({ color: 0x1b150f, side: BackSide, fog: false });
    const box = new Mesh(new BoxGeometry(16, 14, 22), vm); box.position.set(0, 6.9, -491.5); scene.add(box);
    built.vestibule = box;
    // Portail : l'intérieur de l'arche, dessiné dans le tampon de stencil
    const V = VIEWS.stair;
    const p0 = new Vector3(), p1 = new Vector3(), p2 = new Vector3();
    unproject(V, 0.392, 0.862, 0.25, p0); unproject(V, 0.618, 0.862, 0.25, p1); unproject(V, 0.392, 0.02, 0.25, p2);
    const pw = p1.x - p0.x, ph = p2.y - p0.y;
    const portal = new Mesh(new PlaneGeometry(pw * 1.02, ph * 1.02), new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    portal.position.set((p0.x + p1.x) / 2, p0.y + ph / 2, p0.z - 0.05);
    Object.assign(portal.material, { stencilWrite: true, stencilRef: 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp });
    portal.renderOrder = 50;
    scene.add(portal);
    built.portal = portal;
    built.arch = new Vector3(portal.position.x, p0.y, portal.position.z);
    built.archSize = [pw, ph];
    // Terrasse finale, posée juste derrière l'arche
    const RV = VIEWS.rooftop;
    RV.pos = [built.arch.x, built.arch.y + 1.55, built.arch.z + 0.7]; viewBasis(RV);
    const roof = await diorama("rooftop", { file: "rooftop", nx: 240, scene: roofScene, mat: { cut: 0.5, off: 0.25, lamps: false, fog: false, exposure: 1.02 } });
    built.roof = roof;
    await cards();
  }

  /* ---------------------------------------- Cartes d'abonnement en métal -- */
  async function cards() {
    try { await document.fonts.load('80px "Instrument Serif"'); } catch (e) { /* police système */ }
    const logo = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = (window.HA_ASSETS && window.HA_ASSETS["logo"]) || "assets/logo-hall-access-sm.png"; });
    const envSrc = await loadTex("stair.webp", "srgb");
    envSrc.mapping = EquirectangularReflectionMapping;
    const pm = new PMREMGenerator(renderer);
    const env = pm.fromEquirectangular(envSrc).texture;
    const W = 0.86, H = 0.54, R = 0.045;
    const shape = new Shape();
    shape.moveTo(-W / 2 + R, -H / 2); shape.lineTo(W / 2 - R, -H / 2); shape.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + R);
    shape.lineTo(W / 2, H / 2 - R); shape.quadraticCurveTo(W / 2, H / 2, W / 2 - R, H / 2); shape.lineTo(-W / 2 + R, H / 2);
    shape.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - R); shape.lineTo(-W / 2, -H / 2 + R); shape.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + R, -H / 2);
    const body = new ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 8 });
    body.translate(0, 0, -0.006);
    const face = new ShapeGeometry(shape, 8);
    { const uv = face.attributes.uv, p = face.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5); }
    const defs = [
      { id: "d-basic", name: "Basic", n: "01", base: "#d9dadb", ink: "rgba(20,21,23,.82)", metal: 1, rough: 0.3, color: 0xdcdde0 },
      { id: "d-premium", name: "Premium", n: "02", base: "#34363a", ink: "rgba(236,236,232,.92)", metal: 1, rough: 0.36, color: 0x3c3e43, env: 0.9 },
      { id: "d-ultra", name: "Ultra", n: "03", base: "#060607", ink: "rgba(222,198,150,.98)", metal: 0.7, rough: 0.2, color: 0x0a0a0b, env: 0.45 }
    ];
    const group = new Group();
    const cardsArr = defs.map((d, i) => {
      const c = document.createElement("canvas"); c.width = 1024; c.height = 643;
      const g = c.getContext("2d");
      g.fillStyle = d.base; g.fillRect(0, 0, c.width, c.height);
      for (let y = 0; y < c.height; y += 2) { g.fillStyle = "rgba(255,255,255," + (Math.random() * 0.05).toFixed(3) + ")"; g.fillRect(0, y, c.width, 1); } // métal brossé
      const sheen = g.createLinearGradient(0, 0, c.width, c.height); sheen.addColorStop(0, "rgba(255,255,255,.18)"); sheen.addColorStop(0.5, "rgba(255,255,255,0)"); sheen.addColorStop(1, "rgba(255,255,255,.1)");
      g.fillStyle = sheen; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = d.ink; g.font = '500 30px Inter, -apple-system, sans-serif'; g.letterSpacing = "6px";
      if (logo) { g.globalAlpha = 0.9; g.drawImage(logo, 64, 56, 42, 50); g.globalAlpha = 1; }
      g.fillText("HALL ACCESS", 124, 95);
      g.font = '400 150px "Instrument Serif", Georgia, serif'; g.letterSpacing = "0px"; g.fillText(d.name, 60, 470);
      g.font = '500 26px Inter, -apple-system, sans-serif'; g.letterSpacing = "5px"; g.fillText("ABONNEMENT " + d.n, 64, 560);
      g.fillText("PARIS", c.width - 175, 560);
      const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso);
      const ei = d.env || 1.15;
      const mBody = new MeshPhysicalMaterial({ color: d.color, metalness: d.metal, roughness: d.rough, envMap: env, envMapIntensity: ei, clearcoat: d.name === "Ultra" ? 0.6 : 0.3, clearcoatRoughness: 0.14 });
      const mFace = new MeshPhysicalMaterial({ map: t, metalness: d.metal * 0.85, roughness: d.rough, envMap: env, envMapIntensity: ei * 0.9, clearcoat: d.name === "Ultra" ? 0.35 : 0.25, clearcoatRoughness: 0.12 });
      const card = new Group();
      const b = new Mesh(body, mBody); card.add(b);
      const f = new Mesh(face, mFace); f.position.z = 0.0105; card.add(f);
      const back = new Mesh(face, mBody); back.position.z = -0.0105; back.rotation.y = Math.PI; card.add(back);
      card.userData = { id: d.id, i, hover: 0 };
      group.add(card);
      return card;
    });
    const key = new PointLight(0xffe2b8, 6, 8, 1.6); key.position.set(0.4, 4.2, -483.2); scene.add(key);
    const rim = new DirectionalLight(0xb8c8ff, 0.6); rim.position.set(-2, 3, -490); scene.add(rim);
    scene.add(group);
    built.cards = cardsArr; built.cardGroup = group;
  }

  /* --------------------------------------------- Trajectoire de caméra -- */
  const car = new Vector3(); unproject(VIEWS.urus, 0.48, 0.5, 0.64, car);
  const KEYS = [
    // p,     position,                 regard (point visé),        focale verticale
    [0.000, [0, 1.75, 30],              [0, 40, -1320],               48],
    [0.050, [0.4, 1.85, 4],             [0, 36, -1320],               48],
    [0.105, [-2.6, 1.75, -42],          [2.2, 1.2, -102],             46],
    [0.150, [-4.4, 1.25, -76],          [car.x, 1.0, car.z],          40],
    [0.190, [-1.5, 0.95, -94],          [car.x + 0.3, 0.95, car.z],   36],
    [0.235, [-0.6, 1.5, -122],           [-2, 3.2, -175],              46],
    [0.285, [-2.5, 4.6, -168],          [-30, 6.5, -182],             50],
    [0.330, [-1.5, 4.0, -192],          [-28, 6.0, -186],             50],
    [0.375, [2.5, 1.9, -232],           [9, 2.4, -268],               48],
    [0.430, [11.0, 1.8, -270.6],        [25, 1.85, -271.2],           52],
    [0.475, [4.0, 1.8, -290],           [-6, 2.8, -326],              48],
    [0.540, [-6.2, 2.4, -318],          [-15, 3.3, -330],             48],
    [0.590, [-2, 1.9, -350],            [0, 5.5, -480],               46],
    [0.660, [0, 1.85, -432],            [0, 4.6, -480],               46],
    [0.715, [0, 1.85, -458],            [0, 3.4, -480],               50],
    [0.770, [0, 2.0, -476.5],           [0, 2.6, -486],               48],
    [0.815, [0, 2.45, -481.0],          [0, 2.5, -486],               44],
    [0.875, [0, 2.5, -481.3],           [0, 2.5, -486.5],             44],
    [0.935, [0, 2.5, -484.6],           [0, 2.55, -495],              46],
    [1.000, [0, 2.6, -490.3],           [0, 2.6, -500],               38]
  ];
  const keyP = KEYS.map((k) => k[0]);
  let posCurve, angKeys;
  function buildPath() {
    // Les dernières clés suivent l'arche et la terrasse réelles, une fois calculées
    if (built.arch) {
      const A = built.arch, RV = VIEWS.rooftop;
      KEYS[18][1] = [A.x, A.y + 1.6, A.z + 2.4]; KEYS[18][2] = [A.x, A.y + 1.6, A.z - 10];
      KEYS[19][1] = [RV.pos[0], RV.pos[1], RV.pos[2]]; KEYS[19][2] = [RV.pos[0] - 1.05, RV.pos[1] - 0.2, RV.pos[2] - 12];
    }
    posCurve = new CatmullRomCurve3(KEYS.map((k) => new Vector3(...k[1])), false, "centripetal");
    let prevYaw = 0;
    angKeys = KEYS.map((k) => {
      const dx = k[2][0] - k[1][0], dy = k[2][1] - k[1][1], dz = k[2][2] - k[1][2];
      let yaw = Math.atan2(dx, -dz);
      while (yaw - prevYaw > Math.PI) yaw -= 2 * Math.PI; while (yaw - prevYaw < -Math.PI) yaw += 2 * Math.PI;
      prevYaw = yaw;
      return [yaw, Math.atan2(dy, Math.hypot(dx, dz)), k[3]];
    });
  }
  buildPath();
  const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  function segAt(p) {
    let i = 0; while (i < keyP.length - 2 && p > keyP[i + 1]) i++;
    const t = clamp((p - keyP[i]) / (keyP[i + 1] - keyP[i]), 0, 1);
    return [i, t];
  }
  const tmpV = new Vector3();
  function pose(p, out) {
    p = clamp(p, 0, 1);
    const [i, t] = segAt(p);
    const n = KEYS.length;
    const te = t; // la vitesse est lissée par l'amortissement du défilement
    posCurve.getPoint((i + te) / (n - 1), out.pos);
    const a = (k) => angKeys[clamp(k, 0, n - 1)];
    out.yaw = cr(a(i - 1)[0], a(i)[0], a(i + 1)[0], a(i + 2)[0], te);
    out.pitch = cr(a(i - 1)[1], a(i)[1], a(i + 1)[1], a(i + 2)[1], te);
    out.fov = cr(a(i - 1)[2], a(i)[2], a(i + 1)[2], a(i + 2)[2], te);
    // inclinaison légère dans les virages (dérivée du cap)
    const yb = cr(a(i - 1)[0], a(i)[0], a(i + 1)[0], a(i + 2)[0], Math.min(1, te + 0.02));
    out.roll = clamp(-(yb - out.yaw) * 1.2, -0.03, 0.03);
    return out;
  }
  const P = { pos: new Vector3(), yaw: 0, pitch: 0, fov: 50, roll: 0 };

  /* ----------------------------------------------- Ancres de l'interface -- */
  const ANCHORS = {
    arrivee: () => new Vector3(0, 2.35, 9),
    maison: () => new Vector3(-6.5, 3.2, -26),
    mobilite: () => new Vector3(car.x - 3.6, 1.55, car.z + 1.2),
    adresses: () => new Vector3(-15.5, 5.2, -166),
    tables: () => new Vector3(15.2, 3.6, -262),
    aviation: () => new Vector3(-14.4, 5.4, -326.2),
    abonnements: () => new Vector3(0, 8.2, -479.6),
    cartes: () => new Vector3(0, 1.98, -483.9),
    contact: () => VIEWS.rooftop.matrix ? new Vector3(0, 0.35, -9).applyMatrix4(VIEWS.rooftop.matrix) : new Vector3(0, 2, -500)
  };
  const projV = new Vector3();
  function screenOf(v) {
    projV.copy(v).project(camera);
    return { x: (projV.x * 0.5 + 0.5) * vw, y: (-projV.y * 0.5 + 0.5) * vh, behind: projV.z > 1 || projV.z < -1 };
  }

  /* --------------------------------------------- Interaction : cartes -- */
  const ray = new Raycaster(); const mouse = new Vector2(); let hoverCard = null; let pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  function pick(e) {
    if (!built.cards || cur < 0.79 || cur > 0.9) return null;
    mouse.set((e.clientX / vw) * 2 - 1, -(e.clientY / vh) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(built.cards, true)[0];
    if (!hit) return null;
    let o = hit.object; while (o && !o.userData.id) o = o.parent;
    return o;
  }
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") { pointer.tx = (e.clientX / vw - 0.5) * 2; pointer.ty = (e.clientY / vh - 0.5) * 2; }
    const c = pick(e);
    if (c !== hoverCard) { hoverCard = c; canvas.style.cursor = c ? "pointer" : ""; }
    needsRender = true;
  }, { passive: true });
  canvas.addEventListener("click", (e) => { const c = pick(e); if (c) api.openDialog(c.userData.id); });

  /* -------------------------------------------------- Boucle de rendu -- */
  let vw = window.innerWidth, vh = window.innerHeight;
  function resize() {
    vw = window.innerWidth; vh = window.innerHeight;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh; camera.updateProjectionMatrix();
    const db = renderer.getDrawingBufferSize(new Vector2());
    groundMat.uniforms.uRes.value.copy(db);
    if (reflRT) reflRT.setSize(Math.max(2, Math.round(db.x * REFL_SCALE)), Math.max(2, Math.round(db.y * REFL_SCALE)));
    needsRender = true;
  }
  window.addEventListener("resize", resize);
  resize();

  let cur = api.progress(), last = 0, frames = 0, acc = 0, slow = 0;
  const panels = api.panels; // [{el, id, a, b, pin}]

  function update(dt, time) {
    const target = api.progress();
    const k = 1 - Math.exp(-dt / 140);
    const before = cur;
    cur += (target - cur) * k;
    if (Math.abs(target - cur) < 0.00002) cur = target;
    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt / 400));
    pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt / 400));
    const moving = cur !== before || Math.abs(pointer.tx - pointer.x) > 0.001 || Math.abs(pointer.ty - pointer.y) > 0.001;

    pose(cur, P);
    camera.position.copy(P.pos);
    const aspect = vw / vh;
    // en portrait, on garde le même champ horizontal utile
    let fov = P.fov; if (aspect < 1) { const w = Math.min(1.75, 1.05 / aspect); fov = 2 * Math.atan(Math.tan(P.fov * D2R / 2) * (w + (1 - w) * Math.max(smooth(0.93, 0.99, cur), 0.55 * smooth(0.75, 0.8, cur)))) / D2R; }
    // sur téléphone, les panneaux occupent le bas de l'écran : on remonte le sujet dans le cadre
    let shift = 0;
    if (vw < 760) shift = 0.17 * (1 - smooth(0.0, 0.04, 0.05 - cur) ) * (1 - smooth(0.74, 0.79, cur) * (1 - smooth(0.9, 0.95, cur))) * smooth(0.035, 0.06, cur);
    const offY = Math.round(shift * vh);
    if (Math.abs(camera.fov - fov) > 0.01 || camera.__off !== offY) {
      camera.fov = fov; camera.__off = offY;
      if (offY) camera.setViewOffset(vw, vh, 0, offY, vw, vh); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    }
    camera.rotation.set(P.pitch - pointer.y * 0.012, -P.yaw - pointer.x * 0.02, P.roll);

    // Portes du Cercle
    if (built.leaves) {
      const o = ease(smooth(0.655, 0.75, cur));
      built.leaves.forEach((h) => { h.rotation.y = h.userData.s * -o * 1.45; });
      groundMat.uniforms.uDoor.value = o;
    }
    // Cartes : elles s'ouvrent en éventail et flottent
    let animating = false;
    if (built.cards) {
      const f = ease(smooth(0.775, 0.84, cur));
      const vis = cur > 0.72 && cur < 0.97;
      built.cardGroup.visible = vis;
      if (vis) {
        animating = true;
        const small = aspect < 0.8;
        built.cards.forEach((c, i) => {
          const s = i - 1;
          const hov = c === hoverCard ? 1 : 0;
          c.userData.hover += (hov - c.userData.hover) * (1 - Math.exp(-dt / 160));
          const h = c.userData.hover;
          const bob = Math.sin(time / 1400 + i * 1.7) * 0.012;
          if (small) c.position.set(s * 0.05 * (1 - f), 2.62 + (1 - i) * f * 0.62 * 0.95 - (1 - f) * 0.05 + bob + h * 0.03, -483.75 + (1 - f) * 0.3 + h * 0.08 + i * 0.002);
          else c.position.set(s * f * 0.98, 2.42 - (1 - f) * 0.12 + bob + h * 0.05, -483.85 + (1 - f) * (0.3 + i * 0.02) + h * 0.12 - Math.abs(s) * f * 0.12);
          // puis elles s'écartent pour laisser passer la caméra vers l'arche
          const g = ease(smooth(0.868, 0.9, cur));
          if (g > 0) { c.position.x += s * g * 3.2; c.position.y += g * (s === 0 ? 2.8 : 0.6); c.position.z -= g * 0.6; }
          c.rotation.set(-0.08 + (1 - f) * 0.3 - h * 0.05, small ? 0 : -s * f * 0.22 + Math.sin(time / 1900 + i) * 0.04 * f, s * (1 - f) * 0.07);
          const sc = small ? 0.92 : 1; c.scale.setScalar(sc * (1 + h * 0.05));
        });
      }
    }
    // Visibilité : le monde extérieur / l'intérieur / la terrasse
    const inside = camera.position.z < VIEWS.stair.pos[2] + 1.3;
    eiffel.visible = !inside;
    if (built.portal) built.portal.visible = true;
    const pastArch = built.arch && camera.position.z < built.arch.z + 1.2;

    // Interface spatiale
    for (let i = 0; i < panels.length; i++) {
      const pn = panels[i];
      let v = smooth(pn.a, pn.a + 0.018, cur) * (1 - smooth(pn.b - 0.018, pn.b, cur));
      if (pn.a < 0) v = 1 - smooth(pn.b - 0.025, pn.b, cur);
      if (v <= 0.001) { if (pn.v !== 0) { pn.v = 0; api.placePanel(pn, 0, 0, 1, 0, 0, vw, vh); } continue; }
      const A = ANCHORS[pn.id] && ANCHORS[pn.id]();
      let x = vw / 2, y = vh / 2, sc = 1, rot = 0, behind = false;
      if (A) {
        const s = screenOf(A); behind = s.behind; x = s.x; y = s.y;
        const dist = camera.position.distanceTo(A);
        sc = pn.hero ? clamp(16 / Math.max(dist, 1), 0.7, vw < 760 ? 1.08 : 1.35) : clamp(11 / Math.max(dist, 1), 0.9, 1.04);
        rot = clamp((x / vw - 0.5) * -14, -9, 9);
      }
      if (behind) v = 0;
      pn.v = v;
      api.placePanel(pn, x, y, sc, rot, v, vw, vh);
    }
    api.status(cur);
    return moving || animating || cur !== target;
  }

  function render() {
    renderer.setRenderTarget(null);
    const pastArch = built.arch && camera.position.z < built.arch.z + 1.2;
    renderer.setClearColor(pastArch ? 0x0d1a2a : 0x05080b, 1);
    renderer.clear(true, true, true);
    if (pastArch && built.roof) {
      renderer.render(roofScene, camera);
      return;
    }
    if (REFL && camera.position.z > AV.end + 0.5) {
      mirror.copy(camera);
      mirror.position.y = -camera.position.y;
      mirror.rotation.set(-camera.rotation.x, camera.rotation.y, -camera.rotation.z);
      mirror.updateMatrixWorld();
      ground.visible = false;
      renderer.setRenderTarget(reflRT); renderer.clear(true, true, true);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(null);
      ground.visible = true;
    }
    renderer.render(scene, camera);
    if (built.roof && camera.position.z < VIEWS.stair.pos[2] + 14) {
      // la terrasse n'existe qu'à travers l'arche (stencil = 1)
      renderer.clearDepth();
      roofScene.traverse((o) => { if (o.material && !o.material.__st) { Object.assign(o.material, { stencilWrite: true, stencilRef: 1, stencilFunc: EqualStencilFunc, stencilZPass: KeepStencilOp, stencilFail: KeepStencilOp, stencilZFail: KeepStencilOp }); o.material.__st = true; } });
      renderer.render(roofScene, camera);
    }
  }
  // Une fois passé l'arche, la terrasse est rendue seule, sans stencil
  function roofStencil(on) { roofScene.traverse((o) => { if (o.material && o.material.__st !== undefined) { o.material.stencilWrite = on; } }); }

  let raf = 0, running = false, lastPast = false;
  function frame(time) {
    const dt = last ? Math.min(100, time - last) : 16; last = time;
    const busy = update(dt, time);
    const pastArch = built.arch && camera.position.z < built.arch.z + 1.2;
    if (pastArch !== lastPast) { roofStencil(!pastArch); lastPast = pastArch; }
    render();
    needsRender = false;
    // qualité adaptative : on mesure la cadence réelle
    if (busy && dt < 100) {
      frames++; acc += dt; if (dt > 24) slow++;
      if (frames >= 50) {
        const avg = acc / frames;
        if ((avg > 21 || slow > 18) && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.82); renderer.setPixelRatio(dpr); resize(); }
        else if (avg < 14 && slow < 3 && dpr < Math.min(window.devicePixelRatio || 1, MAX_DPR) - 0.05) { dpr = Math.min(Math.min(window.devicePixelRatio || 1, MAX_DPR), dpr * 1.1); renderer.setPixelRatio(dpr); resize(); }
        frames = 0; acc = 0; slow = 0;
      }
    }
    if (busy || needsRender) raf = requestAnimationFrame(frame);
    else { running = false; last = 0; }
  }
  function kick() { needsRender = true; if (!running) { running = true; raf = requestAnimationFrame(frame); } }
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", kick);
  window.addEventListener("pointermove", kick, { passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });

  // Premier rendu dès que l'arrivée est prête, puis chargement progressif
  await g0;
  kick();
  api.ready();
  const later = (fn) => (window.requestIdleCallback ? new Promise((r) => requestIdleCallback(() => r(fn()), { timeout: 600 })) : Promise.resolve().then(fn));
  await later(() => Promise.all([g1().then(kick), vitrine().then(kick), Promise.resolve(barWindow())]));
  await member().then(kick);
  await interior().then(() => { buildPath(); kick(); });
  void glowMaterial; void Quaternion; void Euler;
  return { kick };
}

window.HAWorld = { boot };
document.dispatchEvent(new Event("ha-world"));
