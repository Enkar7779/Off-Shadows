import { AssetManager } from './assets';
import { SoundManager } from './audio';
import { Ghost, ShadowEnemy } from './enemies';
import { requestRewardedAd } from './hooks';
import { createMansionRooms, INVENTORY_CATALOG } from './levels';
import { Player } from './player';
import {
  DialoguePayload,
  EnemyState,
  FloorNumber,
  GamePhase,
  HudSnapshot,
  InputState,
  Interactable,
  InventoryItemId,
  LevelData,
  Particle,
  PausedModalKind,
  Platform,
  PuzzleState,
  RoomMapNode,
  RoomPersistedState,
  SaveData,
  ThreatLevel,
} from './types';

const SAVE_STORAGE_KEY = 'silent_shadows_save_v3';

function createDefaultPuzzleState(): PuzzleState {
  return {
    safeUnlocked: false,
    fuseBoxUnscrewed: false,
    fuseInserted: false,
    powerRestored: false,
    altarsLit: [false, false, false],
    discoveredCodeDigits: [],
    musicBoxWound: false,
    bellHasClapper: false,
    bellHasRope: false,
    bellRung: false,
    runesPlaced: [false, false, false],
    catacombDoorUnlocked: false,
  };
}

export class SilentShadowsEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private assets: AssetManager;
  private audio: SoundManager;
  private player: Player;

  private rooms: Record<string, LevelData> = {};
  private level!: LevelData;
  private roomId = 'foyer';
  private enemies: ShadowEnemy[] = [];
  private particles: Particle[] = [];

  private phase: GamePhase = GamePhase.MENU;
  private pausedModal: PausedModalKind = null;
  private cutsceneElapsed = 0;
  private cutsceneFadingOut = false;
  private endingCutsceneElapsed = 0;
  private endingCutsceneFadingOut = false;

  private playerHealth = 100;
  private readonly maxHealth = 100;
  private invulnTimer = 0;
  private isRevivingAd = false;

  private inventory = new Set<InventoryItemId>();
  private usedInteractables = new Set<string>();
  private unlockedDoors = new Set<string>();
  private visitedRooms = new Set<string>(['foyer']);
  private readNotes = new Set<string>();
  private puzzleState: PuzzleState = createDefaultPuzzleState();

  private activeDialogue: DialoguePayload | null = null;
  private dialogueLineIndex = 0;
  private deaths = 0;
  private elapsedSeconds = 0;
  private simClock = 0;
  private deathReason = '';

  private cameraX = 0;
  private shakeTimer = 0;
  private shakeMagnitude = 0;
  private lightningAlpha = 0;
  private nextLightningTime = 11;
  private bgFadeAlpha = 1;
  private toastMessage: string | null = null;
  private toastTimer = 0;

  private transitionAlpha = 0;
  private transitionDir: 'none' | 'out' | 'in' = 'none';
  private pendingTransition: {
    roomId: string;
    spawnX: number;
    spawnY: number;
  } | null = null;

  private roomEntryX = 160;
  private roomEntryY = 412;
  private lastSafeRoomId = 'foyer';
  private lastSafeX = 160;
  private lastSafeY = 412;

  private threat: ThreatLevel = 'safe';
  private heartbeatBpm = 60;
  private nearbyInteractable: Interactable | null = null;

  private input: InputState = {
    moveX: 0,
    crouch: false,
    jumpPressed: false,
    interactPressed: false,
  };
  private keyState = {
    left: false,
    right: false,
    down: false,
  };
  private joystickX = 0;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudEmitClock = 0;
  private totalNoteCount = 27;
  private onHudChange: (snapshot: HudSnapshot) => void;

  constructor(canvas: HTMLCanvasElement, onHudChange: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.onHudChange = onHudChange;
    this.assets = new AssetManager(() => {
      if (this.assets.ghostImage) {
        Ghost.setSpriteImage(this.assets.ghostImage);
      }
      this.emitHud();
    });
    Ghost.preloadSprite(() => {
      this.emitHud();
    });
    this.audio = new SoundManager();
    this.player = new Player(() => {
      this.emitHud();
    });

    this.rooms = createMansionRooms();
    this.totalNoteCount = this.countTotalNotes();
    this.enterRoom('foyer', 200, 412, false);
    this.emitHud();
  }

  private countTotalNotes(): number {
    let total = 0;
    for (const room of Object.values(this.rooms)) {
      for (const item of room.interactables) {
        if (item.kind === 'note') total += 1;
      }
    }
    return total;
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.assets.destroy();
    this.audio.destroy();
  }

  private hasValidSave(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as SaveData;
      return Boolean(parsed && parsed.version >= 2 && this.rooms[parsed.roomId]);
    } catch {
      return false;
    }
  }

  private buildRoomStatesSnapshot(): Record<string, RoomPersistedState> {
    const map: Record<string, RoomPersistedState> = {};
    for (const room of Object.values(this.rooms)) {
      map[room.id] = {
        usedInteractables: room.interactables.filter((i) => i.used).map((i) => i.id),
        unlockedDoors: room.interactables
          .filter((i) => (i.kind === 'door' || i.kind === 'stairs' || i.kind === 'rune_door' || i.kind === 'exit_gate') && !i.locked)
          .map((i) => i.id),
        visited: this.visitedRooms.has(room.id),
      };
    }
    return map;
  }

  private saveProgress(): void {
    try {
      const payload: SaveData = {
        version: 3,
        roomId: this.roomId,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
        playerHealth: Math.max(0, Math.round(this.playerHealth)),
        inventory: Array.from(this.inventory),
        usedInteractables: Array.from(this.usedInteractables),
        unlockedDoors: Array.from(this.unlockedDoors),
        visitedRooms: Array.from(this.visitedRooms),
        readNotes: Array.from(this.readNotes),
        puzzleState: this.puzzleState,
        roomStates: this.buildRoomStatesSnapshot(),
        elapsedSeconds: Math.floor(this.elapsedSeconds),
        deaths: this.deaths,
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  public startNewGame(): void {
    if (!this.assets.ready || !this.player.spriteLoaded) return;
    this.audio.stopEndingAmbientTrack();
    this.audio.init(true);
    this.audio.startBgmPlaylist();
    try {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    this.rooms = createMansionRooms();
    this.inventory.clear();
    this.usedInteractables.clear();
    this.unlockedDoors.clear();
    this.visitedRooms = new Set(['foyer']);
    this.readNotes.clear();
    this.puzzleState = createDefaultPuzzleState();
    this.playerHealth = this.maxHealth;
    this.invulnTimer = 0;
    this.isRevivingAd = false;
    this.deaths = 0;
    this.elapsedSeconds = 0;
    this.player.flashlightOn = true;
    this.activeDialogue = null;
    this.pausedModal = null;
    this.enterRoom('foyer', 200, 412, false);
    this.phase = GamePhase.CUTSCENE;
    this.cutsceneElapsed = 0;
    this.cutsceneFadingOut = false;
    this.endingCutsceneElapsed = 0;
    this.endingCutsceneFadingOut = false;
    this.saveProgress();
    this.emitHud();
  }

  public skipCutscene(): void {
    if (this.phase !== GamePhase.CUTSCENE || this.cutsceneFadingOut) return;
    this.cutsceneFadingOut = true;
    this.transitionDir = 'out';
    this.transitionAlpha = 0;
    this.pendingTransition = null;
    this.emitHud();
  }

  public skipEndingCutscene(): void {
    if (this.phase !== GamePhase.ENDING_CUTSCENE || this.endingCutsceneFadingOut) return;
    this.endingCutsceneFadingOut = true;
    this.transitionDir = 'out';
    this.transitionAlpha = 0;
    this.pendingTransition = null;
    this.audio.stopEndingAmbientTrack();
    this.emitHud();
  }

  public returnToMenu(): void {
    this.audio.stopEndingAmbientTrack();
    this.audio.pauseBgm();
    this.isRevivingAd = false;
    this.pausedModal = null;
    this.activeDialogue = null;
    this.phase = GamePhase.MENU;
    this.emitHud();
  }

  public async attemptAdRevive(): Promise<void> {
    if (this.phase !== GamePhase.GAME_OVER || this.isRevivingAd) return;
    this.isRevivingAd = true;
    this.emitHud();

    const result = await requestRewardedAd('revive');
    this.isRevivingAd = false;

    if (result.rewarded) {
      this.audio.init(false);
      this.audio.startBgmPlaylist();
      this.playerHealth = Math.max(1, Math.round(this.maxHealth * 0.5));
      this.invulnTimer = 2.0;
      const safeRoomId = this.rooms[this.lastSafeRoomId] ? this.lastSafeRoomId : this.roomId;
      this.enterRoom(safeRoomId, this.lastSafeX, this.lastSafeY, true);
      this.pausedModal = null;
      this.phase = GamePhase.PLAYING;
      this.showToast('با ۵۰٪ سلامتی در آخرین نقطه امن زنده شدی!');
      this.emitHud();
      return;
    }

    this.pausedModal = null;
    this.phase = GamePhase.MENU;
    this.showToast('تبلیغ در دسترس نیست');
    this.emitHud();
  }

  public continueSavedGame(): void {
    if (!this.assets.ready || !this.player.spriteLoaded) return;
    this.audio.stopEndingAmbientTrack();
    this.audio.init(true);
    this.audio.startBgmPlaylist();
    this.isRevivingAd = false;
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) {
        this.startNewGame();
        return;
      }
      const save = JSON.parse(raw) as SaveData;
      this.rooms = createMansionRooms();
      this.inventory = new Set(save.inventory || []);
      this.usedInteractables = new Set(save.usedInteractables || []);
      this.unlockedDoors = new Set(save.unlockedDoors || []);
      this.visitedRooms = new Set(save.visitedRooms || ['foyer']);
      this.readNotes = new Set(save.readNotes || []);
      this.puzzleState = {
        ...createDefaultPuzzleState(),
        ...(save.puzzleState || {}),
      };
      this.elapsedSeconds = save.elapsedSeconds || 0;
      this.deaths = save.deaths || 0;
      this.playerHealth =
        typeof save.playerHealth === 'number' && save.playerHealth > 0
          ? Math.min(this.maxHealth, save.playerHealth)
          : this.maxHealth;
      this.invulnTimer = 0;

      // Sync persisted interactable & door states across all 34 rooms
      for (const room of Object.values(this.rooms)) {
        const roomSnap = save.roomStates?.[room.id];
        if (roomSnap?.visited) {
          this.visitedRooms.add(room.id);
        }
        for (const item of room.interactables) {
          if (
            this.usedInteractables.has(item.id) ||
            roomSnap?.usedInteractables.includes(item.id)
          ) {
            item.used = true;
            this.usedInteractables.add(item.id);
          }
          if (
            this.unlockedDoors.has(item.id) ||
            roomSnap?.unlockedDoors.includes(item.id)
          ) {
            item.locked = false;
            this.unlockedDoors.add(item.id);
          }
          if (item.id === 'storage_to_ritual' && this.puzzleState.powerRestored) {
            item.locked = false;
          }
          if (item.id === 'chapel_to_catacombs' && this.puzzleState.bellRung) {
            item.locked = false;
          }
          if (item.id === 'catacomb_rune_door' && this.puzzleState.catacombDoorUnlocked) {
            item.locked = false;
          }
          if (
            item.id === 'ritual_final_exit' &&
            this.puzzleState.altarsLit.every(Boolean) &&
            this.inventory.has('sanctum_medallion')
          ) {
            item.locked = false;
          }
        }
      }

      const targetRoom = this.rooms[save.roomId] ? save.roomId : 'foyer';
      const spawnX = typeof save.playerX === 'number' ? save.playerX : 160;
      const spawnY = typeof save.playerY === 'number' ? save.playerY : 412;
      this.enterRoom(targetRoom, spawnX, spawnY, false, typeof save.playerY === 'number');
      this.pausedModal = null;
      this.phase = GamePhase.PLAYING;
      this.showToast('پیشرفت ذخیره‌شده بازیابی شد');
      this.emitHud();
    } catch {
      this.startNewGame();
    }
  }

  public retryCurrentRoom(): void {
    this.audio.init(false);
    this.audio.startBgmPlaylist();
    this.playerHealth = this.maxHealth;
    this.invulnTimer = 1.0;
    this.enterRoom(this.roomId, this.roomEntryX, this.roomEntryY, true);
    this.phase = GamePhase.PLAYING;
    this.emitHud();
  }

  private enterRoom(
    targetRoomId: string,
    spawnX: number,
    spawnY: number,
    saveOnEnter = true,
    preserveExactY = false
  ): void {
    const target = this.rooms[targetRoomId];
    if (!target) return;
    this.roomId = targetRoomId;
    this.level = target;
    this.visitedRooms.add(targetRoomId);

    // Adjust spawnY authored for legacy 98px height so player feet sit squarely on target surface
    const adjustedY = preserveExactY
      ? Math.min(spawnY, target.floorY - this.player.height)
      : spawnY + 98 - this.player.height;

    this.roomEntryX = spawnX;
    this.roomEntryY = adjustedY;
    this.lastSafeRoomId = targetRoomId;
    this.lastSafeX = spawnX;
    this.lastSafeY = adjustedY;

    // Unlock shortcut back down from basement_storage once player arrives from catacomb_sanctum
    if (targetRoomId === 'basement_storage' && this.visitedRooms.has('catacomb_sanctum')) {
      const shortcut = target.interactables.find((i) => i.id === 'storage_to_catacomb_sanctum');
      if (shortcut) {
        shortcut.locked = false;
        this.unlockedDoors.add('storage_to_catacomb_sanctum');
      }
    }

    this.enemies = target.enemies.map((cfg) =>
      cfg.kind === 'shadow' ? new ShadowEnemy(cfg) : new Ghost(cfg)
    );
    this.player.reset(spawnX, adjustedY);
    this.cameraX = Math.max(0, this.player.x - this.canvas.width * 0.35);
    this.threat = 'safe';
    this.nearbyInteractable = null;
    this.bgFadeAlpha = saveOnEnter ? 0 : 1;
    this.seedParticles();

    if (saveOnEnter) {
      this.saveProgress();
    }
    this.emitHud();
  }

  private spawnAmbushGhost(): void {
    if (!Ghost.isSpriteReady()) {
      Ghost.preloadSprite();
      return;
    }
    const spawnOffset = this.player.x > this.level.width * 0.5 ? -310 : 310;
    const gx = Math.max(
      40,
      Math.min(this.level.width - 140, this.player.x + spawnOffset)
    );
    const ghost = new Ghost({
      id: `ambush_ghost_${Date.now()}`,
      kind: 'ghost',
      x: gx,
      y: 210,
      patrolMinX: 60,
      patrolMaxX: this.level.width - 100,
      patrolSpeed: 95,
      chaseSpeed: 176,
      visionRange: 500,
      spawnDelay: 0.25,
      active: true,
    });
    this.enemies.push(ghost);
    this.audio.playMonsterGrowl();
    this.shake(0.35, 5);
    this.showToast('شبح عمارت ظاهر شد! ۱۰ ثانیه فرار کن یا پنهان شو!');
  }

  private beginRoomTransition(roomId: string, spawnX: number, spawnY: number): void {
    if (this.transitionDir !== 'none') return;
    this.pendingTransition = { roomId, spawnX, spawnY };
    this.transitionDir = 'out';
    this.transitionAlpha = 0;
  }

  private seedParticles(): void {
    this.particles = [];
    for (let i = 0; i < 55; i++) {
      this.particles.push({
        x: Math.random() * this.level.width,
        y: 60 + Math.random() * (this.level.floorY - 40),
        vx: (Math.random() - 0.5) * 14,
        vy: -4 - Math.random() * 10,
        radius: 1 + Math.random() * 2.2,
        alpha: 0.14 + Math.random() * 0.32,
        life: Math.random() * 10,
        maxLife: 8 + Math.random() * 8,
        kind: 'dust',
      });
    }
    const fogCount = Math.round(24 * this.level.theme.fogDensity);
    for (let i = 0; i < fogCount; i++) {
      this.particles.push({
        x: Math.random() * this.level.width,
        y: this.level.floorY - 8 - Math.random() * 48,
        vx: 10 + Math.random() * 16,
        vy: (Math.random() - 0.5) * 3,
        radius: 48 + Math.random() * 68,
        alpha: 0.04 + Math.random() * 0.055,
        life: Math.random() * 12,
        maxLife: 12,
        kind: 'fog',
      });
    }
  }

  public setKeyboardMove(dir: 'left' | 'right' | 'down', pressed: boolean): void {
    this.keyState[dir] = pressed;
    this.syncMoveInput();
  }

  public setJoystickMove(moveX: number, crouch: boolean): void {
    this.joystickX = moveX;
    this.input.crouch = crouch || this.keyState.down;
    this.syncMoveInput();
  }

  private syncMoveInput(): void {
    const kb = (this.keyState.right ? 1 : 0) - (this.keyState.left ? 1 : 0);
    if (kb !== 0) {
      this.input.moveX = kb;
    } else {
      this.input.moveX = this.joystickX;
    }
    this.input.crouch = this.keyState.down;
  }

  public triggerJump(): void {
    this.audio.init(false);
    if (this.phase === GamePhase.PLAYING) {
      if (this.player.isHidingInside) {
        this.player.isHidingInside = false;
        this.player.isHiding = false;
        this.showToast('از مخفیگاه بیرون آمدی');
        this.emitHud();
        return;
      }
      this.input.jumpPressed = true;
    }
  }

  public triggerInteract(): void {
    this.audio.init(false);
    if (this.phase === GamePhase.PAUSED && this.pausedModal === 'dialogue') {
      this.advanceDialogue();
      return;
    }
    if (this.phase === GamePhase.PLAYING) {
      this.input.interactPressed = true;
    }
  }

  public toggleFlashlight(): void {
    this.audio.init(false);
    this.player.flashlightOn = !this.player.flashlightOn;
    this.showToast(
      this.player.flashlightOn ? 'چراغ‌قوه روشن شد' : 'چراغ‌قوه خاموش شد (مناسب برای مخفی‌کاری)'
    );
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.init(false);
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public toggleMap(): void {
    if (this.phase === GamePhase.PLAYING) {
      this.phase = GamePhase.PAUSED;
      this.pausedModal = 'map';
      this.emitHud();
    } else if (this.phase === GamePhase.PAUSED && this.pausedModal === 'map') {
      this.phase = GamePhase.PLAYING;
      this.pausedModal = null;
      this.emitHud();
    }
  }

  public advanceDialogue(): void {
    if (!this.activeDialogue) return;
    if (this.dialogueLineIndex < this.activeDialogue.lines.length - 1) {
      this.dialogueLineIndex += 1;
      this.emitHud();
      return;
    }
    this.activeDialogue = null;
    this.dialogueLineIndex = 0;
    this.pausedModal = null;
    this.phase = GamePhase.PLAYING;
    this.emitHud();
  }

  public closePuzzleModal(): void {
    if (this.phase === GamePhase.PAUSED && this.pausedModal !== 'dialogue') {
      this.pausedModal = null;
      this.phase = GamePhase.PLAYING;
      this.emitHud();
    }
  }

  // Puzzle B: Library Safe (Code 4-7-1-2)
  public submitSafeCode(code: string): boolean {
    if (code === '4712') {
      this.puzzleState.safeUnlocked = true;
      this.usedInteractables.add('lib_safe');
      const safeObj = this.rooms.library?.interactables.find((i) => i.id === 'lib_safe');
      if (safeObj) safeObj.used = true;

      this.inventory.add('basement_key');
      this.inventory.add('balcony_key');
      this.audio.playPickup();
      this.saveProgress();

      this.openDialogue({
        speaker: 'گاوصندوق کتابخانه گشوده شد',
        lines: [
          'قفل سنگین گاوصندوق با صدای تیک بلندی باز شد!',
          'درون آن دو کلید مهم پیدا کردی: «کلید زیرزمین» (برای راهروی شرقی طبقه همکف) و «کلید بالکن» (برای درِ بالکن همین طبقه).',
        ],
      });
      return true;
    }
    this.audio.playWrongPuzzle();
    this.shake(0.25, 4);
    return false;
  }

  // Puzzle A: Boiler Room Fuse Box
  public unscrewFuseBox(): boolean {
    if (!this.inventory.has('screwdriver')) {
      this.audio.playWrongPuzzle();
      return false;
    }
    this.puzzleState.fuseBoxUnscrewed = true;
    this.audio.playDoorCreak();
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public insertFuse(): boolean {
    if (!this.puzzleState.fuseBoxUnscrewed || !this.inventory.has('fuse')) {
      this.audio.playWrongPuzzle();
      return false;
    }
    this.puzzleState.fuseInserted = true;
    this.puzzleState.powerRestored = true;
    this.usedInteractables.add('boiler_fusebox');
    const box = this.rooms.boiler_room?.interactables.find((i) => i.id === 'boiler_fusebox');
    if (box) box.used = true;

    const ritualDoor = this.rooms.basement_storage?.interactables.find(
      (i) => i.id === 'storage_to_ritual'
    );
    if (ritualDoor) {
      ritualDoor.locked = false;
      this.unlockedDoors.add('storage_to_ritual');
    }

    this.audio.playSecretSlide();
    this.shake(0.45, 5);
    this.saveProgress();

    this.openDialogue({
      speaker: 'برق عمارت وصل شد!',
      lines: [
        'با جا زدن فیوز جدید، لامپ‌های زیرزمین سوسو زدند و صدای باز شدن قفل الکترونیکی از انبار زیرزمین به گوش رسید!',
        'اکنون درِ برقی «تالار آیین» باز است.',
      ],
    });
    return true;
  }

  // West Wing Puzzle 1: Chapel Bell
  public attachBellClapper(): boolean {
    if (!this.inventory.has('bell_clapper')) {
      this.audio.playWrongPuzzle();
      return false;
    }
    this.puzzleState.bellHasClapper = true;
    this.audio.playPickup();
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public attachBellRope(): boolean {
    if (!this.inventory.has('bell_rope')) {
      this.audio.playWrongPuzzle();
      return false;
    }
    this.puzzleState.bellHasRope = true;
    this.audio.playPickup();
    this.saveProgress();
    this.emitHud();
    return true;
  }

  public ringChapelBell(): boolean {
    if (!this.puzzleState.bellHasClapper || !this.puzzleState.bellHasRope) {
      this.audio.playWrongPuzzle();
      return false;
    }
    this.puzzleState.bellRung = true;
    this.usedInteractables.add('chapel_bell');
    const bellObj = this.rooms.chapel?.interactables.find((i) => i.id === 'chapel_bell');
    if (bellObj) bellObj.used = true;

    const secretStair = this.rooms.chapel?.interactables.find(
      (i) => i.id === 'chapel_to_catacombs'
    );
    if (secretStair) {
      secretStair.locked = false;
      this.unlockedDoors.add('chapel_to_catacombs');
    }

    this.inventory.add('rune_3');
    this.audio.playSecretSlide();
    this.shake(0.7, 7);
    this.saveProgress();

    this.openDialogue({
      speaker: 'ناقوس نمازخانه به صدا درآمد!',
      lines: [
        'طنین سنگین ناقوس در سراسر بال غربی پیچید! سنگی در کف نمازخانه کنار رفت و پلکان «دخمه‌های زیرزمینی» نمایان شد!',
        'همچنین از لرزش محراب، سومین سنگ «رون خونین» سقوط کرد و به وسایل تو اضافه شد.',
      ],
    });
    return true;
  }

  // West Wing Puzzle 2: Blood Rune Door in Catacombs
  public placeBloodRune(slotIndex: 0 | 1 | 2): boolean {
    const runeIds: InventoryItemId[] = ['rune_1', 'rune_2', 'rune_3'];
    const needed = runeIds[slotIndex];
    if (!this.inventory.has(needed)) {
      this.audio.playWrongPuzzle();
      return false;
    }
    this.puzzleState.runesPlaced[slotIndex] = true;
    this.audio.playPickup();

    if (this.puzzleState.runesPlaced.every(Boolean)) {
      this.puzzleState.catacombDoorUnlocked = true;
      this.usedInteractables.add('catacomb_rune_door');
      this.unlockedDoors.add('catacomb_rune_door');
      const runeDoor = this.rooms.catacomb_rune_hall?.interactables.find(
        (i) => i.id === 'catacomb_rune_door'
      );
      if (runeDoor) {
        runeDoor.locked = false;
        runeDoor.used = true;
      }

      this.audio.playSecretSlide();
      this.shake(0.65, 6);
      this.saveProgress();
      this.openDialogue({
        speaker: 'دروازه سه رون خونین گشوده شد!',
        lines: [
          'هر سه رون خونین روی دروازه سنگی درخشیدند و سنگ عظیم به کنار لغزید.',
          'راه ورود به «محراب طلسم خونین» باز شده است!',
        ],
      });
      return true;
    }

    this.saveProgress();
    this.emitHud();
    return true;
  }

  private openDialogue(payload: DialoguePayload): void {
    this.activeDialogue = payload;
    this.dialogueLineIndex = 0;
    this.pausedModal = 'dialogue';
    this.phase = GamePhase.PAUSED;
    this.input.moveX = 0;
    this.keyState.left = false;
    this.keyState.right = false;
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.2;
    this.emitHud();
  }

  private shake(duration: number, magnitude: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMagnitude = Math.max(this.shakeMagnitude, magnitude);
  }

  private update(dt: number): void {
    this.simClock += dt;

    if (this.transitionDir === 'out') {
      this.transitionAlpha = Math.min(1, this.transitionAlpha + dt * 3.2);
      if (this.transitionAlpha >= 1) {
        if (this.cutsceneFadingOut) {
          this.cutsceneFadingOut = false;
          this.phase = GamePhase.PLAYING;
          this.transitionDir = 'in';
          this.emitHud();
        } else if (this.endingCutsceneFadingOut) {
          this.endingCutsceneFadingOut = false;
          this.phase = GamePhase.VICTORY;
          this.audio.stopEndingAmbientTrack();
          this.transitionDir = 'in';
          this.emitHud();
        } else if (this.pendingTransition) {
          const next = this.pendingTransition;
          this.pendingTransition = null;
          this.enterRoom(next.roomId, next.spawnX, next.spawnY, true);
          this.transitionDir = 'in';
        }
      }
      return;
    } else if (this.transitionDir === 'in') {
      this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 3.2);
      if (this.transitionAlpha <= 0) {
        this.transitionDir = 'none';
      }
    }

    if (this.bgFadeAlpha < 1) {
      // 0.5-second smooth fade-in for newly entered room backgrounds
      this.bgFadeAlpha = Math.min(1, this.bgFadeAlpha + dt * 2.0);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastMessage = null;
        this.emitHud();
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    if (this.level.theme.hasWindows) {
      if (this.simClock >= this.nextLightningTime) {
        this.nextLightningTime = this.simClock + 12 + Math.random() * 16;
        this.lightningAlpha = 0.55;
      }
      if (this.lightningAlpha > 0) {
        this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 1.8);
      }
    } else {
      this.lightningAlpha = 0;
    }

    this.updateParticles(dt);

    if (this.phase === GamePhase.CUTSCENE) {
      this.cutsceneElapsed += dt;
      this.heartbeatBpm = this.audio.update(this.simClock, 9999, false);
      this.input.jumpPressed = false;
      this.input.interactPressed = false;
      this.input.moveX = 0;

      if (this.cutsceneElapsed >= 29.4 && !this.cutsceneFadingOut) {
        this.cutsceneFadingOut = true;
        this.transitionDir = 'out';
        this.transitionAlpha = 0;
      }

      this.hudEmitClock += dt;
      if (this.hudEmitClock >= 0.08) {
        this.hudEmitClock = 0;
        this.emitHud();
      }
      return;
    }

    if (this.phase === GamePhase.ENDING_CUTSCENE) {
      this.endingCutsceneElapsed += dt;
      this.heartbeatBpm = this.audio.update(this.simClock, 9999, false);
      this.input.jumpPressed = false;
      this.input.interactPressed = false;
      this.input.moveX = 0;

      if (this.endingCutsceneElapsed >= 19.5 && !this.endingCutsceneFadingOut) {
        this.endingCutsceneFadingOut = true;
        this.transitionDir = 'out';
        this.transitionAlpha = 0;
      }

      this.hudEmitClock += dt;
      if (this.hudEmitClock >= 0.08) {
        this.hudEmitClock = 0;
        this.emitHud();
      }
      return;
    }

    if (this.phase !== GamePhase.PLAYING) {
      this.heartbeatBpm = this.audio.update(this.simClock, 9999, false);
      this.input.jumpPressed = false;
      this.input.interactPressed = false;
      return;
    }

    this.elapsedSeconds += dt;

    // Update player
    this.player.update(
      dt,
      this.input,
      this.level.platforms,
      this.level.crates,
      this.level.pillars,
      this.level.width,
      () => this.audio.playFootstep(this.simClock),
      () => this.audio.playJump()
    );

    this.input.jumpPressed = false;

    // Record safe respawn spot when firmly on solid floor away from hazards
    const playerHb = this.player.getHitbox();
    if (this.player.grounded) {
      const hazards = this.level.hazards ?? [];
      const nearHazard = hazards.some(
        (hz) =>
          playerHb.x + playerHb.width + 20 > hz.x &&
          playerHb.x - 20 < hz.x + hz.width
      );
      if (!nearHazard && this.player.y <= this.level.floorY - this.player.height + 4) {
        this.lastSafeRoomId = this.roomId;
        this.lastSafeX = this.player.x;
        this.lastSafeY = this.player.y;
      }
    }

    // Check water pits and spike traps using aligned player hitbox
    if (this.level.hazards && this.level.hazards.length > 0 && this.invulnTimer <= 0) {
      const px0 = playerHb.x + 6;
      const px1 = playerHb.x + playerHb.width - 6;
      const py0 = playerHb.y + 12;
      const py1 = playerHb.y + playerHb.height;

      for (const hz of this.level.hazards) {
        const hit =
          px1 > hz.x &&
          px0 < hz.x + hz.width &&
          py1 > hz.y &&
          py0 < hz.y + hz.height;
        if (hit) {
          this.playerHealth = Math.max(0, this.playerHealth - 35);
          this.invulnTimer = 1.25;
          this.audio.playWrongPuzzle();
          this.shake(0.4, 8);

          if (this.playerHealth <= 0) {
            this.triggerGameOver(
              hz.kind === 'water'
                ? 'در آب‌های عمیق و یخ‌زده دخمه غرق شدی.'
                : 'تله‌های تیغِ آهنی دخمه تو را از پا درآورد.'
            );
            return;
          }

          this.player.x = this.lastSafeX;
          this.player.y = this.lastSafeY;
          this.player.vx = 0;
          this.player.vy = 0;
          this.showToast(
            hz.kind === 'water'
              ? 'در آب‌های دخمه افتادی! (-۳۵ سلامت)'
              : 'به تله تیغ برخورد کردی! (-۳۵ سلامت)'
          );
          this.emitHud();
          break;
        }
      }
    }

    this.nearbyInteractable = this.findNearestInteractable();

    if (this.input.interactPressed) {
      this.input.interactPressed = false;
      if (this.nearbyInteractable) {
        if (this.nearbyInteractable.kind !== 'hide_spot') {
          this.player.triggerInteract();
        }
        this.handleInteract(this.nearbyInteractable);
        if (this.phase !== GamePhase.PLAYING) return;
      } else if (this.player.isHidingInside) {
        this.player.isHidingInside = false;
        this.player.isHiding = false;
        this.emitHud();
      } else {
        this.player.triggerInteract();
      }
    }

    // Update Ghost & Shadow enemies
    let minDistance = 9999;
    let anyChasing = false;
    let anySuspicious = false;

    for (const enemy of this.enemies) {
      const result = enemy.update(dt, this.player, this.level.crates, () => {
        this.audio.playMonsterGrowl();
        this.shake(0.35, 5);
      });

      if (result.spawnedParticles && result.spawnedParticles.length > 0) {
        this.particles.push(...result.spawnedParticles);
      }

      if (!enemy.active || result.removed) continue;
      if (result.distance < minDistance) minDistance = result.distance;
      if (enemy.state === EnemyState.CHASE || enemy.state === EnemyState.ATTACK) {
        anyChasing = true;
      }
      if (enemy.state === EnemyState.SUSPICIOUS) anySuspicious = true;

      if (result.damageDealt > 0 && this.invulnTimer <= 0) {
        this.playerHealth = Math.max(0, this.playerHealth - result.damageDealt);
        this.invulnTimer = 1.45;
        this.audio.playCatchScream();
        this.shake(0.5, 10);

        if (this.playerHealth <= 0 || result.caughtPlayer) {
          this.triggerGameOver('شبح عمارت در تاریکی تو را به چنگ آورد.');
          return;
        }
        this.showToast(`شبح به تو حمله کرد! (-${result.damageDealt} سلامت)`);
        this.emitHud();
      }
    }

    // Remove vanished Ghosts
    this.enemies = this.enemies.filter((e) => !e.removed);

    if (this.player.isHidingInside || this.player.isHiding) {
      this.threat = 'hidden';
    } else if (anyChasing) {
      this.threat = 'danger';
    } else if (anySuspicious || minDistance < 250) {
      this.threat = 'suspicious';
    } else {
      this.threat = 'safe';
    }

    this.heartbeatBpm = this.audio.update(this.simClock, minDistance, true);

    // Smooth camera follow inside room
    const targetCamX = Math.max(
      0,
      Math.min(
        this.level.width - this.canvas.width,
        this.player.x + this.player.width / 2 - this.canvas.width * 0.45 + this.player.facing * 50
      )
    );
    this.cameraX += (targetCamX - this.cameraX) * Math.min(1, 6.5 * dt);

    this.hudEmitClock += dt;
    if (this.hudEmitClock >= 0.08) {
      this.hudEmitClock = 0;
      this.emitHud();
    }
  }

  private findNearestInteractable(): Interactable | null {
    const hb = this.player.getHitbox();
    const px = hb.x + hb.width / 2;
    const py = hb.y + hb.height / 2;
    let best: Interactable | null = null;
    let bestScore = Infinity;

    for (const item of this.level.interactables) {
      if (
        item.used &&
        item.kind !== 'door' &&
        item.kind !== 'stairs' &&
        item.kind !== 'note' &&
        item.kind !== 'hide_spot' &&
        item.kind !== 'chained_door' &&
        item.kind !== 'rune_door'
      ) {
        continue;
      }

      const gapX = Math.max(0, item.x - (hb.x + hb.width), hb.x - (item.x + item.width));
      const gapY = Math.max(0, item.y - (hb.y + hb.height), hb.y - (item.y + item.height));
      const isDoorLike =
        item.kind === 'door' ||
        item.kind === 'rune_door' ||
        item.kind === 'chained_door' ||
        item.kind === 'exit_gate';
      const maxGapX = isDoorLike ? 22 : 34;

      if (gapX <= maxGapX && gapY <= 30) {
        const ix = item.x + item.width / 2;
        const iy = item.y + item.height / 2;
        const score = gapX * 2 + Math.abs(px - ix) * 0.25 + Math.abs(py - iy) * 0.12;
        if (score < bestScore) {
          bestScore = score;
          best = item;
        }
      }
    }
    return best;
  }

  private handleInteract(item: Interactable): void {
    if (item.kind === 'hide_spot') {
      const nowHidden = this.player.toggleHidingSpot(item.x + item.width / 2);
      if (nowHidden) {
        this.player.flashlightOn = false;
        this.showToast('در مخفیگاه پنهان شدی — شبح نمی‌تواند به تو آسیب بزند');
      } else {
        this.showToast('از مخفیگاه خارج شدی');
      }
      this.emitHud();
      return;
    }

    if (item.kind === 'note' || item.kind === 'chained_door') {
      if (item.kind === 'note' && !this.readNotes.has(item.id)) {
        this.readNotes.add(item.id);
      }
      item.used = true;
      this.usedInteractables.add(item.id);

      if (item.id === 'bed1_mirror_clue' && !this.puzzleState.discoveredCodeDigits.includes('۱: ۴')) {
        this.puzzleState.discoveredCodeDigits.push('۱: ۴');
      } else if (item.id === 'bed2_book_clue' && !this.puzzleState.discoveredCodeDigits.includes('۲و۳: ۷-۱')) {
        this.puzzleState.discoveredCodeDigits.push('۲و۳: ۷-۱');
      } else if (item.id === 'bed3_rug_clue' && !this.puzzleState.discoveredCodeDigits.includes('۴: ۲')) {
        this.puzzleState.discoveredCodeDigits.push('۴: ۲');
      }

      this.saveProgress();
      if (item.dialogue) {
        this.openDialogue(item.dialogue);
      }
      return;
    }

    if (item.kind === 'item') {
      if (item.used) return;
      item.used = true;
      this.usedInteractables.add(item.id);
      if (item.rewardItems) {
        for (const reward of item.rewardItems) {
          this.inventory.add(reward);
        }
        this.audio.playPickup();
        const firstName = INVENTORY_CATALOG[item.rewardItems[0]].name;
        this.showToast(`«${firstName}» برداشته شد`);
      }
      if (item.triggersGhost) {
        this.spawnAmbushGhost();
      }
      this.saveProgress();
      if (item.dialogue) {
        this.openDialogue(item.dialogue);
      } else {
        this.emitHud();
      }
      return;
    }

    if (item.kind === 'safe') {
      if (this.puzzleState.safeUnlocked) return;
      this.pausedModal = 'safe';
      this.phase = GamePhase.PAUSED;
      this.emitHud();
      return;
    }

    if (item.kind === 'fusebox') {
      if (this.puzzleState.powerRestored) return;
      this.pausedModal = 'fuse';
      this.phase = GamePhase.PAUSED;
      this.emitHud();
      return;
    }

    if (item.kind === 'music_box') {
      if (this.puzzleState.musicBoxWound) return;
      if (!this.inventory.has('music_crank')) {
        this.audio.playWrongPuzzle();
        this.openDialogue({
          speaker: 'جعبه موسیقی خاموش',
          lines: [
            'این جعبه موسیقی قدیمی دسته کوک ندارد. به دنبال «دسته جعبه موسیقی» در کلبه گورستان بگرد!',
          ],
        });
        return;
      }
      this.puzzleState.musicBoxWound = true;
      item.used = true;
      this.usedInteractables.add(item.id);
      this.inventory.add('bell_tower_key');
      this.audio.playSecretSlide();
      this.saveProgress();
      this.openDialogue({
        speaker: 'ملودی جعبه موسیقی',
        lines: [
          'دسته را جا زدی و کوک کردی. نغمه‌ای وهم‌آور در نمازخانه پیچید و محفظه مخفی جعبه باز شد!',
          'درون آن «کلید برج ناقوس» را پیدا کردی.',
        ],
      });
      return;
    }

    if (item.kind === 'chapel_bell') {
      if (this.puzzleState.bellRung) return;
      this.pausedModal = 'bell';
      this.phase = GamePhase.PAUSED;
      this.emitHud();
      return;
    }

    if (item.kind === 'rune_door') {
      if (!item.locked || this.puzzleState.catacombDoorUnlocked) {
        if (item.targetRoomId) {
          this.audio.playDoorCreak();
          this.beginRoomTransition(
            item.targetRoomId,
            item.targetSpawnX ?? 140,
            item.targetSpawnY ?? this.level.floorY - 98
          );
        }
        return;
      }
      this.pausedModal = 'runes';
      this.phase = GamePhase.PAUSED;
      this.emitHud();
      return;
    }

    if (item.kind === 'altar') {
      const idx = item.altarIndex ?? 0;
      if (this.puzzleState.altarsLit[idx]) return;

      if (item.requiredItem && this.inventory.has(item.requiredItem)) {
        this.puzzleState.altarsLit[idx] = true;
        item.used = true;
        this.usedInteractables.add(item.id);
        this.audio.playPickup();
        this.showToast(`شمع روی محراب ${idx + 1} روشن شد!`);

        if (this.puzzleState.altarsLit.every(Boolean)) {
          if (this.inventory.has('sanctum_medallion')) {
            const exitGate = this.level.interactables.find((i) => i.id === 'ritual_final_exit');
            if (exitGate) {
              exitGate.locked = false;
              this.unlockedDoors.add('ritual_final_exit');
            }
            this.audio.playSecretSlide();
            this.shake(0.75, 6);
            this.saveProgress();
            this.openDialogue({
              speaker: 'آیین نهایی کامل شد!',
              lines: [
                'هر سه شعله درخشیدند و طلسم خونین دخمه‌ها نیز در هم شکست!',
                'دروازه رهایی در انتهای تالار گشوده است — از عمارت خارج شو!',
              ],
            });
            return;
          }

          this.saveProgress();
          this.openDialogue({
            speaker: 'سه شمع روشن شد، اما...',
            lines: [
              'هر سه شمع روشن شدند، اما قفل دومِ دروازه به «طلسم خونین دخمه» بسته است!',
              'از مسیر آشپزخانه به ایوان غربی، گورستان، نمازخانه و دخمه‌های زیرزمینی بال غربی برو تا طلسم خونین را بیاوری.',
            ],
          });
          return;
        }
        this.saveProgress();
        this.emitHud();
      } else {
        this.audio.playWrongPuzzle();
        const reqName = item.requiredItem ? INVENTORY_CATALOG[item.requiredItem].name : 'شمع';
        this.openDialogue({
          speaker: `محراب ${idx + 1}`,
          lines: [
            `روی این محراب سنگی جای شمع خالی است. برای روشن کردن آن باید «${reqName}» را پیدا کنی.`,
          ],
        });
      }
      return;
    }

    if (item.kind === 'door' || item.kind === 'stairs') {
      if (item.locked) {
        if (item.requiresPower) {
          if (this.puzzleState.powerRestored) {
            item.locked = false;
            this.unlockedDoors.add(item.id);
          } else {
            this.audio.playWrongPuzzle();
            this.openDialogue({
              speaker: 'درِ برقی قفل‌شده',
              lines: [
                'برق این درِ آهنی قطع است! باید در «موتورخانه» جعبه فیوز خراب را با پیچ‌گوشتی باز کرده و فیوز سالم را در آن قرار دهی.',
              ],
            });
            return;
          }
        } else if (item.requiredItem && this.inventory.has(item.requiredItem)) {
          item.locked = false;
          this.unlockedDoors.add(item.id);
          this.audio.playDoorCreak();
          this.showToast(`قفل با «${INVENTORY_CATALOG[item.requiredItem].name}» باز شد`);
          this.saveProgress();
        } else if (!item.requiredItem && item.dialogue) {
          this.audio.playWrongPuzzle();
          this.openDialogue(item.dialogue);
          return;
        } else {
          this.audio.playWrongPuzzle();
          const keyName = item.requiredItem ? INVENTORY_CATALOG[item.requiredItem].name : 'کلید';
          this.openDialogue({
            speaker: 'درِ قفل‌شده',
            lines: [`برای باز کردن این در به «${keyName}» نیاز داری.`],
          });
          return;
        }
      }

      if (item.targetRoomId) {
        this.audio.playDoorCreak();
        this.beginRoomTransition(
          item.targetRoomId,
          item.targetSpawnX ?? 140,
          item.targetSpawnY ?? this.level.floorY - 98
        );
      }
      return;
    }

    if (item.kind === 'exit_gate') {
      if (this.puzzleState.altarsLit.every(Boolean) && this.inventory.has('sanctum_medallion')) {
        item.locked = false;
      }
      if (item.locked) {
        this.audio.playWrongPuzzle();
        this.openDialogue({
          speaker: 'دروازه رهایی مهر و موم شده',
          lines: [
            'برای گشودن دروازه رهایی باید هم هر سه شمع آیینی را روی محراب‌ها روشن کنی و هم «طلسم خونین دخمه» را از بال غربی بیاوری.',
          ],
        });
        return;
      }
      this.triggerVictory();
    }
  }

  private triggerGameOver(reason: string): void {
    this.deaths += 1;
    this.deathReason = reason;
    this.phase = GamePhase.GAME_OVER;
    this.audio.playCatchScream();
    this.shake(0.5, 10);
    this.saveProgress();
    this.emitHud();
  }

  private triggerVictory(): void {
    this.audio.playDoorCreak();
    this.phase = GamePhase.ENDING_CUTSCENE;
    this.endingCutsceneElapsed = 0;
    this.endingCutsceneFadingOut = false;
    this.audio.startEndingAmbientTrack();
    try {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    this.emitHud();
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.kind === 'dust') {
        p.x += Math.sin(this.simClock * 0.9 + p.y * 0.03) * 6 * dt;
        if (p.y < 30 || p.life >= p.maxLife) {
          p.y = this.level.floorY - 15 - Math.random() * 100;
          p.x = Math.random() * this.level.width;
          p.life = 0;
        }
      } else if (p.kind === 'fog') {
        if (p.x > this.level.width + 80) {
          p.x = -80;
        }
      } else if (p.kind === 'ghost_wisp') {
        p.alpha = Math.max(0, p.alpha - dt * 0.65);
        if (p.life >= p.maxLife || p.alpha <= 0) {
          this.particles.splice(i, 1);
        }
      }
    }
  }

  private render(): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTimer > 0) {
      shakeX = (Math.random() - 0.5) * this.shakeMagnitude * 2;
      shakeY = (Math.random() - 0.5) * this.shakeMagnitude * 2;
    }

    const scale = Math.max(0.65, h / 640);
    const viewWorldW = w / scale;
    const clampedCamX = Math.max(
      0,
      Math.min(Math.max(0, this.level.width - viewWorldW), this.cameraX)
    );

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(shakeX, shakeY);

    this.drawBackground(ctx, clampedCamX, viewWorldW, 640);

    // World layer 1: room props, platforms, hazards, and doors
    ctx.save();
    ctx.translate(-clampedCamX, 0);
    this.drawRoomDecor(ctx);
    this.drawPlatforms(ctx);
    this.drawHazards(ctx);
    this.drawInteractables(ctx);
    ctx.restore();

    // Darkness & flashlight beam over environment (never hides player or Ghost)
    this.drawDarknessVignette(ctx, clampedCamX, viewWorldW, 640);

    // World layer 2: grounded shadow, player, Ghost/Shadow enemies, and particles
    ctx.save();
    ctx.translate(-clampedCamX, 0);

    this.drawPlayerShadow(ctx);

    // Flash player slightly during damage invulnerability
    if (this.invulnTimer <= 0 || Math.floor(this.invulnTimer * 14) % 2 === 0) {
      this.player.draw(ctx);
    }

    for (const enemy of this.enemies) {
      enemy.draw(ctx);
    }

    this.drawParticles(ctx);

    ctx.restore();

    ctx.restore();

    if (this.threat === 'danger' || (this.threat === 'suspicious' && this.heartbeatBpm > 72)) {
      const pulse = 0.5 + 0.5 * Math.sin(this.simClock * (this.heartbeatBpm / 14));
      const redAlpha = (this.threat === 'danger' ? 0.3 : 0.14) * pulse;
      const edgeGrad = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.28,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.72
      );
      edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(1, `rgba(153, 27, 27, ${redAlpha})`);
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, w, h);
    }

    if (this.transitionAlpha > 0) {
      ctx.fillStyle = `rgba(3, 4, 7, ${this.transitionAlpha})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawBackground(
    ctx: CanvasRenderingContext2D,
    camX: number,
    viewW: number,
    viewH: number
  ): void {
    // Base black fill beneath the 0.5s background fade-in
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, viewW, viewH);

    const bgImg = this.assets.getRoomBackground(this.roomId, this.level.theme.backgroundKey);
    if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
      const imgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
      const canvasRatio = viewW / viewH;

      // object-fit: cover scaling so the background covers the canvas without distortion
      let drawW = viewW;
      let drawH = viewH;
      if (canvasRatio > imgRatio) {
        drawW = viewW;
        drawH = viewW / imgRatio;
      } else {
        drawH = viewH;
        drawW = viewH * imgRatio;
      }

      const overflowX = Math.max(0, drawW - viewW);
      const maxCam = Math.max(1, this.level.width - viewW);
      const camRatio = Math.max(0, Math.min(1, camX / maxCam));
      const drawX = overflowX > 0 ? -overflowX * camRatio : (viewW - drawW) * 0.5;
      const drawY = (viewH - drawH) * 0.5;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, this.bgFadeAlpha));
      ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
      ctx.restore();
    }

    // Semi-transparent dark overlay below platforms and characters for crisp readability
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(0, 0, viewW, viewH);

    if (this.level.theme.hasWindows && this.lightningAlpha > 0) {
      ctx.fillStyle = `rgba(186, 208, 240, ${this.lightningAlpha * 0.16})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  private drawRoomDecor(ctx: CanvasRenderingContext2D): void {
    const theme = this.level.theme;

    for (const sx of this.level.decorSconces) {
      const flicker = Math.sin(this.simClock * 9 + sx) * 3;
      ctx.save();
      const glow = ctx.createRadialGradient(sx, 265, 2, sx, 265, 68 + flicker);
      glow.addColorStop(0, 'rgba(245, 158, 11, 0.24)');
      glow.addColorStop(0.5, 'rgba(217, 119, 6, 0.06)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, 265, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (theme.hasChains) {
      ctx.save();
      ctx.strokeStyle = 'rgba(82, 82, 91, 0.42)';
      ctx.lineWidth = 3;
      for (let cx = 220; cx < this.level.width; cx += 310) {
        const sway = Math.sin(this.simClock * 1.4 + cx) * 6;
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.quadraticCurveTo(cx + sway, 110, cx + sway * 1.3, 225);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawPlatforms(ctx: CanvasRenderingContext2D): void {
    for (const p of this.level.platforms) {
      this.drawStyledPlatform(ctx, p);
    }
  }

  private drawHazards(ctx: CanvasRenderingContext2D): void {
    const hazards = this.level.hazards ?? [];
    for (const hz of hazards) {
      ctx.save();
      if (hz.kind === 'water') {
        const waterGrad = ctx.createLinearGradient(0, hz.y, 0, hz.y + hz.height);
        waterGrad.addColorStop(0, 'rgba(14, 58, 92, 0.85)');
        waterGrad.addColorStop(0.5, 'rgba(7, 29, 49, 0.96)');
        waterGrad.addColorStop(1, 'rgba(2, 8, 16, 1)');
        ctx.fillStyle = waterGrad;
        ctx.fillRect(hz.x, hz.y, hz.width, hz.height);

        // Animated ripples on surface
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let wx = hz.x; wx <= hz.x + hz.width; wx += 14) {
          const wy = hz.y + Math.sin(this.simClock * 3.5 + wx * 0.08) * 2.5;
          if (wx === hz.x) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();
      } else {
        // Rusted iron spike traps
        const spikeCount = Math.max(3, Math.floor(hz.width / 16));
        const spikeW = hz.width / spikeCount;
        ctx.fillStyle = '#52525b';
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < spikeCount; i++) {
          const sx = hz.x + i * spikeW;
          ctx.beginPath();
          ctx.moveTo(sx, hz.y + hz.height);
          ctx.lineTo(sx + spikeW / 2, hz.y);
          ctx.lineTo(sx + spikeW, hz.y + hz.height);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  private drawPlayerShadow(ctx: CanvasRenderingContext2D): void {
    if (this.player.isHidingInside) return;

    const hb = this.player.getHitbox();
    const footY = this.player.y + this.player.height;
    let surfaceY = this.level.floorY;

    for (const p of this.level.platforms) {
      if (hb.x + hb.width > p.x && hb.x < p.x + p.width && p.y >= footY - 8) {
        surfaceY = Math.min(surfaceY, p.y);
      }
    }
    for (const c of this.level.crates) {
      if (hb.x + hb.width > c.x && hb.x < c.x + c.width && c.y >= footY - 8) {
        surfaceY = Math.min(surfaceY, c.y);
      }
    }

    const heightAbove = Math.max(0, surfaceY - footY);
    if (heightAbove > 240) return;

    const cx = this.player.getFootCenterX();
    const rx = Math.max(20, 42 - heightAbove * 0.14);
    const ry = Math.max(5, 10 - heightAbove * 0.03);
    const alpha = Math.max(0.14, 0.58 - heightAbove * 0.0025);

    ctx.save();
    ctx.translate(cx, surfaceY + 1);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    grad.addColorStop(0, `rgba(0, 0, 0, ${alpha})`);
    grad.addColorStop(0.6, `rgba(0, 0, 0, ${alpha * 0.52})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawStyledPlatform(ctx: CanvasRenderingContext2D, p: Platform): void {
    ctx.save();
    if (p.y >= this.level.floorY - 4) {
      // Ground floor: dark, semi-transparent blend hiding the seam between background & physics floor
      const floorBlend = ctx.createLinearGradient(0, p.y - 18, 0, p.y + p.height);
      floorBlend.addColorStop(0, 'rgba(0, 0, 0, 0)');
      floorBlend.addColorStop(0.14, 'rgba(0, 0, 0, 0.58)');
      floorBlend.addColorStop(1, 'rgba(0, 0, 0, 0.78)');
      ctx.fillStyle = floorBlend;
      ctx.fillRect(p.x, p.y - 18, p.width, p.height + 18);
      ctx.restore();
      return;
    }

    if (p.material === 'wood' || p.material === 'catwalk' || p.material === 'bookshelf') {
      const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
      grad.addColorStop(0, p.material === 'bookshelf' ? 'rgba(42, 26, 17, 0.92)' : 'rgba(34, 21, 14, 0.92)');
      grad.addColorStop(1, 'rgba(10, 7, 5, 0.94)');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.fillStyle = 'rgba(217, 160, 102, 0.12)';
      ctx.fillRect(p.x, p.y, p.width, 2);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1.5;
      for (let x = p.x + 56; x < p.x + p.width; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x, p.y);
        ctx.lineTo(x, p.y + Math.min(28, p.height));
        ctx.stroke();
      }
    } else {
      const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
      grad.addColorStop(0, 'rgba(34, 39, 48, 0.92)');
      grad.addColorStop(1, 'rgba(9, 11, 15, 0.95)');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.1)';
      ctx.fillRect(p.x, p.y, p.width, 2);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 2;
      for (let x = p.x + 74; x < p.x + p.width; x += 74) {
        ctx.beginPath();
        ctx.moveTo(x, p.y);
        ctx.lineTo(x, p.y + Math.min(34, p.height));
        ctx.stroke();
      }
    }
    if (p.height < 40) {
      const shadow = ctx.createLinearGradient(0, p.y + p.height, 0, p.y + p.height + 16);
      shadow.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
      shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadow;
      ctx.fillRect(p.x, p.y + p.height, p.width, 16);
    }
    ctx.restore();
  }

  private drawInteractables(ctx: CanvasRenderingContext2D): void {
    for (const item of this.level.interactables) {
      const isNearby = this.nearbyInteractable?.id === item.id;
      const isDoorVisual =
        item.visualStyle === 'door' ||
        item.visualStyle === 'locked_door' ||
        item.visualStyle === 'chained_door' ||
        item.visualStyle === 'rune_door' ||
        item.visualStyle === 'gate';

      ctx.save();

      if (isNearby && !isDoorVisual) {
        ctx.shadowColor = 'rgba(245, 158, 11, 0.6)';
        ctx.shadowBlur = 10;
      }

      switch (item.visualStyle) {
        case 'door':
        case 'locked_door': {
          // Dark gothic wooden doorway with soft recessed panels and under-door glow
          ctx.fillStyle = '#090605';
          ctx.fillRect(item.x - 4, item.y - 4, item.width + 8, item.height + 4);

          const woodGrad = ctx.createLinearGradient(item.x, item.y, item.x + item.width, item.y);
          woodGrad.addColorStop(0, '#160e0a');
          woodGrad.addColorStop(0.5, '#21140e');
          woodGrad.addColorStop(1, '#120b07');
          ctx.fillStyle = woodGrad;
          ctx.fillRect(item.x, item.y, item.width, item.height - 3);

          // Vertical oak plank grooves
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.lineWidth = 1.5;
          for (let px = item.x + 18; px < item.x + item.width - 8; px += 18) {
            ctx.beginPath();
            ctx.moveTo(px, item.y + 8);
            ctx.lineTo(px, item.y + item.height - 8);
            ctx.stroke();
          }

          // Recessed wood panels (upper & lower)
          ctx.strokeStyle = 'rgba(8, 5, 4, 0.85)';
          ctx.lineWidth = 2;
          ctx.strokeRect(item.x + 12, item.y + 18, item.width - 24, item.height * 0.36);
          ctx.strokeRect(item.x + 12, item.y + item.height * 0.48, item.width - 24, item.height * 0.4);

          // Iron hinges
          ctx.fillStyle = '#1f2329';
          ctx.fillRect(item.x + 2, item.y + 34, 10, 5);
          ctx.fillRect(item.x + 2, item.y + item.height - 54, 10, 5);

          // Aged subtle doorknob
          ctx.fillStyle = item.locked ? '#7f1d1d' : isNearby ? '#b48a4e' : '#6e5636';
          ctx.beginPath();
          ctx.arc(item.x + item.width - 16, item.y + item.height * 0.54, 4, 0, Math.PI * 2);
          ctx.fill();

          // Faint light seeping from the narrow gap underneath the door
          const glowAlpha = isNearby ? 0.4 : 0.2;
          const underGlow = ctx.createRadialGradient(
            item.x + item.width / 2,
            item.y + item.height,
            4,
            item.x + item.width / 2,
            item.y + item.height + 6,
            item.width * 0.82
          );
          if (item.locked) {
            underGlow.addColorStop(0, `rgba(185, 28, 28, ${glowAlpha})`);
            underGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          } else {
            underGlow.addColorStop(0, `rgba(245, 190, 110, ${glowAlpha})`);
            underGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          }
          ctx.fillStyle = underGlow;
          ctx.fillRect(item.x - 18, item.y + item.height - 4, item.width + 36, 28);

          ctx.fillStyle = item.locked
            ? `rgba(220, 38, 38, ${glowAlpha * 1.4})`
            : `rgba(251, 191, 36, ${glowAlpha * 1.3})`;
          ctx.fillRect(item.x + 2, item.y + item.height - 3, item.width - 4, 2.5);
          break;
        }
        case 'chained_door': {
          ctx.fillStyle = '#090605';
          ctx.fillRect(item.x - 5, item.y - 5, item.width + 10, item.height + 5);
          ctx.fillStyle = '#18100b';
          ctx.fillRect(item.x, item.y, item.width, item.height - 3);
          ctx.strokeStyle = '#0c0806';
          ctx.lineWidth = 3;
          ctx.strokeRect(item.x + 8, item.y + 12, item.width - 16, item.height - 24);
          // Heavy rusted chains across double doors
          ctx.strokeStyle = '#3f3f46';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(item.x + 4, item.y + 72);
          ctx.lineTo(item.x + item.width - 4, item.y + 148);
          ctx.moveTo(item.x + item.width - 4, item.y + 72);
          ctx.lineTo(item.x + 4, item.y + 148);
          ctx.stroke();
          // Faint crimson light under sealed front door
          const sealedGlow = ctx.createRadialGradient(
            item.x + item.width / 2,
            item.y + item.height,
            4,
            item.x + item.width / 2,
            item.y + item.height + 6,
            item.width * 0.75
          );
          sealedGlow.addColorStop(0, `rgba(153, 27, 27, ${isNearby ? 0.36 : 0.18})`);
          sealedGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = sealedGlow;
          ctx.fillRect(item.x - 16, item.y + item.height - 4, item.width + 32, 26);
          break;
        }
        case 'stairs_up':
        case 'stairs_down': {
          ctx.fillStyle = item.locked ? '#281014' : '#1f140d';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = item.locked ? '#7f1d1d' : '#3c2719';
          ctx.lineWidth = 2;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          const steps = 6;
          for (let i = 0; i < steps; i++) {
            const sy =
              item.visualStyle === 'stairs_up'
                ? item.y + item.height - (i + 1) * (item.height / steps)
                : item.y + i * (item.height / steps);
            ctx.fillStyle = item.locked ? '#3f151b' : '#3a2417';
            ctx.fillRect(item.x + i * 14, sy, item.width - i * 14, 10);
          }
          break;
        }
        case 'wardrobe': {
          ctx.fillStyle = '#241710';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#120b07';
          ctx.lineWidth = 3;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          ctx.beginPath();
          ctx.moveTo(item.x + item.width / 2, item.y + 6);
          ctx.lineTo(item.x + item.width / 2, item.y + item.height - 6);
          ctx.stroke();
          ctx.fillStyle = '#090605';
          for (let sy = item.y + 24; sy < item.y + 60; sy += 9) {
            ctx.fillRect(item.x + 12, sy, item.width - 24, 3);
          }
          break;
        }
        case 'bed': {
          ctx.fillStyle = '#2b1b13';
          ctx.fillRect(item.x, item.y + 34, item.width, 22);
          ctx.fillStyle = '#272a30';
          ctx.fillRect(item.x, item.y, 10, item.height);
          ctx.fillRect(item.x + item.width - 10, item.y + 24, 10, item.height - 24);
          ctx.fillStyle = '#3f3d42';
          ctx.fillRect(item.x + 10, item.y + 22, item.width - 20, 16);
          break;
        }
        case 'note': {
          ctx.fillStyle = item.used ? '#a89f8d' : '#dfd4be';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#57534e';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          ctx.fillStyle = '#292524';
          for (let ly = 10; ly < item.height - 10; ly += 8) {
            ctx.fillRect(item.x + 7, item.y + ly, item.width - 16, 2);
          }
          break;
        }
        case 'cabinet': {
          ctx.fillStyle = '#2c231c';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#140f0c';
          ctx.lineWidth = 3;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          if (!item.used) {
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(item.x + item.width / 2, item.y + 24, 5, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'mirror': {
          ctx.fillStyle = '#4a3525';
          ctx.fillRect(item.x - 5, item.y - 5, item.width + 10, item.height + 10);
          ctx.fillStyle = '#334155';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(item.x + 12, item.y + 10);
          ctx.lineTo(item.x + 44, item.y + 64);
          ctx.lineTo(item.x + 28, item.y + 92);
          ctx.stroke();
          break;
        }
        case 'book_clue': {
          ctx.fillStyle = '#7f1d1d';
          ctx.fillRect(item.x + 4, item.y + 8, item.width - 8, item.height - 8);
          ctx.fillStyle = '#e7e5e4';
          ctx.fillRect(item.x + 8, item.y + 12, item.width - 16, item.height - 16);
          break;
        }
        case 'rug': {
          ctx.fillStyle = '#581c1c';
          ctx.fillRect(item.x, item.y + 4, item.width, item.height - 4);
          ctx.strokeStyle = '#ca8a04';
          ctx.lineWidth = 2;
          ctx.strokeRect(item.x + 6, item.y + 6, item.width - 12, item.height - 8);
          break;
        }
        case 'sink_tool': {
          ctx.fillStyle = '#334155';
          ctx.fillRect(item.x, item.y + 20, item.width, 16);
          ctx.fillStyle = '#475569';
          ctx.fillRect(item.x + item.width / 2 - 8, item.y + 36, 16, item.height - 36);
          if (!item.used) {
            ctx.strokeStyle = '#e2e8f0';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(item.x + 16, item.y + 14);
            ctx.lineTo(item.x + 54, item.y + 14);
            ctx.stroke();
          }
          break;
        }
        case 'safe': {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 4;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = this.puzzleState.safeUnlocked ? '#22c55e' : '#eab308';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(item.x + item.width / 2, item.y + item.height / 2, 18, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'fusebox': {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = this.puzzleState.powerRestored ? '#22c55e' : '#ef4444';
          ctx.lineWidth = 3;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          ctx.fillStyle = this.puzzleState.powerRestored ? '#22c55e' : '#ef4444';
          ctx.beginPath();
          ctx.arc(item.x + item.width / 2, item.y + 22, 6, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'music_box': {
          ctx.fillStyle = '#3f2218';
          ctx.fillRect(item.x, item.y + 22, item.width, item.height - 22);
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(item.x, item.y + 22, item.width, item.height - 22);
          ctx.fillStyle = this.puzzleState.musicBoxWound ? '#f472b6' : '#f59e0b';
          ctx.beginPath();
          ctx.arc(item.x + item.width / 2, item.y + 14, 10, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'chapel_bell': {
          ctx.fillStyle = '#292524';
          ctx.fillRect(item.x, item.y, 12, item.height);
          ctx.fillRect(item.x + item.width - 12, item.y, 12, item.height);
          ctx.fillRect(item.x, item.y, item.width, 14);
          ctx.fillStyle = this.puzzleState.bellRung ? '#f59e0b' : '#78716c';
          ctx.beginPath();
          ctx.moveTo(item.x + 22, item.y + 72);
          ctx.quadraticCurveTo(item.x + item.width / 2, item.y + 18, item.x + item.width - 22, item.y + 72);
          ctx.closePath();
          ctx.fill();
          break;
        }
        case 'rune_pedestal':
        case 'medallion': {
          ctx.fillStyle = '#27272a';
          ctx.fillRect(item.x + 4, item.y + 24, item.width - 8, item.height - 24);
          if (!item.used) {
            const pulse = Math.sin(this.simClock * 5) * 4;
            const glow = ctx.createRadialGradient(
              item.x + item.width / 2,
              item.y + 12,
              2,
              item.x + item.width / 2,
              item.y + 12,
              28 + pulse
            );
            glow.addColorStop(0, 'rgba(239, 68, 68, 0.7)');
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(item.x + item.width / 2, item.y + 12, 32, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = item.visualStyle === 'medallion' ? '#f43f5e' : '#dc2626';
            ctx.beginPath();
            ctx.arc(item.x + item.width / 2, item.y + 12, 10, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'rune_door': {
          const open = !item.locked;
          ctx.fillStyle = open ? '#18181b' : '#261114';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = open ? '#fbbf24' : '#991b1b';
          ctx.lineWidth = 4;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          for (let r = 0; r < 3; r++) {
            const lit = this.puzzleState.runesPlaced[r];
            ctx.fillStyle = lit ? '#ef4444' : '#3f3f46';
            ctx.beginPath();
            ctx.arc(item.x + 26 + r * 28, item.y + 52, 8, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'candle': {
          if (!item.used) {
            const flicker = Math.sin(this.simClock * 10 + item.x) * 2;
            const glow = ctx.createRadialGradient(
              item.x + item.width / 2,
              item.y + 10,
              2,
              item.x + item.width / 2,
              item.y + 10,
              46
            );
            glow.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(item.x + item.width / 2, item.y + 10, 46, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#e7e5e4';
            ctx.fillRect(item.x + item.width / 2 - 5, item.y + 14, 10, 32);
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.ellipse(
              item.x + item.width / 2,
              item.y + 8 + flicker * 0.3,
              4,
              7,
              0,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
          break;
        }
        case 'altar': {
          ctx.fillStyle = '#27272a';
          ctx.fillRect(item.x, item.y + 20, item.width, item.height - 20);
          ctx.fillStyle = '#3f3f46';
          ctx.fillRect(item.x - 6, item.y + 14, item.width + 12, 12);
          const lit = this.puzzleState.altarsLit[item.altarIndex ?? 0];
          if (lit) {
            const flicker = Math.sin(this.simClock * 8 + item.x) * 2;
            const glow = ctx.createRadialGradient(
              item.x + item.width / 2,
              item.y - 6,
              3,
              item.x + item.width / 2,
              item.y - 6,
              68
            );
            glow.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(item.x + item.width / 2, item.y - 6, 68, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#f5f5f4';
            ctx.fillRect(item.x + item.width / 2 - 5, item.y - 8, 10, 22);
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.ellipse(
              item.x + item.width / 2,
              item.y - 14 + flicker * 0.3,
              4,
              7,
              0,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }
          break;
        }
        case 'gate': {
          const unlocked = !item.locked;
          const glow = ctx.createRadialGradient(
            item.x + item.width / 2,
            item.y + item.height * 0.72,
            8,
            item.x + item.width / 2,
            item.y + item.height * 0.72,
            105
          );
          glow.addColorStop(
            0,
            unlocked ? 'rgba(245, 190, 110, 0.34)' : 'rgba(153, 27, 27, 0.22)'
          );
          glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(item.x + item.width / 2, item.y + item.height * 0.72, 105, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(10, 10, 14, 0.72)';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = unlocked ? '#a18049' : '#3f3f46';
          ctx.lineWidth = 3;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          for (let bx = item.x + 18; bx < item.x + item.width; bx += 18) {
            ctx.beginPath();
            ctx.moveTo(bx, item.y);
            ctx.lineTo(bx, item.y + item.height);
            ctx.stroke();
          }
          break;
        }
      }

      if (
        isNearby &&
        (!item.used ||
          item.kind === 'door' ||
          item.kind === 'stairs' ||
          item.kind === 'note' ||
          item.kind === 'hide_spot' ||
          item.kind === 'rune_door')
      ) {
        const bob = Math.sin(this.simClock * 5) * 4;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(item.x + item.width / 2, item.y - 16 + bob, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(226, 232, 240, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'fog') {
        const fogGrad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.radius);
        fogGrad.addColorStop(0, `rgba(148, 163, 184, ${p.alpha})`);
        fogGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = fogGrad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ghost_wisp') {
        const wispGrad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.radius * 2);
        wispGrad.addColorStop(0, `rgba(15, 10, 22, ${p.alpha})`);
        wispGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = wispGrad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawDarknessVignette(
    ctx: CanvasRenderingContext2D,
    camX: number,
    viewW: number,
    viewH: number
  ): void {
    const center = this.player.getCenter();
    const screenX = center.x - camX;
    const screenY = center.y;

    const flicker = Math.sin(this.simClock * 17) * 4 + Math.cos(this.simClock * 7) * 3;
    const innerR = this.player.flashlightOn ? 92 + flicker * 0.3 : 38;
    const outerR = this.player.flashlightOn ? 320 + flicker * 0.6 : 160;

    const lightX = screenX + (this.player.flashlightOn ? this.player.facing * 42 : 0);
    const lightY = screenY - 6;

    const vignette = ctx.createRadialGradient(lightX, lightY, innerR, lightX, lightY, outerR);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(0.45, 'rgba(4, 5, 9, 0.42)');
    vignette.addColorStop(0.82, 'rgba(2, 3, 6, 0.91)');
    vignette.addColorStop(1, 'rgba(1, 2, 4, 0.98)');

    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  private getMapNodes(): RoomMapNode[] {
    return Object.values(this.rooms).map((r) => ({
      id: r.id,
      title: r.theme.title,
      floor: r.mapPos.floor as FloorNumber,
      col: r.mapPos.col,
      row: r.mapPos.row,
      visited: this.visitedRooms.has(r.id),
      current: r.id === this.roomId,
    }));
  }

  private emitHud(): void {
    let prompt: string | null = null;
    if (this.player.isHidingInside) {
      prompt = 'خروج از مخفیگاه';
    } else if (this.nearbyInteractable) {
      prompt = this.nearbyInteractable.label;
    }

    this.onHudChange({
      phase: this.phase,
      pausedModal: this.pausedModal,
      cutsceneElapsed: this.cutsceneElapsed,
      cutsceneFadingOut: this.cutsceneFadingOut,
      endingCutsceneElapsed: this.endingCutsceneElapsed,
      endingCutsceneFadingOut: this.endingCutsceneFadingOut,
      roomId: this.roomId,
      floorLabel: this.level.theme.floorLabel,
      roomTitle: this.level.theme.title,
      roomSubtitle: this.level.theme.subtitle,
      playerHealth: this.playerHealth,
      maxHealth: this.maxHealth,
      threat: this.threat,
      heartbeatBpm: this.heartbeatBpm,
      flashlightOn: this.player.flashlightOn,
      isHiding: this.player.isHiding || this.player.isHidingInside,
      inventory: Array.from(this.inventory).map((id) => INVENTORY_CATALOG[id]),
      nearbyPrompt: prompt,
      dialogue: this.activeDialogue,
      dialogueLineIndex: this.dialogueLineIndex,
      puzzleState: {
        ...this.puzzleState,
        altarsLit: [...this.puzzleState.altarsLit] as [boolean, boolean, boolean],
        runesPlaced: [...this.puzzleState.runesPlaced] as [boolean, boolean, boolean],
        discoveredCodeDigits: [...this.puzzleState.discoveredCodeDigits],
      },
      visitedRooms: this.getMapNodes(),
      hasSavedGame: this.hasValidSave(),
      deaths: this.deaths,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      notesRead: this.readNotes.size,
      totalNotes: this.totalNoteCount,
      muted: this.audio.isMuted(),
      spriteReady: this.player.spriteLoaded,
      spriteError: this.player.spriteError,
      assetsReady: this.assets.ready,
      assetsLoaded: this.assets.loadedCount,
      assetsTotal: this.assets.totalCount,
      assetsError: this.assets.hasError,
      toastMessage: this.toastMessage,
      deathReason: this.deathReason,
      isRevivingAd: this.isRevivingAd,
    });
  }
}
