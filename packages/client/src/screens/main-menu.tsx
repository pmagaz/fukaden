interface MainMenuProps {
  onPlay: () => void;
}

export function MainMenu({ onPlay }: MainMenuProps) {
  return (
    <main className="menu">
      <h1 className="menu__title">Card Game</h1>
      <nav className="menu__actions">
        <button type="button" className="menu__button" onClick={onPlay}>
          Play vs Computer
        </button>
        <button type="button" className="menu__button" disabled title="Coming soon">
          Settings
        </button>
      </nav>
    </main>
  );
}
