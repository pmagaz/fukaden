import { Application, extend, useApplication } from '@pixi/react';
import { gsap } from 'gsap';
import { Container, Graphics } from 'pixi.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DESIGN_HEIGHT, DESIGN_WIDTH, fitDesignArea, type Fit } from './layout.ts';

extend({ Container, Graphics });

const BACKGROUND = 0x14161f;
const TABLE = 0x232838;

function useDesignFit(): Fit {
  const { app } = useApplication();
  const [fit, setFit] = useState<Fit>(() => fitDesignArea(app.screen.width, app.screen.height));

  useEffect(() => {
    const update = () => setFit(fitDesignArea(app.screen.width, app.screen.height));
    update();
    app.renderer.on('resize', update);
    return () => {
      app.renderer.off('resize', update);
    };
  }, [app]);

  return fit;
}

function DevPulse() {
  const ref = useRef<Graphics>(null);

  // Dev-only check that GSAP drives Pixi display objects; removed once real animations land.
  useEffect(() => {
    const target = ref.current;
    if (!target || !import.meta.env.DEV) return;
    const tween = gsap.to(target.scale, {
      x: 1.15,
      y: 1.15,
      duration: 0.8,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });
    return () => {
      tween.kill();
    };
  }, []);

  const draw = useCallback((g: Graphics) => {
    g.clear().circle(0, 0, 40).fill({ color: 0x6c8cff, alpha: 0.6 });
  }, []);

  if (!import.meta.env.DEV) return null;
  return <pixiGraphics ref={ref} x={DESIGN_WIDTH / 2} y={DESIGN_HEIGHT / 2} draw={draw} />;
}

function DesignArea() {
  const fit = useDesignFit();

  const drawTable = useCallback((g: Graphics) => {
    g.clear().roundRect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT, 32).fill(TABLE);
  }, []);

  return (
    <pixiContainer x={fit.x} y={fit.y} scale={fit.scale}>
      <pixiGraphics draw={drawTable} />
      <DevPulse />
    </pixiContainer>
  );
}

export function BoardStage() {
  const hostRef = useRef<HTMLDivElement>(null);

  return (
    <div ref={hostRef} className="board-stage" data-testid="board-stage">
      <Application
        resizeTo={hostRef}
        background={BACKGROUND}
        resolution={window.devicePixelRatio || 1}
        autoDensity
        antialias
      >
        <DesignArea />
      </Application>
    </div>
  );
}
