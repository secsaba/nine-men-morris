import './styles/main.css';
import { GameController } from './ui/controller';
import { renderApp } from './ui/renderer';
import { applyTheme, resolveInitialTheme, saveTheme } from './ui/theme';

export function bootstrap(root: HTMLElement | null): GameController | null {
  if (!root) {
    return null;
  }

  const initialTheme = resolveInitialTheme();
  applyTheme(initialTheme);

  let controller: GameController | null = null;
  controller = new GameController({
    initialTheme,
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
