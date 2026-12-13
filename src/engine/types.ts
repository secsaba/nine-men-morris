export type Player = 'human' | 'machine';

export type Cell = Player | null;

export type NodeId = number;

export type Phase = 'placing' | 'moving' | 'gameOver';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type Move =
  | { readonly type: 'place'; readonly to: NodeId }
  | { readonly type: 'move'; readonly from: NodeId; readonly to: NodeId }
  | { readonly type: 'capture'; readonly target: NodeId };

export interface LastMove {
  readonly player: Player;
  readonly action: 'place' | 'move' | 'fly';
  readonly from: NodeId | null;
  readonly to: NodeId;
  readonly captured: NodeId | null;
}

export interface HistoryEntry {
  readonly ply: number;
  readonly player: Player;
  readonly action: 'place' | 'move' | 'fly';
  readonly from: NodeId | null;
  readonly to: NodeId;
  readonly captured: NodeId | null;
  readonly notation: string;
}

export type GameResult =
  | null
  | {
      readonly kind: 'win';
      readonly winner: Player;
      readonly reason: 'insufficient-pieces' | 'no-legal-moves';
    }
  | {
      readonly kind: 'draw';
      readonly reason: 'threefold-repetition' | 'fifty-move-rule';
    };

export interface GameState {
  readonly board: readonly Cell[];
  readonly currentPlayer: Player;
  readonly startingPlayer: Player;
  readonly phase: Phase;
  readonly pendingCapture: boolean;
  readonly unplaced: Readonly<Record<Player, number>>;
  readonly captured: Readonly<Record<Player, number>>;
  readonly halfMovesSinceCapture: number;
  readonly positionCounts: Readonly<Record<string, number>>;
  readonly lastMove: LastMove | null;
  readonly result: GameResult;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}
