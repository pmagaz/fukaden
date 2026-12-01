import type { CSSProperties } from 'react';
import type { SoundName } from '../audio/samples.ts';
import { BUTTON_ART } from '../button-art.ts';

interface Props {
  label: string;
  onClick: () => void;
  /** Played on a click (main.tsx). */
  sound?: SoundName;
}

/** Width of the whole picture that the corners are in scale with, in pixels. */
const PICTURE_W = 220;
const PICTURE_H = PICTURE_W / BUTTON_ART.ratio;

/** The picture stretched like on the board: whole corners; the white around it hangs over. */
function pictureStyle(): CSSProperties {
  const { url, panel, corner, ratio } = BUTTON_ART;
  const over = {
    top: panel.y,
    right: 1 - panel.x - panel.w,
    bottom: 1 - panel.y - panel.h,
    left: panel.x,
  };
  const slices = [
    over.top + corner * ratio,
    over.right + corner,
    over.bottom + corner * ratio,
    over.left + corner,
  ];
  const size = (i: number) => (i % 2 === 0 ? PICTURE_H : PICTURE_W);
  const px = (values: number[]) => values.map((v, i) => `${v * size(i)}px`).join(' ');
  return {
    inset: px([-over.top, -over.right, -over.bottom, -over.left]),
    borderWidth: px(slices),
    borderImageSource: `url(${url})`,
    borderImageSlice: `${slices.map((v) => `${v * 100}%`).join(' ')} fill`,
  };
}

const PICTURE = pictureStyle();

/** The End Turn picture behind a button or tile. */
export function PanelPicture() {
  return <span className="panel-button__picture" style={PICTURE} aria-hidden="true" />;
}

/** A button with the picture of the End Turn button. */
export function PanelButton({ label, onClick, sound = 'select' }: Props) {
  return (
    <button type="button" className="panel-button" data-sound={sound} onClick={onClick}>
      <PanelPicture />
      <span className="panel-button__label">{label}</span>
    </button>
  );
}
