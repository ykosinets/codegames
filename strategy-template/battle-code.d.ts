/** Battle Code strategy API. The server uses its own copy of this contract. */
export type Direction = 'north' | 'east' | 'south' | 'west';
export type Heading = 0 | 1 | 2 | 3;
export type Tile = 'ground' | 'forest' | 'brick' | 'steel' | 'base';
export type Action = { type: 'move' | 'shoot' | 'wait' } | { type: 'turn'; direction: Direction };
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export interface Position { x: number; y: number }
export interface Tank extends Position {
  id: number; slot: number; dir: Heading; hp: number; alive: boolean;
  speed: number; lastAction: 'move' | 'shoot' | 'turn' | 'wait' | null;
  hits: number; bricks: number; eliminatedAt: number | null; eliminationReason: string | null;
}
export interface Headquarters extends Position { id: number; hp: number; active: boolean }
export type Shot = { path: Position[]; kind: 'tank' | 'base'; id: number; x: number; y: number }
  | { path: Position[]; kind: 'brick' | 'steel' | 'edge'; x: number; y: number };
export interface StrategyState {
  tick: number; seed: number; width: number; height: number;
  directions: readonly ['north', 'east', 'south', 'west'];
  self: Tank; enemy: Tank | null; enemies: Tank[]; players: Tank[];
  base: Headquarters; enemyBase: Headquarters | null; enemyBases: Headquarters[]; bases: Headquarters[];
  map: Tile[][];
  sensors: { ahead: Position & { terrain: Tile; canMove: boolean }; shot: Shot };
  /** JSON data only, at most 30 KB; reset before each battle. */
  memory: Record<string, JsonValue | undefined>;
}
export type Strategy = (state: StrategyState) => Action;
