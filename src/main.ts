import './styles/main.css';
import { createInitialState } from './engine/rules';
import { renderApp } from './ui/renderer';

export function bootstrap(root: HTMLElement | null): void {
  if (!root) {
    return;
  }
  renderApp(
    root,
    {
      game: createInitialState(),
      difficulty: 'medium',
      selectedNode: null,
      legalDestinations: [],
      capturableNodes: [],
      isMachineThinking: false,
    },
    {
      onNodeSelect: () => {},
      onDifficultyChange: () => {},
      onNewGame: () => {},
    },
  );
}

if (typeof document !== 'undefined') {
  bootstrap(document.getElementById('app'));
}
