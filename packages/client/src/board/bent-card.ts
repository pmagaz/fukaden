import {
  Container,
  Matrix,
  Mesh,
  MeshGeometry,
  RenderTexture,
  Texture,
  type Renderer,
} from 'pixi.js';
import { CARD_H, CARD_W } from './board-layout.ts';
import { bendPoint, type PaperPoint } from './paper.ts';
import { COLORS, cssColor } from './theme.ts';

/** Space around the card in its picture: icons and the outline stick out. */
const MARGIN = 20;
const W = CARD_W + MARGIN * 2;
const H = CARD_H + MARGIN * 2;
const COLUMNS = 15;
const ROWS = 19;
const CORNER = 12;

const SHADOW = { x: 12, y: 18, alpha: 0.28 };
/** How dark and how bright the shading gets. */
const DARK = 0.38;
const BRIGHT = 0.4;

const SHADES = 128;
let shades: Texture | null = null;

/** Dark on the left, nothing in the middle, bright on the right. */
function shadeTexture(): Texture {
  if (shades) return shades;
  const canvas = document.createElement('canvas');
  canvas.width = SHADES;
  canvas.height = 1;
  const c = canvas.getContext('2d');
  for (let i = 0; c && i < SHADES; i++) {
    const t = (i / (SHADES - 1)) * 2 - 1;
    c.globalAlpha = t < 0 ? -t * DARK : t * BRIGHT;
    c.fillStyle = cssColor(t < 0 ? COLORS.black : COLORS.white);
    c.fillRect(i, 0, 1, 1);
  }
  shades = Texture.from(canvas);
  return shades;
}

/** A grid over a rectangle around the origin. */
function grid(w: number, h: number): { points: Float32Array; indices: Uint32Array } {
  const points = new Float32Array(COLUMNS * ROWS * 2);
  for (let i = 0; i < COLUMNS * ROWS; i++) {
    points[i * 2] = ((i % COLUMNS) / (COLUMNS - 1) - 0.5) * w;
    points[i * 2 + 1] = (Math.floor(i / COLUMNS) / (ROWS - 1) - 0.5) * h;
  }
  const indices: number[] = [];
  for (let row = 0; row < ROWS - 1; row++) {
    for (let column = 0; column < COLUMNS - 1; column++) {
      const a = row * COLUMNS + column;
      const below = a + COLUMNS;
      indices.push(a, a + 1, below, a + 1, below + 1, below);
    }
  }
  return { points, indices: new Uint32Array(indices) };
}

/** Pulls the points beyond the card's rounded corners onto them, so nothing is shaded outside. */
function roundCorners(points: Float32Array): void {
  const [cx, cy] = [CARD_W / 2 - CORNER, CARD_H / 2 - CORNER];
  for (let i = 0; i < points.length; i += 2) {
    const [x, y] = [points[i] ?? 0, points[i + 1] ?? 0];
    const [ox, oy] = [Math.abs(x) - cx, Math.abs(y) - cy];
    const far = Math.hypot(ox, oy);
    if (ox <= 0 || oy <= 0 || far <= CORNER) continue;
    points[i] = Math.sign(x) * (cx + (ox / far) * CORNER);
    points[i + 1] = Math.sign(y) * (cy + (oy / far) * CORNER);
  }
}

/** Draws a card as a bent sheet: its picture on a grid, shaded, with its shadow below. */
export class BentCard extends Container {
  readonly #flat: Container;
  readonly #renderer: Renderer;
  readonly #picture: RenderTexture;
  readonly #sheet: MeshGeometry;
  readonly #sheetRest: Float32Array;
  readonly #shade: MeshGeometry;
  readonly #shadeRest: Float32Array;
  readonly #shadow: Mesh;
  readonly #point: PaperPoint = { x: 0, y: 0, light: 0 };

  /** `flat`: the card, not in the scene while it is bent. */
  constructor(flat: Container, renderer: Renderer, resolution: number) {
    super();
    this.eventMode = 'none';
    this.#flat = flat;
    this.#renderer = renderer;
    this.#picture = RenderTexture.create({ width: W, height: H, resolution, antialias: true });

    const sheet = grid(W, H);
    this.#sheetRest = sheet.points;
    const uvs = sheet.points.map((p, i) => (i % 2 === 0 ? p / W : p / H) + 0.5);
    this.#sheet = new MeshGeometry({
      positions: sheet.points.slice(),
      uvs,
      indices: sheet.indices,
    });

    const shade = grid(CARD_W, CARD_H);
    roundCorners(shade.points);
    this.#shadeRest = shade.points;
    this.#shade = new MeshGeometry({
      positions: shade.points.slice(),
      uvs: new Float32Array(shade.points.length).fill(0.5),
      indices: shade.indices,
    });

    this.#shadow = new Mesh({ geometry: this.#sheet, texture: this.#picture });
    this.#shadow.tint = COLORS.black;
    this.#shadow.alpha = 0;
    this.#shadow.position.set(SHADOW.x, SHADOW.y);
    this.addChild(
      this.#shadow,
      new Mesh({ geometry: this.#sheet, texture: this.#picture }),
      new Mesh({ geometry: this.#shade, texture: shadeTexture() }),
    );
    this.paint();
  }

  /** Takes the picture of the card again, after the card has changed. */
  paint(): void {
    this.#renderer.render({
      container: this.#flat,
      target: this.#picture,
      transform: new Matrix().translate(W / 2, H / 2),
      clear: true,
      clearColor: [0, 0, 0, 0],
    });
  }

  /** `lift`: from 0 (lying) to 1 (held up). */
  bend(bend: { x: number; y: number }, lift: number): void {
    const p = this.#point;
    const sheet = this.#sheet.positions;
    for (let i = 0; i < sheet.length; i += 2) {
      bendPoint(this.#sheetRest[i] ?? 0, this.#sheetRest[i + 1] ?? 0, bend, p);
      sheet[i] = p.x;
      sheet[i + 1] = p.y;
    }
    const shade = this.#shade.positions;
    const tones = this.#shade.uvs;
    for (let i = 0; i < shade.length; i += 2) {
      bendPoint(this.#shadeRest[i] ?? 0, this.#shadeRest[i + 1] ?? 0, bend, p);
      shade[i] = p.x;
      shade[i + 1] = p.y;
      tones[i] = Math.min(0.99, Math.max(0.01, 0.5 + p.light));
    }
    this.#sheet.getBuffer('aPosition').update();
    this.#shade.getBuffer('aPosition').update();
    this.#shade.getBuffer('aUV').update();
    this.#shadow.alpha = SHADOW.alpha * lift;
  }

  override destroy(): void {
    super.destroy({ children: true });
    this.#sheet.destroy();
    this.#shade.destroy();
    this.#picture.destroy(true);
  }
}
