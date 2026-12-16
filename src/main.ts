import './styles/main.css';
import { GameController } from './ui/controller';
import { renderApp } from './ui/renderer';
import { createSoundPlayer, resolveInitialMuted, saveMuted } from './ui/sound';
import { applyTheme, resolveInitialTheme, saveTheme } from './ui/theme';

export function bootstrap(root: HTMLElement | null): GameController | null {
  if (!root) {
    return null;
  }

  const initialTheme = resolveInitialTheme();
  applyTheme(initialTheme);

  const initialMuted = resolveInitialMuted();
  const soundPlayer = createSoundPlayer({ initialMuted });

  let controller: GameController | null = null;
  controller = new GameController({
    initialTheme,
    initialMuted,
    soundPlayer,
    onRender: (view) => {
      renderApp(root, view, {
        onNodeSelect: (node) => controller?.selectNode(node),
        onDifficultyChange: (difficulty) => controller?.setDifficulty(difficulty),
        onFirstPlayerChange: (player) => controller?.setFirstPlayer(player),
        onThemeChange: (theme) => {
          applyTheme(theme);
          saveTheme(theme);
          controller?.setTheme(theme);
        },
        onToggleMute: () => {
          if (controller) {
            const nextMuted = controller.toggleMute();
            saveMuted(nextMuted);
          }
        },
        onRequestHint: () => controller?.requestHint(),
        onUndo: () => controller?.undo(),
        onNewGame: () => controller?.newGame(),
      });
    },
  });

  return controller;
}

if (typeof document !== 'undefined') {
  bootstrap(document.getElementById('app'));
}
