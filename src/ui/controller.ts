import {
  chooseAiMove,
  computeHint,
  evaluatePosition,
  type HintResult,
  type PositionEvaluation,
} from '../engine/ai';
import { formatMoveNotation, formatTranscript } from '../engine/notation';
import {
  applyMove,
  createInitialState,
  getCapturableNodes,
  getLegalDestinations,
} from '../engine/rules';
import type {
  Difficulty,
  GameResult,
  GameState,
  HistoryEntry,
  LastMove,
  Move,
  NodeId,
  Player,
} from '../engine/types';
import { DEFAULT_SHOW_COORDINATES } from './coordinates';
import type { ViewState } from './renderer';
import { createNoopSoundPlayer, type SoundEffect, type SoundPlayer } from './sound';
import { DEFAULT_THEME, type ThemeId } from './theme';

function getPrimaryMoveSound(move: Move, action: LastMove['action']): SoundEffect {
  if (move.type === 'capture') {
    return 'capture';
  }
  if (action === 'place') {
    return 'place';
  }
  if (action === 'fly') {
    return 'fly';
  }
  return 'slide';
}

function getOutcomeSound(result: NonNullable<GameResult>): SoundEffect {
  if (result.kind === 'draw') {
    return 'draw';
  }
  return result.winner === 'human' ? 'win' : 'loss';
}

interface UndoSnapshot {
  readonly game: GameState;
  readonly history: readonly HistoryEntry[];
  readonly timeline: readonly GameState[];
}

export interface ControllerOptions {
  readonly initialState?: GameState;
  readonly initialDifficulty?: Difficulty;
  readonly initialFirstPlayer?: Player;
  readonly initialTheme?: ThemeId;
  readonly initialMuted?: boolean;
  readonly initialShowCoordinates?: boolean;
  readonly soundPlayer?: SoundPlayer;
  readonly aiDelayMs?: number;
  readonly aiCaptureDelayMs?: number;
  readonly onRender: (view: ViewState) => void;
  readonly onDestroy?: () => void;
}

export class GameController {
  private game: GameState;
  private difficulty: Difficulty;
  private firstPlayer: Player;
  private theme: ThemeId;
  private isMuted: boolean;
  private showCoordinates: boolean;
  private readonly soundPlayer: SoundPlayer;
  private selectedNode: NodeId | null = null;
  private isMachineThinking = false;
  private activeHint: HintResult | null = null;
  private evaluation: PositionEvaluation;
  private history: readonly HistoryEntry[] = [];
  private timeline: readonly GameState[];
  private replayPly: number | null = null;
  private undoStack: UndoSnapshot[] = [];
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly aiDelayMs: number;
  private readonly aiCaptureDelayMs: number;
  private readonly onRender: (view: ViewState) => void;
  private readonly onDestroy?: () => void;

  constructor(options: ControllerOptions) {
    this.firstPlayer =
      options.initialFirstPlayer ?? options.initialState?.startingPlayer ?? 'human';
    this.game = options.initialState ?? createInitialState(this.firstPlayer);
    this.timeline = [this.game];
    this.evaluation = evaluatePosition(this.game);
    this.difficulty = options.initialDifficulty ?? 'medium';
    this.theme = options.initialTheme ?? DEFAULT_THEME;
    this.isMuted = options.initialMuted ?? options.soundPlayer?.isMuted() ?? false;
    this.showCoordinates = options.initialShowCoordinates ?? DEFAULT_SHOW_COORDINATES;
    this.soundPlayer = options.soundPlayer ?? createNoopSoundPlayer(this.isMuted);
    if (this.soundPlayer.isMuted() !== this.isMuted) {
      this.soundPlayer.setMuted(this.isMuted);
    }
    this.aiDelayMs = options.aiDelayMs ?? 300;
    this.aiCaptureDelayMs = options.aiCaptureDelayMs ?? 360;
    this.onRender = options.onRender;
    this.onDestroy = options.onDestroy;
    this.syncTurn();
  }

