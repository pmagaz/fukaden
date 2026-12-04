import type { BossId, ClassId } from '@card-game/engine';
import { useCallback, useEffect, useState } from 'react';
import { music } from './audio/music.ts';
import type { ServerConnection } from './connection/server-connection.ts';
import { menuAssets } from './preload/screen-assets.ts';
import { BossScreen } from './screens/boss-screen.tsx';
import { ClassScreen } from './screens/class-screen.tsx';
import { GameScreen } from './screens/game-screen.tsx';
import { Preload } from './screens/loading-screen.tsx';
import { MainMenu } from './screens/main-menu.tsx';
import { MenuBackdrop } from './screens/menu-backdrop.tsx';
import { OnlineScreen } from './screens/online-screen.tsx';
import { SettingsScreen } from './screens/settings-screen.tsx';

export type Screen = 'menu' | 'boss' | 'class' | 'game' | 'settings' | 'online';

export function App() {
  return (
    <>
      <Preload assets={menuAssets()} title="Loading…">
        <Screens />
      </Preload>
      <div className="rotate-device" role="alert">
        Rotate your device to landscape to play.
      </div>
    </>
  );
}

function Screens() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [playerClass, setPlayerClass] = useState<ClassId | null>(null);
  /** The opponent of a challenge. */
  const [boss, setBoss] = useState<BossId | null>(null);
  /** The online match being played; null in a local game. */
  const [online, setOnline] = useState<ServerConnection | null>(null);
  const inMenus = screen !== 'game';
  const toMenu = useCallback(() => setScreen('menu'), []);
  const onMatched = useCallback((connection: ServerConnection) => {
    setOnline(connection);
    setScreen('game');
  }, []);

  // The game screen starts its own.
  useEffect(() => {
    if (!inMenus) return;
    music.startMenus();
    return () => music.stop();
  }, [inMenus]);

  return (
    <>
      {inMenus && <MenuBackdrop main={screen === 'menu'} />}
      {screen === 'menu' && (
        <MainMenu
          onChallenges={() => setScreen('boss')}
          onPlayers={() => {
            setBoss(null);
            setOnline(null);
            setScreen('class');
          }}
          onOnline={() => setScreen('online')}
          onSettings={() => setScreen('settings')}
        />
      )}
      {screen === 'settings' && <SettingsScreen onBack={() => setScreen('menu')} />}
      {screen === 'online' && <OnlineScreen onBack={toMenu} onMatched={onMatched} />}
      {screen === 'boss' && (
        <BossScreen
          onBack={() => setScreen('menu')}
          onChoose={(id) => {
            setOnline(null);
            setBoss(id);
            setScreen('class');
          }}
        />
      )}
      {screen === 'class' && (
        <ClassScreen
          boss={boss}
          onBack={() => setScreen(boss ? 'boss' : 'menu')}
          onChoose={(cls) => {
            setOnline(null);
            setPlayerClass(cls);
            setScreen('game');
          }}
        />
      )}
      {screen === 'game' && (
        <GameScreen
          playerClass={playerClass}
          boss={boss}
          online={online}
          onExit={() => {
            online?.dispose(); // Leaving a running match concedes it.
            setOnline(null);
            setScreen('menu');
          }}
          onOnlineAgain={() => {
            online?.dispose();
            setOnline(null);
            setScreen('online');
          }}
        />
      )}
    </>
  );
}
