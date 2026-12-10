import { BackgroundAssetKey } from './assets';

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
  ENDING_CUTSCENE = 'ENDING_CUTSCENE',
  VICTORY = 'VICTORY',
}

export type PausedModalKind = 'dialogue' | 'safe' | 'fuse' | 'bell' | 'runes' | 'map' | null;

export enum EnemyState {
  IDLE = 'IDLE',
  PATROL = 'PATROL',
  SUSPICIOUS = 'SUSPICIOUS',
  CHASE = 'CHASE',
  ATTACK = 'ATTACK',
  DEATH = 'DEATH',
  BLOCKED = 'BLOCKED',
}

export type InventoryItemId =
  | 'fuse'
  | 'screwdriver'
  | 'basement_key'
  | 'balcony_key'
  | 'candle_dining'
  | 'candle_balcony'
  | 'candle_basement'
  | 'chapel_key'
  | 'music_crank'
  | 'bell_tower_key'
  | 'bell_rope'
  | 'crypt_key'
  | 'bell_clapper'
  | 'rune_1'
  | 'rune_2'
  | 'rune_3'
  | 'sanctum_medallion';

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

export interface Hazard {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  kind: 'water' | 'spikes';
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
  | 'music_box'
  | 'chapel_bell'
  | 'rune_door'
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
  | 'chained_door'
  | 'music_box'
  | 'chapel_bell'
  | 'rune_pedestal'
  | 'rune_door'
  | 'medallion';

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
  triggersGhost?: boolean;
  targetRoomId?: string;
  targetSpawnX?: number;
  targetSpawnY?: number;
  altarIndex?: number;
  dialogue?: DialoguePayload;
  hideType?: 'wardrobe' | 'bed';
}

export type FloorNumber = -2 | -1 | 0 | 1;

export interface RoomTheme {
  floor: FloorNumber;
  floorLabel: string;
  title: string;
  subtitle: string;
  backgroundKey: BackgroundAssetKey;
  wallTop: string;
  wallBottom: string;
  hasWindows: boolean;
  hasChains: boolean;
  fogDensity: number;
}

export interface EnemyConfig {
  id: string;
  kind?: 'ghost' | 'shadow';
  x: number;
  y: number;
  patrolMinX: number;
  patrolMaxX: number;
  patrolSpeed: number;
  chaseSpeed: number;
  visionRange: number;
  isFastChaser?: boolean;
  active?: boolean;
  spawnDelay?: number;
}

export interface LevelData {
  id: string;
  width: number;
  height: number;
  floorY: number;
  theme: RoomTheme;
  platforms: Platform[];
  hazards?: Hazard[];
  pillars: HidingPillar[];
  crates: PushCrate[];
  interactables: Interactable[];
  enemies: EnemyConfig[];
  decorWindows: number[];
  decorSconces: number[];
  mapPos: { floor: FloorNumber; col: number; row: number };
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
  kind: 'dust' | 'fog' | 'ghost_wisp';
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
  musicBoxWound: boolean;
  bellHasClapper: boolean;
  bellHasRope: boolean;
  bellRung: boolean;
  runesPlaced: [boolean, boolean, boolean];
  catacombDoorUnlocked: boolean;
}

export interface RoomPersistedState {
  usedInteractables: string[];
  unlockedDoors: string[];
  visited: boolean;
}

export interface SaveData {
  version: number;
  roomId: string;
  playerX: number;
  playerY: number;
  playerHealth: number;
  inventory: InventoryItemId[];
  usedInteractables: string[];
  unlockedDoors: string[];
  visitedRooms: string[];
  readNotes: string[];
  puzzleState: PuzzleState;
  roomStates?: Record<string, RoomPersistedState>;
  elapsedSeconds: number;
  deaths: number;
}

export interface RoomMapNode {
  id: string;
  title: string;
  floor: FloorNumber;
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
  endingCutsceneElapsed: number;
  endingCutsceneFadingOut: boolean;
  roomId: string;
  floorLabel: string;
  roomTitle: string;
  roomSubtitle: string;
  playerHealth: number;
  maxHealth: number;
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
  totalNotes: number;
  muted: boolean;
  spriteReady: boolean;
  spriteError: boolean;
  assetsReady: boolean;
  assetsLoaded: number;
  assetsTotal: number;
  assetsError: boolean;
  toastMessage: string | null;
  deathReason: string;
  isRevivingAd: boolean;
}
