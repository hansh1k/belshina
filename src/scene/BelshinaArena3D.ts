import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

export type ArenaCameraPreset = 'trophy' | 'stadium' | 'overview';

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

function createPitchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;

  // Alternating emerald stadium turf stripes
  const stripeCount = 14;
  const sw = canvas.width / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1c5f32' : '#236e3b';
    ctx.fillRect(i * sw, 0, sw + 1, canvas.height);
  }

  // Subtle turf grain
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 600; i++) {
    ctx.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 2, 2);
  }

  // Crisp white pitch lines
  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 4;
  const pad = 42;
  ctx.strokeRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(canvas.width / 2, pad);
  ctx.lineTo(canvas.width / 2, canvas.height - pad);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 74, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 5, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes
  ctx.strokeRect(pad, canvas.height / 2 - 132, 130, 264);
  ctx.strokeRect(canvas.width - pad - 130, canvas.height / 2 - 132, 130, 264);
  ctx.strokeRect(pad, canvas.height / 2 - 62, 46, 124);
  ctx.strokeRect(canvas.width - pad - 46, canvas.height / 2 - 62, 46, 124);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  g.addColorStop(0, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();

/**
 * Interactive Studio PBR 3D Showcase of FC Belshina's 2001 Championship Trophy
 * & Architectural Spartak Bobruisk Stadium Diorama.
 * Implements RoomEnvironment IBL, ACESFilmicToneMapping, composite multi-part
 * procedural geometry, damped OrbitControls, and software-WebGL pacing.
 */
export class BelshinaArena3D {
  private readonly container: HTMLElement;
  private readonly isSoftwareGl = detectSoftwareWebGL();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly trophyGroup = new THREE.Group();
  private readonly disposables: Array<{dispose: () => void}> = [];
  private envTarget: THREE.WebGLRenderTarget | null = null;

  private activePreset: ArenaCameraPreset = 'overview';
  private transitioningCamera = false;
  private disposed = false;
  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private boundResize: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const horizonColor = 0x0b0a0e;
    this.scene.background = new THREE.Color(horizonColor);
    this.scene.fog = new THREE.FogExp2(horizonColor, 0.042);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    this.camera.position.set(0, 4.6, 8.8);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 16;
    this.controls.target.set(0, 0.9, 0);
    this.controls.addEventListener('start', () => {
      this.transitioningCamera = false;
    });

    this.setupLighting();
    this.buildExtendedGround();
    this.buildSpartakStadium();
    this.buildChampionshipTrophy();

    this.boundResize = () => this.handleResize();
    window.addEventListener('resize', this.boundResize);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.lastTime = performance.now();
    this.tick();
  }

  private track<T extends {dispose: () => void}>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private setupLighting(): void {
    // Cool sky / deep obsidian ground fill
    const hemi = new THREE.HemisphereLight(0x9ec5ff, 0x1a1216, 0.85);
    this.scene.add(hemi);

    // Warm key directional floodlight with tight shadow frustum
    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    key.position.set(7, 11, 6);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 28;
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);

    // Crimson Belshina rim backlight
    const rim = new THREE.DirectionalLight(0xe31837, 1.35);
    rim.position.set(-7, 5, -6);
    this.scene.add(rim);
  }

  private buildExtendedGround(): void {
    // Extended outdoor stadium perimeter apron (fades smoothly into horizon fog)
    const groundGeo = this.track(new THREE.CircleGeometry(42, 48));
    const groundMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x121116,
        roughness: 0.88,
        metalness: 0.08,
      })
    );
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private buildSpartakStadium(): void {
    const stadium = new THREE.Group();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 1. Stadium apron & running track oval (raised +0.02 to prevent Z-fighting)
    const apronGeo = this.track(new THREE.BoxGeometry(8.8, 0.08, 6.2));
    const apronMat = this.track(
      new THREE.MeshStandardMaterial({color: 0x3b181e, roughness: 0.78, metalness: 0.1})
    );
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.position.y = 0.04;
    apron.receiveShadow = true;
    stadium.add(apron);

    // 2. Emerald Pitch with procedural mowed turf & markings
    const pitchTex = this.track(createPitchTexture(maxAniso));
    const pitchGeo = this.track(new THREE.PlaneGeometry(7.0, 4.4));
    const pitchMat = this.track(
      new THREE.MeshStandardMaterial({
        map: pitchTex,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.095;
    pitch.receiveShadow = true;
    stadium.add(pitch);

    // 3. Composite North & South Grandstands (tiered concrete + crimson/black seats + metallic canopy roof)
    const concreteMat = this.track(
      new THREE.MeshStandardMaterial({color: 0x26252c, roughness: 0.72, metalness: 0.15})
    );
    const seatCrimsonMat = this.track(
      new THREE.MeshStandardMaterial({color: 0xc8102e, roughness: 0.42, metalness: 0.12})
    );
    const roofMetalMat = this.track(
      new THREE.MeshStandardMaterial({color: 0xd6d9e0, roughness: 0.28, metalness: 0.82})
    );
    const pillarMat = this.track(
      new THREE.MeshStandardMaterial({color: 0x454752, roughness: 0.35, metalness: 0.75})
    );

    const buildStand = (zSign: number) => {
      const stand = new THREE.Group();
      for (let tier = 0; tier < 3; tier++) {
        const tierGeo = this.track(new THREE.BoxGeometry(6.8, 0.24, 0.38));
        const tierMesh = new THREE.Mesh(tierGeo, tier % 2 === 0 ? seatCrimsonMat : concreteMat);
        tierMesh.position.set(0, 0.2 + tier * 0.24, zSign * (2.6 + tier * 0.34));
        tierMesh.castShadow = true;
        tierMesh.receiveShadow = true;
        stand.add(tierMesh);
      }
      // Canopy roof
      const roofGeo = this.track(new THREE.BoxGeometry(7.1, 0.08, 1.45));
      const roof = new THREE.Mesh(roofGeo, roofMetalMat);
      roof.position.set(0, 1.48, zSign * 3.05);
      roof.rotation.x = zSign * 0.14;
      roof.castShadow = true;
      stand.add(roof);

      // Structural pillars
      const pillarGeo = this.track(new THREE.CylinderGeometry(0.045, 0.055, 1.48, 8));
      for (let px = -3.1; px <= 3.15; px += 1.55) {
        const p = new THREE.Mesh(pillarGeo, pillarMat);
        p.position.set(px, 0.74, zSign * 3.58);
        stand.add(p);
      }
      return stand;
    };

    stadium.add(buildStand(-1));
    stadium.add(buildStand(1));

    // 4. Four Corner Floodlight Towers with glowing luminaire banks
    const mastGeo = this.track(new THREE.CylinderGeometry(0.05, 0.11, 3.6, 10));
    const headGeo = this.track(new THREE.BoxGeometry(0.56, 0.34, 0.12));
    const glowMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffe4be,
        emissiveIntensity: 2.2,
        roughness: 0.2,
        metalness: 0.1,
      })
    );
    const corners: Array<[number, number]> = [
      [-4.1, -2.85],
      [4.1, -2.85],
      [-4.1, 2.85],
      [4.1, 2.85],
    ];
    for (const [cx, cz] of corners) {
      const tower = new THREE.Group();
      const mast = new THREE.Mesh(mastGeo, pillarMat);
      mast.position.y = 1.8;
      mast.castShadow = true;
      tower.add(mast);

      const head = new THREE.Mesh(headGeo, glowMat);
      head.position.set(0, 3.62, 0);
      head.lookAt(-cx * 0.2, 0, -cz * 0.2);
      tower.add(head);

      tower.position.set(cx, 0.06, cz);
      stadium.add(tower);
    }

    // 5. Goals at both ends
    const postGeo = this.track(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8));
    const barGeo = this.track(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 8));
    const whiteMat = this.track(
      new THREE.MeshStandardMaterial({color: 0xffffff, roughness: 0.3, metalness: 0.3})
    );
    for (const xSign of [-1, 1]) {
      const goal = new THREE.Group();
      const leftP = new THREE.Mesh(postGeo, whiteMat);
      leftP.position.set(0, 0.21, -0.52);
      const rightP = new THREE.Mesh(postGeo, whiteMat);
      rightP.position.set(0, 0.21, 0.52);
      const bar = new THREE.Mesh(barGeo, whiteMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(0, 0.42, 0);
      goal.add(leftP, rightP, bar);
      goal.position.set(xSign * 3.16, 0.1, 0);
      stadium.add(goal);
    }

    this.scene.add(stadium);
  }

  private buildChampionshipTrophy(): void {
    // Grounded center plinth + 2001 Championship Golden Chalice (composite 8-part model)
    this.trophyGroup.position.set(0, 0.11, 0);

    const obsidianMat = this.track(
      new THREE.MeshStandardMaterial({color: 0x141318, roughness: 0.42, metalness: 0.25})
    );
    const goldMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4c95d,
        metalness: 0.94,
        roughness: 0.16,
        clearcoat: 0.7,
      })
    );
    const crimsonAccentMat = this.track(
      new THREE.MeshStandardMaterial({color: 0xe31837, roughness: 0.34, metalness: 0.2})
    );

    // Contact shadow plane flush under plinth
    const shadowTex = this.track(createContactShadowTexture());
    const shadowPlane = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(1.7, 1.7)),
      this.track(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      )
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.005;
    this.trophyGroup.add(shadowPlane);

    // Part 1: Tiered pedestal base
    const plinthLower = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.64, 0.74, 0.22, 32)),
      obsidianMat
    );
    plinthLower.position.y = 0.11;
    plinthLower.castShadow = true;
    plinthLower.receiveShadow = true;
    this.trophyGroup.add(plinthLower);

    // Part 2: Crimson commemorative collar ring
    const crimsonRing = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.62, 0.032, 16, 48)),
      crimsonAccentMat
    );
    crimsonRing.rotation.x = Math.PI / 2;
    crimsonRing.position.y = 0.23;
    this.trophyGroup.add(crimsonRing);

    // Part 3: Gold championship upper plinth
    const plinthUpper = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.46, 0.54, 0.18, 32)),
      obsidianMat
    );
    plinthUpper.position.y = 0.31;
    plinthUpper.castShadow = true;
    this.trophyGroup.add(plinthUpper);

    // Part 4: Sculpted LatheGeometry Championship Cup Chalice
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.28, 0.09),
      new THREE.Vector2(0.11, 0.26),
      new THREE.Vector2(0.09, 0.58),
      new THREE.Vector2(0.18, 0.76),
      new THREE.Vector2(0.42, 1.18),
      new THREE.Vector2(0.48, 1.48),
      new THREE.Vector2(0.43, 1.5),
      new THREE.Vector2(0.34, 1.16),
      new THREE.Vector2(0.0, 0.92),
    ];
    const cupGeo = this.track(new THREE.LatheGeometry(profile, 40));
    const cup = new THREE.Mesh(cupGeo, goldMat);
    cup.position.y = 0.4;
    cup.castShadow = true;
    this.trophyGroup.add(cup);

    // Part 5 & 6: Twin swept TubeGeometry handles
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.43, 1.78, 0),
        new THREE.Vector3(side * 0.68, 1.62, 0),
        new THREE.Vector3(side * 0.58, 1.24, 0),
        new THREE.Vector3(side * 0.24, 1.06, 0),
      ]);
      const handleGeo = this.track(new THREE.TubeGeometry(curve, 24, 0.036, 10, false));
      const handle = new THREE.Mesh(handleGeo, goldMat);
      handle.castShadow = true;
      this.trophyGroup.add(handle);
    }

    // Part 7: Crowned metallic football finial
    const ballGeo = this.track(new THREE.IcosahedronGeometry(0.21, 1));
    const ballMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        metalness: 0.45,
        roughness: 0.24,
      })
    );
    const finial = new THREE.Mesh(ballGeo, ballMat);
    finial.position.y = 2.08;
    finial.castShadow = true;
    this.trophyGroup.add(finial);

    // Part 8: Gold orbital ring around crown
    const halo = new THREE.Mesh(
      this.track(new THREE.TorusGeometry(0.32, 0.018, 12, 48)),
      goldMat
    );
    halo.position.y = 2.08;
    halo.rotation.x = Math.PI * 0.36;
    this.trophyGroup.add(halo);

    this.scene.add(this.trophyGroup);
  }

  public setCameraPreset(preset: ArenaCameraPreset): void {
    this.activePreset = preset;
    this.transitioningCamera = true;
    if (preset === 'trophy') {
      _camTargetPos.set(0.15, 2.2, 4.1);
      _camTargetLook.set(0, 1.35, 0);
    } else if (preset === 'stadium') {
      _camTargetPos.set(6.4, 4.1, 6.2);
      _camTargetLook.set(0, 0.5, 0);
    } else {
      _camTargetPos.set(0, 4.8, 9.2);
      _camTargetLook.set(0, 0.9, 0);
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 320);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.elapsed += dt;

    // Smooth trophy showcase rotation
    this.trophyGroup.rotation.y = this.elapsed * 0.34;

    if (this.transitioningCamera) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      this.camera.position.lerp(_camTargetPos, alpha);
      this.controls.target.lerp(_camTargetLook, alpha);
      if (
        this.camera.position.distanceTo(_camTargetPos) < 0.04 &&
        this.controls.target.distanceTo(_camTargetLook) < 0.04
      ) {
        this.transitioningCamera = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.boundResize);
    this.controls.dispose();
    this.envTarget?.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
