import {BelshinaArena3D, type ArenaCameraPreset} from '../scene/BelshinaArena3D.ts';
import {
  launchBelshinaGenieWorld,
  type GenieMoveKey,
  type GenieWorldHandle,
} from '../services/genieWorld.ts';
import {launchBelshinaXRMuseum} from '../xr/BelshinaXRMuseum.ts';

type ImmersiveMode = '3d-arena' | 'xr-museum' | 'genie-world';

const KEY_TO_GENIE: Record<string, GenieMoveKey> = {
  w: 'key_w',
  a: 'key_a',
  s: 'key_s',
  d: 'key_d',
  arrowup: 'arrow_up',
  arrowdown: 'arrow_down',
  arrowleft: 'arrow_left',
  arrowright: 'arrow_right',
};

/**
 * Fullscreen interactive 3D / XR / Playable World showcase overlay for FC Belshina.
 * - Mode 1: Interactive Three.js 3D Spartak Bobruisk Stadium & 2001 Championship Trophy
 * - Mode 2: XR Blocks Spatial Museum (xb.Script + xb.UICard + 3D Golden Trophy)
 * - Mode 3: Genie 4 Playable Live World (WebRTC ephemeral token + WASD controls)
 */
export class ImmersiveExperienceController {
  private readonly overlayEl: HTMLElement;
  private readonly arenaHostEl: HTMLElement;
  private readonly xrHostEl: HTMLElement;
  private readonly genieHostEl: HTMLElement;
  private readonly genieVideoEl: HTMLVideoElement;
  private readonly dockEl: HTMLElement;
  private readonly dockToggleBtn: HTMLButtonElement;
  private readonly modeTitleEl: HTMLElement;
  private readonly statusLineEl: HTMLElement;
  private readonly arenaControlsEl: HTMLElement;
  private readonly xrControlsEl: HTMLElement;
  private readonly genieControlsEl: HTMLElement;

  private activeMode: ImmersiveMode = '3d-arena';
  private arena3d: BelshinaArena3D | null = null;
  private genieHandle: GenieWorldHandle | null = null;
  private xrLaunched = false;
  private pressedKeys = new Set<string>();

  constructor() {
    this.overlayEl = document.getElementById('immersive-overlay')!;
    this.arenaHostEl = document.getElementById('immersive-arena-host')!;
    this.xrHostEl = document.getElementById('immersive-xr-host')!;
    this.genieHostEl = document.getElementById('immersive-genie-host')!;
    this.genieVideoEl = document.getElementById('genie-world-video') as HTMLVideoElement;
    this.dockEl = document.getElementById('immersive-bottom-dock')!;
    this.dockToggleBtn = document.getElementById('btn-dock-toggle') as HTMLButtonElement;
    this.modeTitleEl = document.getElementById('immersive-mode-title')!;
    this.statusLineEl = document.getElementById('immersive-status-line')!;
    this.arenaControlsEl = document.getElementById('dock-arena-controls')!;
    this.xrControlsEl = document.getElementById('dock-xr-controls')!;
    this.genieControlsEl = document.getElementById('dock-genie-controls')!;

    this.bindEvents();
  }