  public getViewState(): ViewState {
    const isHumanTurn = this.isHumanTurn();
    const isReplaying = this.replayPly !== null;
    const displayedGame =
      this.replayPly !== null ? (this.timeline[this.replayPly] ?? this.game) : this.game;
    const displayedEvaluation = isReplaying ? evaluatePosition(displayedGame) : this.evaluation;

    const legalDestinations =
      isHumanTurn &&
      this.game.phase === 'moving' &&
      !this.game.pendingCapture &&
      this.selectedNode !== null
        ? getLegalDestinations(this.game, this.selectedNode)
        : [];

    const capturableNodes =
      isHumanTurn && this.game.pendingCapture ? getCapturableNodes(this.game) : [];

    return {
      game: displayedGame,
      difficulty: this.difficulty,
      firstPlayer: this.firstPlayer,
      theme: this.theme,
      isMuted: this.isMuted,
      showCoordinates: this.showCoordinates,
      selectedNode: this.selectedNode,
      legalDestinations,
      capturableNodes,
      isMachineThinking: this.isMachineThinking,
      canUndo: this.undoStack.length > 0,
      history: this.history,
      replayPly: this.replayPly,
      isReplaying,
      liveResult: this.game.result,
      activeHint: this.activeHint,
      canRequestHint: isHumanTurn,
      evaluation: displayedEvaluation,
    };
  }

  public selectNode(node: NodeId): void {
    if (!this.isHumanTurn()) {
      return;
    }

    if (this.game.pendingCapture) {
      const capturable = getCapturableNodes(this.game);
      if (!capturable.includes(node)) {
        return;
      }
      this.applyHumanMove({ type: 'capture', target: node });
      return;
    }

    if (this.game.phase === 'placing') {
      if (this.game.board[node] !== null) {
        return;
      }
      this.pushUndoSnapshot();
      this.applyHumanMove({ type: 'place', to: node });
      return;
    }

    // Moving / Flying phase
    if (this.selectedNode !== null) {
      const legalDestinations = getLegalDestinations(this.game, this.selectedNode);
      if (legalDestinations.includes(node)) {
        this.pushUndoSnapshot();
        this.applyHumanMove({
          type: 'move',
          from: this.selectedNode,
          to: node,
        });
        return;
      }
    }

    if (this.game.board[node] === 'human') {
      this.selectedNode = this.selectedNode === node ? null : node;
      this.emit();
    }
  }

  public setDifficulty(difficulty: Difficulty): void {
    if (this.difficulty === difficulty) {
      return;
    }
    this.difficulty = difficulty;
    this.emit();
  }

  public setFirstPlayer(player: Player): void {
    if (this.firstPlayer === player) {
      return;
    }
    this.firstPlayer = player;
    this.emit();
  }

  public setTheme(theme: ThemeId): void {
    if (this.theme === theme) {
      return;
    }
    this.theme = theme;
    this.emit();
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    this.soundPlayer.setMuted(this.isMuted);
    if (!this.isMuted) {
      this.soundPlayer.unlock();
    }
    this.emit();
    return this.isMuted;
  }

  public toggleCoordinates(): boolean {
    this.showCoordinates = !this.showCoordinates;
    this.emit();
    return this.showCoordinates;
  }

  public requestHint(): HintResult | null {
    if (!this.isHumanTurn()) {
      return null;
    }
    if (this.activeHint !== null) {
      return this.activeHint;
    }
    const hint = computeHint(this.game);
    if (hint === null) {
      return null;
    }
    this.selectedNode = null;
    this.activeHint = hint;
    this.evaluation = hint.evaluation;
    this.emit();
    return hint;
  }

  public selectReplayPly(ply: number): void {
    const total = this.history.length;
    if (total === 0 || !Number.isFinite(ply)) {
      return;
    }
    const clamped = Math.max(0, Math.min(total, Math.trunc(ply)));
    if (clamped >= total) {
      this.exitReplay();
      return;
    }
    if (this.replayPly === clamped) {
      return;
    }
    this.replayPly = clamped;
    this.selectedNode = null;
    this.activeHint = null;
    this.emit();
  }

  public stepReplay(delta: number): void {
    if (this.history.length === 0 || !Number.isFinite(delta)) {
      return;
    }
    const current = this.replayPly ?? this.history.length;
    this.selectReplayPly(current + delta);
  }

  public exitReplay(): void {
    if (this.replayPly === null) {
      return;
    }
    this.replayPly = null;
    this.emit();
  }

  public getTranscript(): string {
    return formatTranscript(this.history, {
      startingPlayer: this.game.startingPlayer,
      result: this.game.result,
    });
  }

