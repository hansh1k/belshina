interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  isGold: boolean;
  phase: number;
}

/**
 * Redesigned cinematic startup splash screen for FC Belshina (Bobruisk · 1976–2026).
 * Features nocturnal stadium floodlight cones in crimson & championship gold,
 * rising embers, and the HD transparent Belshina shield crest.
 */
export class IntroSplashController {
  private readonly splashEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly progressBar: HTMLElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly onComplete: () => void;

  private crestImg: HTMLImageElement | null = null;
  private embers: EmberParticle[] = [];
  private rafId: number | null = null;
  private startMs = 0;
  private readonly durationMs = 3100;
  private finished = false;
  private reducedMotion = false;

  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;

  constructor(crestUrl: string, onComplete: () => void) {
    this.splashEl = document.getElementById('intro-splash')!;
    this.canvas = document.getElementById('intro-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.progressBar = document.getElementById('intro-progress-bar')!;
    this.skipBtn = document.getElementById('btn-skip-intro') as HTMLButtonElement;
    this.onComplete = onComplete;

    this.setCrestUrl(crestUrl);

    this.boundResize = () => this.resize();
    this.boundKeyDown = (e: KeyboardEvent) => {
      if (!this.splashEl.hidden && (e.key === 'Escape' || e.key === ' ' || e.key === 'Enter')) {
        this.finish();
      }
    };

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    this.skipBtn.addEventListener('click', () => this.finish());
    this.canvas.addEventListener('click', () => this.finish());
  }

  public setCrestUrl(url: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      this.crestImg = img;
    };
    img.src = url;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  public start(): void {
    if (this.reducedMotion) {
      this.splashEl.hidden = true;
      this.onComplete();
      return;
    }

    this.finished = false;
    this.splashEl.hidden = false;
    this.splashEl.classList.remove('is-exiting');
    this.progressBar.style.transform = 'scaleX(0)';
    this.resize();
    this.seedEmbers();
    this.startMs = performance.now();
    this.stopLoop();
    this.rafId = requestAnimationFrame(this.tick);
  }

  public replay(): void {
    this.start();
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private seedEmbers(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.embers = [];
    for (let i = 0; i < 64; i++) {
      this.embers.push({
        x: Math.random() * w,
        y: h * (0.35 + Math.random() * 0.7),
        vx: (Math.random() - 0.5) * 0.55,
        vy: -(0.45 + Math.random() * 1.45),
        size: 1.2 + Math.random() * 2.6,
        alpha: 0.25 + Math.random() * 0.7,
        isGold: Math.random() > 0.58,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.stopLoop();
    this.progressBar.style.transform = 'scaleX(1)';
    this.splashEl.classList.add('is-exiting');
    window.setTimeout(() => {
      this.splashEl.hidden = true;
      this.splashEl.classList.remove('is-exiting');
      this.onComplete();
    }, 520);
  }

  private tick = (now: number): void => {
    if (this.finished) return;
    const elapsed = now - this.startMs;
    const progress = Math.min(1, elapsed / this.durationMs);
    this.progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;

    this.drawFrame(elapsed / 1000, progress);

    if (progress >= 1) {
      this.finish();
      return;
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private drawFrame(t: number, progress: number): void {
    const ctx = this.ctx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * 0.5;
    const cy = h * 0.41;

    // 1. Deep nocturnal obsidian stadium void
    ctx.fillStyle = '#09080b';
    ctx.fillRect(0, 0, w, h);

    // 2. Dual converging stadium floodlight beams (Crimson Left + Championship Gold Right)
    const beamIntensity = Math.min(1, progress * 2.2);
    const sway = Math.sin(t * 1.4) * w * 0.04;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Left crimson floodlight cone
    const leftGrad = ctx.createLinearGradient(w * 0.08, 0, cx + sway, cy + 160);
    leftGrad.addColorStop(0, `rgba(227, 24, 55, ${(0.32 * beamIntensity).toFixed(3)})`);
    leftGrad.addColorStop(0.65, `rgba(227, 24, 55, ${(0.09 * beamIntensity).toFixed(3)})`);
    leftGrad.addColorStop(1, 'rgba(227, 24, 55, 0)');
    ctx.fillStyle = leftGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.04, 0);
    ctx.lineTo(w * 0.22, 0);
    ctx.lineTo(cx + w * 0.22 + sway, h);
    ctx.lineTo(cx - w * 0.14 + sway, h);
    ctx.closePath();
    ctx.fill();

    // Right gold-white floodlight cone
    const rightGrad = ctx.createLinearGradient(w * 0.92, 0, cx - sway, cy + 160);
    rightGrad.addColorStop(0, `rgba(244, 197, 83, ${(0.22 * beamIntensity).toFixed(3)})`);
    rightGrad.addColorStop(0.65, `rgba(227, 24, 55, ${(0.07 * beamIntensity).toFixed(3)})`);
    rightGrad.addColorStop(1, 'rgba(244, 197, 83, 0)');
    ctx.fillStyle = rightGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.78, 0);
    ctx.lineTo(w * 0.96, 0);
    ctx.lineTo(cx + w * 0.14 - sway, h);
    ctx.lineTo(cx - w * 0.22 - sway, h);
    ctx.closePath();
    ctx.fill();

    // Central crimson-gold radial halo behind shield
    const haloRadius = Math.min(w, h) * 0.34;
    const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, haloRadius);
    halo.addColorStop(0, `rgba(227, 24, 55, ${(0.34 * beamIntensity).toFixed(3)})`);
    halo.addColorStop(0.5, `rgba(244, 197, 83, ${(0.1 * beamIntensity).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(9, 8, 11, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Rising crimson & gold stadium embers
    for (const p of this.embers) {
      p.x += p.vx + Math.sin(t * 2 + p.phase) * 0.28;
      p.y += p.vy;
      if (p.y < -12) {
        p.y = h + 12;
        p.x = Math.random() * w;
      }
      const flicker = 0.65 + 0.35 * Math.sin(t * 5 + p.phase);
      ctx.fillStyle = p.isGold
        ? `rgba(244, 197, 83, ${(p.alpha * flicker * beamIntensity).toFixed(3)})`
        : `rgba(227, 24, 55, ${(p.alpha * flicker * beamIntensity).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Centerpiece HD Belshina Crest with elastic reveal + diagonal specular sheen
    if (this.crestImg) {
      const easeOutBack = (x: number): number => {
        const c1 = 1.45;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
      };
      const revealT = Math.min(1, progress / 0.48);
      const scale = 0.72 + 0.28 * easeOutBack(revealT);
      const crestSize = Math.min(w * 0.42, h * 0.32, 248) * scale;
      const drawX = cx - crestSize * 0.5;
      const drawY = cy - crestSize * 0.5;

      ctx.save();
      ctx.globalAlpha = Math.min(1, progress * 3.1);
      ctx.shadowColor = 'rgba(227, 24, 55, 0.58)';
      ctx.shadowBlur = 32;
      ctx.drawImage(this.crestImg, drawX, drawY, crestSize, crestSize);
      ctx.restore();
    }
  }

  public dispose(): void {
    this.stopLoop();
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
  }
}