  private bindEvents(): void {
    document.getElementById('btn-open-immersive')?.addEventListener('click', () => {
      this.open('3d-arena');
    });
    document.getElementById('btn-open-immersive-hero')?.addEventListener('click', () => {
      this.open('3d-arena');
    });
    document.getElementById('btn-open-immersive-mobile')?.addEventListener('click', () => {
      this.open('3d-arena');
    });
    document.getElementById('btn-close-immersive')?.addEventListener('click', () => {
      void this.close();
    });

    this.dockToggleBtn.addEventListener('click', () => {
      const collapsed = this.dockEl.classList.toggle('is-collapsed');
      this.dockToggleBtn.textContent = collapsed ? 'Показать панель ▲' : 'Свернуть панель ▼';
    });

    document.querySelectorAll<HTMLButtonElement>('[data-immersive-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = (btn.dataset.immersiveMode as ImmersiveMode) || '3d-arena';
        void this.switchMode(mode);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-arena-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = (btn.dataset.arenaPreset as ArenaCameraPreset) || 'overview';
        this.arena3d?.setCameraPreset(preset);
        document
          .querySelectorAll<HTMLButtonElement>('[data-arena-preset]')
          .forEach((b) => b.classList.toggle('is-active', b.dataset.arenaPreset === preset));
      });
    });

    document.getElementById('btn-launch-xr-museum')?.addEventListener('click', () => {
      void this.startXRMuseum();
    });

    document.getElementById('btn-start-genie')?.addEventListener('click', () => {
      void this.startGenieWorld();
    });
    document.getElementById('btn-stop-genie')?.addEventListener('click', () => {
      void this.stopGenieWorld();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-genie-steer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prompt = btn.dataset.genieSteer;
        if (prompt && this.genieHandle) {
          this.setStatus(`Сцена изменяется: ${prompt}`, false);
          void this.genieHandle.steerWorld(prompt);
        }
      });
    });

    window.addEventListener('keydown', (e) => {
      if (this.overlayEl.hidden) return;
      if (e.key === 'Escape') {
        void this.close();
        return;
      }
      const mapped = KEY_TO_GENIE[e.key.toLowerCase()];
      if (this.activeMode === 'genie-world' && this.genieHandle && mapped) {
        e.preventDefault();
        if (!this.pressedKeys.has(mapped)) {
          this.pressedKeys.add(mapped);
          void this.genieHandle.sendKey('key_down', mapped);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const mapped = KEY_TO_GENIE[e.key.toLowerCase()];
      if (mapped && this.pressedKeys.has(mapped)) {
        this.pressedKeys.delete(mapped);
        if (this.genieHandle) {
          void this.genieHandle.sendKey('key_up', mapped);
        }
      }
    });
  }

  public open(initialMode: ImmersiveMode = '3d-arena'): void {
    this.overlayEl.hidden = false;
    document.body.classList.add('modal-open');
    void this.switchMode(initialMode);
  }

  public async close(): Promise<void> {
    await this.stopGenieWorld();
    this.arena3d?.dispose();
    this.arena3d = null;
    this.overlayEl.hidden = true;
    document.body.classList.remove('modal-open');
  }

  private setStatus(text: string, isError: boolean): void {
    this.statusLineEl.textContent = text;
    this.statusLineEl.className = `immersive-status-line ${isError ? 'is-error' : ''}`;
  }

  private async switchMode(mode: ImmersiveMode): Promise<void> {
    if (this.activeMode === 'genie-world' && mode !== 'genie-world') {
      await this.stopGenieWorld();
    }
    this.activeMode = mode;

    document.querySelectorAll<HTMLButtonElement>('[data-immersive-mode]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.immersiveMode === mode);
    });

    this.arenaHostEl.hidden = mode !== '3d-arena';
    this.xrHostEl.hidden = mode !== 'xr-museum';
    this.genieHostEl.hidden = mode !== 'genie-world';

    this.arenaControlsEl.hidden = mode !== '3d-arena';
    this.xrControlsEl.hidden = mode !== 'xr-museum';
    this.genieControlsEl.hidden = mode !== 'genie-world';

    if (mode === '3d-arena') {
      this.modeTitleEl.textContent = '3D Стадион «Спартак» и Кубок 2001';
      this.setStatus(
        'Вращайте сцену мышью, приближайте колесом или выберите ракурс камеры внизу.',
        false
      );
      if (!this.arena3d) {
        this.arena3d = new BelshinaArena3D(this.arenaHostEl);
      }
    } else if (mode === 'xr-museum') {
      this.modeTitleEl.textContent = 'XR Blocks · Пространственный музей трофеев';
      this.setStatus(
        this.xrLaunched
          ? 'XR Blocks активен — используйте симулятор или гарнитуру Android XR.'
          : 'Нажмите «Запустить XR-музей» для перехода в пространственную сцену XR Blocks.',
        false
      );
    } else if (mode === 'genie-world') {
      this.modeTitleEl.textContent = 'Genie 4 · Живой интерактивный стадион';
      this.setStatus(
        'Нажмите «Запустить мир Genie 4» для интерактивной прогулки по ночному стадиону «Спартак» (WASD / стрелки).',
        false
      );
    }
  }

  private async startXRMuseum(): Promise<void> {
    if (this.xrLaunched) {
      this.setStatus('XR Blocks музей уже запущен. Нажмите Enter XR или Simulator на экране.', false);
      return;
    }
    try {
      this.setStatus('Инициализация XR Blocks и пространственного музея ФК «Белшина»…', false);
      await launchBelshinaXRMuseum();
      this.xrLaunched = true;
      this.setStatus(
        'Пространственный XR-музей готов! Закройте панель или нажмите кнопку XR-симулятора.',
        false
      );
    } catch (err) {
      this.setStatus(
        err instanceof Error ? err.message : 'Не удалось инициализировать XR Blocks.',
        true
      );
    }
  }

  private async startGenieWorld(): Promise<void> {
    await this.stopGenieWorld();
    try {
      this.genieHandle = await launchBelshinaGenieWorld(
        this.genieVideoEl,
        'First-person nighttime walk onto the lush green pitch of Spartak Football Stadium in Bobruisk Belarus, glowing floodlight towers, crimson and black FC Belshina banners on the stands, atmospheric mist, realistic sports broadcast lighting.',
        (status) => this.setStatus(status, false),
        (err) => this.setStatus(err, true),
        () => {
          this.genieHandle = null;
          this.pressedKeys.clear();
          this.setStatus('Сессия Genie 4 завершена.', false);
        }
      );
    } catch (err) {
      this.genieHandle = null;
      this.setStatus(
        err instanceof Error ? err.message : 'Не удалось запустить живой мир Genie 4.',
        true
      );
    }
  }

  private async stopGenieWorld(): Promise<void> {
    this.pressedKeys.clear();
    if (this.genieHandle) {
      const handle = this.genieHandle;
      this.genieHandle = null;
      await handle.stop();
      this.setStatus('Сессия Genie 4 остановлена.', false);
    }
  }
}
