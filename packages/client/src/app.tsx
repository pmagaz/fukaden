import type { ClassId } from '@card-game/engine';
import { useEffect, useState } from 'react';
import { music } from './audio/music.ts';
import { ClassScreen } from './screens/class-screen.tsx';
import { GameScreen } from './screens/game-screen.tsx';
import { MainMenu } from './screens/main-menu.tsx';
import { SettingsScreen } from './screens/settings-screen.tsx';

export type Screen = 'menu' | 'class' | 'game' | 'settings';

export function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [playerClass, setPlayerClass] = useState<ClassId | null>(null);
  const inMenus = screen !== 'game';

  // The game screen starts its own.
  useEffect(() => {
    if (!inMenus) return;
    music.startMenus();
    return () => music.stop();
  }, [inMenus]);

  return (
    <>
      {screen === 'menu' && (
        <MainMenu onPlay={() => setScreen('class')} onSettings={() => setScreen('settings')} />
      )}
      {screen === 'settings' && <SettingsScreen onBack={() => setScreen('menu')} />}
      {screen === 'class' && (
        <ClassScreen
          onBack={() => setScreen('menu')}
          onChoose={(cls) => {
            setPlayerClass(cls);
            setScreen('game');
          }}
        />
      )}
      {screen === 'game' && (
        <GameScreen playerClass={playerClass} onExit={() => setScreen('menu')} />
      )}
      <div className="rotate-device" role="alert">
        Rotate your device to landscape to play.
      </div>
    </>
  );
}
