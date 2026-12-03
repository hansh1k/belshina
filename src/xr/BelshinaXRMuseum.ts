import * as THREE from 'three';
import * as xb from 'xrblocks';
import {CLUB_HONORS, HISTORY_ERAS} from '../data/pagesData.ts';

/**
 * Spatial Trophy & Club History Museum built with XR Blocks (xb.Script + built-in Spatial UI).
 * Displays a manipulable 3D golden Championship 2001 Cup alongside an interactive xb.UICard
 * cycling through FC Belshina's honors and 50-year Bobruisk history (1976–2026).
 */
export class BelshinaXRMuseum extends xb.Script {
  private trophyGroup = new THREE.Group();
  private disposables: Array<{dispose: () => void}> = [];
  private honorIndex = 0;

  private titleText!: xb.UIText;
  private yearsText!: xb.UIText;
  private detailText!: xb.UIText;
  private counterText!: xb.UIText;

  init(): void {
    this.add(new THREE.HemisphereLight(0xffffff, 0x3b1820, 2.8));
    const key = new THREE.DirectionalLight(0xfff3dd, 2.4);
    key.position.set(2.2, 4.2, 2.5);
    this.add(key);

    const crimsonRim = new THREE.DirectionalLight(0xe31837, 1.8);
    crimsonRim.position.set(-2.5, 2.0, -2.0);
    this.add(crimsonRim);

    this.buildSpatialTrophy();
    this.buildSpatialCard();
  }

  private track<T extends {dispose: () => void}>(resource: T): T {
    this.disposables.push(resource);
    return resource;
  }

  private buildSpatialTrophy(): void {
    const goldMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xf4c553,
        metalness: 0.9,
        roughness: 0.2,
      })
    );
    const plinthMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x161218,
        metalness: 0.25,
        roughness: 0.45,
      })
    );
    const crimsonMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xe31837,
        metalness: 0.3,
        roughness: 0.35,
      })
    );

    const plinth = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.11, 0.13, 0.08, 32)),
      plinthMat
    );
    plinth.position.y = 0.04;
    this.trophyGroup.add(plinth);

    const collar = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.114, 0.114, 0.016, 32)),
      crimsonMat
    );
    collar.position.y = 0.075;
    this.trophyGroup.add(collar);

    const lathePts = [
      new THREE.Vector2(0.0, 0.08),
      new THREE.Vector2(0.068, 0.08),
      new THREE.Vector2(0.056, 0.11),
      new THREE.Vector2(0.022, 0.15),
      new THREE.Vector2(0.026, 0.21),
      new THREE.Vector2(0.088, 0.26),
      new THREE.Vector2(0.112, 0.36),
      new THREE.Vector2(0.098, 0.39),
      new THREE.Vector2(0.082, 0.36),
      new THREE.Vector2(0.055, 0.26),
    ];
    const cup = new THREE.Mesh(this.track(new THREE.LatheGeometry(lathePts, 36)), goldMat);
    this.trophyGroup.add(cup);

    const handleGeo = this.track(new THREE.TorusGeometry(0.052, 0.0085, 14, 28, Math.PI * 1.15));
    const leftHandle = new THREE.Mesh(handleGeo, goldMat);
    leftHandle.position.set(-0.095, 0.31, 0);
    leftHandle.rotation.z = Math.PI * 0.45;
    this.trophyGroup.add(leftHandle);

    const rightHandle = new THREE.Mesh(handleGeo, goldMat);
    rightHandle.position.set(0.095, 0.31, 0);
    rightHandle.rotation.z = -Math.PI * 0.45;
    rightHandle.rotation.y = Math.PI;
    this.trophyGroup.add(rightHandle);

    this.trophyGroup.name = 'Кубок чемпиона Беларуси 2001 — ФК Белшина';
    this.trophyGroup.position.set(-0.46, 1.18, -1.12);
    this.trophyGroup.xb = {manipulation: true};
    this.add(this.trophyGroup);
  }

  private buildSpatialCard(): void {
    const first = CLUB_HONORS[0];
    this.yearsText = new xb.UIText({
      text: first.years,
      style: {fontSize: 18, color: '#e31837', textAlign: 'center'},
    });
    this.titleText = new xb.UIText({
      text: first.title,
      style: {fontSize: 28, fontWeight: 'bold', textAlign: 'center'},
    });
    this.detailText = new xb.UIText({
      text: `${first.detail}\n\n${HISTORY_ERAS[3].summary}`,
      style: {
        width: '100%',
        padding: 16,
        backgroundColor: '#121016',
        borderRadius: 14,
        fontSize: 16,
        lineHeight: 1.4,
        whiteSpace: 'pre-line',
      },
    });
    this.counterText = new xb.UIText({
      text: `Экспонат 1 / ${CLUB_HONORS.length}`,
      style: {fontSize: 15, opacity: 0.75, textAlign: 'center'},
    });

    const card = new xb.UICard({
      size: {width: 0.66, height: 'auto'},
      manipulation: true,
      edge: true,
      style: {flexDirection: 'column', gap: 14, padding: 20},
      children: [
        new xb.UIText({
          text: 'ФК «БЕЛШИНА» · XR МУЗЕЙ (1976–2026)',
          style: {fontSize: 20, fontWeight: 'bold', textAlign: 'center'},
        }),
        this.yearsText,
        this.titleText,
        this.detailText,
        this.counterText,
        new xb.UIPanel({
          style: {width: '100%', flexDirection: 'row', gap: 10},
          children: [
            new xb.UIButton({
              label: 'Назад',
              icon: 'arrow_back',
              style: {flexGrow: 1},
              onClick: () => this.stepHonor(-1),
            }),
            new xb.UIButton({
              label: 'Далее',
              icon: 'arrow_forward',
              style: {flexGrow: 1},
              onClick: () => this.stepHonor(1),
            }),
          ],
        }),
        new xb.UIExitButton(),
      ],
    });
    card.name = 'Belshina XR Museum Card';
    card.position.set(0.22, 1.42, -1.15);
    this.add(card);
  }

  private stepHonor(delta: number): void {
    this.honorIndex = (this.honorIndex + delta + CLUB_HONORS.length) % CLUB_HONORS.length;
    const honor = CLUB_HONORS[this.honorIndex];
    const era = HISTORY_ERAS[this.honorIndex % HISTORY_ERAS.length];
    this.yearsText.text = honor.years;
    this.titleText.text = honor.title;
    this.detailText.text = `${honor.detail}\n\n${era.years} — ${era.title}: ${era.summary}`;
    this.counterText.text = `Экспонат ${this.honorIndex + 1} / ${CLUB_HONORS.length}`;
  }

  update(): void {
    const dt = xb.getDeltaTime();
    this.trophyGroup.rotation.y += dt * 0.48;
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
  }
}

let xrInitialized = false;

export async function launchBelshinaXRMuseum(): Promise<void> {
  if (xrInitialized) return;
  xrInitialized = true;
  const options = new xb.Options();
  options.setAppTitle('ФК «Белшина» — XR Музей');
  options.setAppDescription('Пространственный музей трофеев и 50-летней истории ФК «Белшина» Бобруйск.');
  xb.add(new BelshinaXRMuseum());
  await xb.init(options);
}