  public undo(): void {
    const snapshot = this.undoStack.pop();
    if (!snapshot) {
      return;
    }
    this.clearTimer();
    this.isMachineThinking = false;
    this.replayPly = null;
    this.selectedNode = null;
    this.activeHint = null;
    this.game = snapshot.game;
    this.evaluation = evaluatePosition(this.game);
    this.history = snapshot.history;
    this.timeline = snapshot.timeline;
    this.emit();
  }

  public newGame(): void {
    this.clearTimer();
    if (this.firstPlayer === 'machine') {
      this.soundPlayer.unlock();
    }
    this.game = createInitialState(this.firstPlayer);
    this.timeline = [this.game];
    this.replayPly = null;
    this.selectedNode = null;
    this.activeHint = null;
    this.evaluation = evaluatePosition(this.game);
    this.isMachineThinking = false;
    this.history = [];
    this.undoStack = [];
    this.syncTurn();
  }

  public destroy(): void {
    this.clearTimer();
    this.soundPlayer.dispose();
    this.onDestroy?.();
  }

  private applyHumanMove(move: Move): void {
    this.commitMove(move);
    this.selectedNode = null;
    this.syncTurn();
  }

  private syncTurn(): void {
    if (this.game.phase !== 'gameOver' && this.game.currentPlayer === 'machine') {
      this.scheduleMachineStep(this.aiDelayMs);
    } else {
      this.emit();
    }
  }

  private scheduleMachineStep(delayMs: number): void {
    this.clearTimer();
    this.isMachineThinking = true;
    this.emit();

    this.pendingTimer = setTimeout(() => {
      this.pendingTimer = null;
      if (this.game.phase === 'gameOver' || this.game.currentPlayer !== 'machine') {
        this.isMachineThinking = false;
        this.emit();
        return;
      }

      const move = chooseAiMove(this.game, this.difficulty);
      if (move === null) {
        this.isMachineThinking = false;
        this.emit();
        return;
      }

      const nextGame = this.commitMove(move);

      if (nextGame.phase !== 'gameOver' && nextGame.currentPlayer === 'machine') {
        // Machine formed a mill and needs to execute a follow-up capture
        this.scheduleMachineStep(this.aiCaptureDelayMs);
      } else {
        this.isMachineThinking = false;
        this.emit();
      }
    }, delayMs);
  }

  private pushUndoSnapshot(): void {
    this.undoStack.push({
      game: this.game,
      history: this.history,
      timeline: this.timeline,
    });
  }

  private commitMove(move: Move): GameState {
    const nextGame = applyMove(this.game, move);
    this.game = nextGame;
    this.activeHint = null;
    this.evaluation = evaluatePosition(nextGame);
    const last = nextGame.lastMove;
    if (last === null) {
      return nextGame;
    }

    this.playMoveSounds(move, nextGame);

    if (move.type === 'capture' && this.history.length > 0) {
      const prev = this.history[this.history.length - 1];
      if (prev) {
        const updated: HistoryEntry = {
          ...prev,
          captured: last.captured,
          notation: formatMoveNotation(last),
        };
        this.history = [...this.history.slice(0, -1), updated];
        this.timeline = [...this.timeline.slice(0, -1), nextGame];
        return nextGame;
      }
    }

    const entry: HistoryEntry = {
      ply: this.history.length + 1,
      player: last.player,
      action: last.action,
      from: last.from,
      to: last.to,
      captured: last.captured,
      notation: formatMoveNotation(last),
    };
    this.history = [...this.history, entry];
    this.timeline = [...this.timeline, nextGame];
    return nextGame;
  }

  private playMoveSounds(move: Move, nextGame: GameState): void {
    const last = nextGame.lastMove;
    if (last === null) {
      return;
    }

    this.soundPlayer.play(getPrimaryMoveSound(move, last.action), 0);

    if (nextGame.pendingCapture) {
      this.soundPlayer.play('mill', 0.06);
    }

    if (nextGame.phase === 'gameOver' && nextGame.result !== null) {
      this.soundPlayer.play(getOutcomeSound(nextGame.result), 0.12);
    }
  }

  private clearTimer(): void {
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
  }

  private isHumanTurn(): boolean {
    return (
      this.replayPly === null &&
      this.game.phase !== 'gameOver' &&
      !this.isMachineThinking &&
      this.game.currentPlayer === 'human'
    );
  }

  private emit(): void {
    this.onRender(this.getViewState());
  }
}
