import './styles/main.css';
import { GameController } from './ui/controller';
import { renderApp } from './ui/renderer';

export function bootstrap(root: HTMLElement | null): GameController | null {
  if (!root) {
    return null;
  }

  let controller: GameController | null = null;
  controller = new GameController({
    onRender: (view) => {
      renderApp(root, view, {
        onNodeSelect: (node) => controller?.selectNode(node),
        onDifficultyChange: (difficulty) => controller?.setDifficulty(difficulty),
        onFirstPlayerChange: (player) => controller?.setFirstPlayer(player),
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
