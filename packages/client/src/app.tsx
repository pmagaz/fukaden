import { useState } from 'react';
import { GameScreen } from './screens/game-screen.tsx';
import { MainMenu } from './screens/main-menu.tsx';

export type Screen = 'menu' | 'game';

export function App() {
  const [screen, setScreen] = useState<Screen>('menu');

  return (
    <>
      {screen === 'menu' && <MainMenu onPlay={() => setScreen('game')} />}
      {screen === 'game' && <GameScreen onExit={() => setScreen('menu')} />}
      <div className="rotate-device" role="alert">
        Rotate your device to landscape to play.
      </div>
    </>
  );
}
