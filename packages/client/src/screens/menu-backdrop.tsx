import { menuBackgrounds } from '../menu-background.ts';

/**
 * The picture behind the menu screens. Both pictures stay in place and fade into each other: the
 * main menu shows one, the screens its buttons lead to show the other.
 */
export function MenuBackdrop({ main }: { main: boolean }) {
  const pictures = menuBackgrounds();
  return (
    <div className="menu-backdrop" aria-hidden="true" data-testid="menu-backdrop">
      {(['main', 'other'] as const).map((which) => (
        <div
          key={which}
          className="menu-backdrop__picture"
          data-shown={main === (which === 'main')}
          style={{ backgroundImage: `url('${pictures[which]}')` }}
        />
      ))}
    </div>
  );
}
