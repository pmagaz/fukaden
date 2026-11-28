/** Fixed design area; the board is laid out in these units and scaled to fit the window. */
export const DESIGN_WIDTH = 1920;
export const DESIGN_HEIGHT = 1080;

export interface Fit {
  scale: number;
  x: number;
  y: number;
}

/** Letterboxes the 16:9 design area inside a viewport of any size. */
export function fitDesignArea(viewportWidth: number, viewportHeight: number): Fit {
  const scale = Math.min(viewportWidth / DESIGN_WIDTH, viewportHeight / DESIGN_HEIGHT);
  return {
    scale,
    x: (viewportWidth - DESIGN_WIDTH * scale) / 2,
    y: (viewportHeight - DESIGN_HEIGHT * scale) / 2,
  };
}
