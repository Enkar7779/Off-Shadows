export enum PlayerState {
  IDLE = 0,
  RUN = 1,
  JUMP = 2,
  INTERACT = 3,
}

export enum GamePhase {
  MENU = 'MENU',
  CUTSCENE = 'CUTSCENE',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  GAME_OVER = 'GAME_OVER',
  VICTORY = 'VICTORY',
}

export type PausedModalKind = 'dialogue' | 'safe' | 'fuse' | 'map' | null;

export enum EnemyState {
  PATROL = 'PATROL',
  SUSPICIOUS = 'SUSPICIOUS',
  CHASE = 'CHASE',
  BLOCKED = 'BLOCKED',
}

export type InventoryItemId =
  | 'fuse'
  | 'screwdriver'
  | 'basement_key'
  | 'balcony_key'
  | 'candle_dining'
  | 'candle_balcony'
  | 'candle_basement';

export interface InventoryItem {
  id: InventoryItemId;
  name: string;
  description: string;
  accentColor: string;
}

export type ThreatLevel = 'safe' | 'hidden' | 'suspicious' | 'danger';

export interface Platform {
  x: number;
  y: number;
  width: number;
  height: number;
  material: 'wood' | 'stone' | 'catwalk' | 'bookshelf';
}

export interface PushCrate {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  minX: number;
  maxX: number;
}

export interface HidingPillar {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DialoguePayload {
  speaker: string;
  lines: string[];
}

export type InteractableKind =
  | 'door'
  | 'stairs'
  | 'note'
  | 'item'
  | 'hide_spot'
  | 'safe'
  | 'fusebox'
  | 'altar'
  | 'exit_gate'
  | 'chained_door';

export type VisualPropStyle =
  | 'door'
  | 'locked_door'
  | 'stairs_up'
  | 'stairs_down'
  | 'note'
  | 'wardrobe'
  | 'bed'
  | 'cabinet'
  | 'mirror'
  | 'book_clue'
  | 'rug'
  | 'sink_tool'
  | 'safe'
  | 'fusebox'
  | 'candle'
  | 'altar'
  | 'gate'
  | 'chained_door';

export interface Interactable {
  id: string;
  kind: InteractableKind;
  visualStyle: VisualPropStyle;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  used: boolean;
  locked?: boolean;
  requiresPower?: boolean;
  requiredItem?: InventoryItemId;
  rewardItems?: InventoryItemId[];
  targetRoomId?: string;
  targetSpawnX?: number;
  targetSpawnY?: number;
  altarIndex?: number;
  dialogue?: DialoguePayload;
  hideType?: 'wardrobe' | 'bed';
}

export interface RoomTheme {
  floor: -1 | 0 | 1;
  floorLabel: string;
  title: string;
  subtitle: string;
  wallTop: string;
  wallBottom: string;
  hasWindows: boolean;
  hasChains: boolean;
  fogDensity: number;
}

export interface EnemyConfig {
  id: string;
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
  patrolSpeed: number;
  chaseSpeed: number;
  visionRange: number;
  isFastChaser?: boolean;
  active?: boolean;
}

export interface LevelData {
  id: string;
  width: number;
  height: number;
  floorY: number;
  theme: RoomTheme;
  platforms: Platform[];
  pillars: HidingPillar[];
  crates: PushCrate[];
  interactables: Interactable[];
  enemies: EnemyConfig[];
  decorWindows: number[];
  decorSconces: number[];
  mapPos: { floor: -1 | 0 | 1; col: number; row: number };
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'dust' | 'fog';
}

export interface InputState {
  moveX: number;
  crouch: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
}

export interface PuzzleState {
  safeUnlocked: boolean;
  fuseBoxUnscrewed: boolean;
  fuseInserted: boolean;
  powerRestored: boolean;
  altarsLit: [boolean, boolean, boolean];
  discoveredCodeDigits: string[];
}

export interface SaveData {
  version: number;
  roomId: string;
  playerX: number;
  playerY: number;
  inventory: InventoryItemId[];
  usedInteractables: string[];
  unlockedDoors: string[];
  visitedRooms: string[];
  readNotes: string[];
  puzzleState: PuzzleState;
  elapsedSeconds: number;
  deaths: number;
}

export interface RoomMapNode {
  id: string;
  title: string;
  floor: -1 | 0 | 1;
  col: number;
  row: number;
  visited: boolean;
  current: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  pausedModal: PausedModalKind;
  cutsceneElapsed: number;
  cutsceneFadingOut: boolean;
  roomId: string;
  floorLabel: string;
  roomTitle: string;
  roomSubtitle: string;
  threat: ThreatLevel;
  heartbeatBpm: number;
  flashlightOn: boolean;
  isHiding: boolean;
  inventory: InventoryItem[];
  nearbyPrompt: string | null;
  dialogue: DialoguePayload | null;
  dialogueLineIndex: number;
  puzzleState: PuzzleState;
  visitedRooms: RoomMapNode[];
  hasSavedGame: boolean;
  deaths: number;
  elapsedSeconds: number;
  notesRead: number;
  muted: boolean;
  spriteReady: boolean;
  spriteError: boolean;
  toastMessage: string | null;
  deathReason: string;
}
