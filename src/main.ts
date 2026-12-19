import './styles/main.css';
import { GameController } from './ui/controller';
import { resolveInitialShowCoordinates, saveShowCoordinates } from './ui/coordinates';
import { renderApp, unmountApp } from './ui/renderer';
import { createSoundPlayer, resolveInitialMuted, saveMuted } from './ui/sound';
import { applyTheme, resolveInitialTheme, saveTheme } from './ui/theme';
import { copyTextToClipboard, downloadTextFile, TRANSCRIPT_FILENAME } from './ui/transcript';

export function bootstrap(root: HTMLElement | null): GameController | null {
  if (!root) {
    return null;
  }

  const initialTheme = resolveInitialTheme();
  applyTheme(initialTheme);

  const initialMuted = resolveInitialMuted();
  const initialShowCoordinates = resolveInitialShowCoordinates();
  const soundPlayer = createSoundPlayer({ initialMuted });

  let controller: GameController | null = null;
  controller = new GameController({
    initialTheme,
    initialMuted,
    initialShowCoordinates,
    soundPlayer,
    onDestroy: () => unmountApp(root),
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
        onToggleCoordinates: () => {
          if (controller) {
            const nextShow = controller.toggleCoordinates();
            saveShowCoordinates(nextShow);
          }
        },
        onRequestHint: () => controller?.requestHint(),
        onUndo: () => controller?.undo(),
        onNewGame: () => controller?.newGame(),
        onSelectReplayPly: (ply) => controller?.selectReplayPly(ply),
        onStepReplay: (delta) => controller?.stepReplay(delta),
        onExitReplay: () => controller?.exitReplay(),
        onCopyTranscript: () =>
          controller ? copyTextToClipboard(controller.getTranscript()) : Promise.resolve(false),
        onExportTranscript: () => {
          if (controller) {
            downloadTextFile(TRANSCRIPT_FILENAME, controller.getTranscript());
          }
        },
      });
    },
  });

  return controller;
}

if (typeof document !== 'undefined') {
  bootstrap(document.getElementById('app'));
}
