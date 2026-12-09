import { SoundManager } from './audio';
import { ShadowEnemy } from './enemies';
import { createMansionRooms, INVENTORY_CATALOG } from './levels';
import { Player } from './player';
import {
  DialoguePayload,
  EnemyState,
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
  SaveData,
  ThreatLevel,
} from './types';

const SAVE_STORAGE_KEY = 'silent_shadows_save_v2';

function createDefaultPuzzleState(): PuzzleState {
  return {
    safeUnlocked: false,
    fuseBoxUnscrewed: false,
    fuseInserted: false,
    powerRestored: false,
    altarsLit: [false, false, false],
    discoveredCodeDigits: [],
  };
}

export class SilentShadowsEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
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
  private toastMessage: string | null = null;
  private toastTimer = 0;

  // Smooth fade transition when walking through doors
  private transitionAlpha = 0;
  private transitionDir: 'none' | 'out' | 'in' = 'none';
  private pendingTransition: {
    roomId: string;
    spawnX: number;
    spawnY: number;
  } | null = null;

  // Respawn anchor for retrying current room safely
  private roomEntryX = 160;
  private roomEntryY = 392;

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
  private onHudChange: (snapshot: HudSnapshot) => void;

  constructor(canvas: HTMLCanvasElement, onHudChange: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.onHudChange = onHudChange;
    this.audio = new SoundManager();
    this.player = new Player(() => {
      this.emitHud();
    });

    this.rooms = createMansionRooms();
    this.enterRoom('foyer', 200, 392, false);
    this.emitHud();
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
    this.audio.destroy();
  }

  private hasValidSave(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as SaveData;
      return Boolean(parsed && parsed.version === 2 && this.rooms[parsed.roomId]);
    } catch {
      return false;
    }
  }

  private saveProgress(): void {
    try {
      const payload: SaveData = {
        version: 2,
        roomId: this.roomId,
        playerX: Math.round(this.player.x),
        playerY: Math.round(this.player.y),
        inventory: Array.from(this.inventory),
        usedInteractables: Array.from(this.usedInteractables),
        unlockedDoors: Array.from(this.unlockedDoors),
        visitedRooms: Array.from(this.visitedRooms),
        readNotes: Array.from(this.readNotes),
        puzzleState: this.puzzleState,
        elapsedSeconds: Math.floor(this.elapsedSeconds),
        deaths: this.deaths,
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  public startNewGame(): void {
    this.audio.init(true);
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
    this.deaths = 0;
    this.elapsedSeconds = 0;
    this.player.flashlightOn = true;
    this.activeDialogue = null;
    this.pausedModal = null;
    this.enterRoom('foyer', 200, 392, false);
    this.phase = GamePhase.CUTSCENE;
    this.cutsceneElapsed = 0;
    this.cutsceneFadingOut = false;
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

  public continueSavedGame(): void {
    this.audio.init(true);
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
      this.puzzleState = save.puzzleState || createDefaultPuzzleState();
      this.elapsedSeconds = save.elapsedSeconds || 0;
      this.deaths = save.deaths || 0;

      // Sync persisted interactable & door states across all rooms
      for (const room of Object.values(this.rooms)) {
        for (const item of room.interactables) {
          if (this.usedInteractables.has(item.id)) {
            item.used = true;
          }
          if (this.unlockedDoors.has(item.id)) {
            item.locked = false;
          }
          if (item.id === 'storage_to_ritual' && this.puzzleState.powerRestored) {
            item.locked = false;
          }
          if (
            item.id === 'ritual_final_exit' &&
            this.puzzleState.altarsLit.every(Boolean)
          ) {
            item.locked = false;
          }
        }
      }

      const targetRoom = this.rooms[save.roomId] ? save.roomId : 'foyer';
      this.enterRoom(targetRoom, save.playerX || 160, save.playerY || 392, false);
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
    this.enterRoom(this.roomId, this.roomEntryX, this.roomEntryY, false);
    this.phase = GamePhase.PLAYING;
    this.emitHud();
  }

  private enterRoom(
    targetRoomId: string,
    spawnX: number,
    spawnY: number,
    saveOnEnter = true
  ): void {
    const target = this.rooms[targetRoomId];
    if (!target) return;
    this.roomId = targetRoomId;
    this.level = target;
    this.visitedRooms.add(targetRoomId);
    this.roomEntryX = spawnX;
    this.roomEntryY = spawnY;

    this.enemies = target.enemies.map((cfg) => new ShadowEnemy(cfg));
    this.player.reset(spawnX, spawnY);
    this.cameraX = Math.max(0, this.player.x - this.canvas.width * 0.35);
    this.threat = 'safe';
    this.nearbyInteractable = null;
    this.seedParticles();

    if (saveOnEnter) {
      this.saveProgress();
    }
    this.emitHud();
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

  // Puzzle A: Boiler Room Fuse Box (Step 1: Screwdriver, Step 2: Fuse)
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

    // Handle smooth fade transition (doors & cutscene end)
    if (this.transitionDir === 'out') {
      this.transitionAlpha = Math.min(1, this.transitionAlpha + dt * 3.2);
      if (this.transitionAlpha >= 1) {
        if (this.cutsceneFadingOut) {
          this.cutsceneFadingOut = false;
          this.phase = GamePhase.PLAYING;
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

    // Update enemies & compute heartbeat (< 250px)
    let minDistance = 9999;
    let anyChasing = false;
    let anySuspicious = false;

    for (const enemy of this.enemies) {
      const result = enemy.update(dt, this.player, this.level.crates, () => {
        this.audio.playMonsterGrowl();
        this.shake(0.35, 5);
      });
      if (!enemy.active) continue;
      if (result.distance < minDistance) minDistance = result.distance;
      if (enemy.state === EnemyState.CHASE) anyChasing = true;
      if (enemy.state === EnemyState.SUSPICIOUS) anySuspicious = true;

      if (result.caughtPlayer) {
        this.triggerGameOver('هیولای سایه در تاریکی عمارت تو را شکار کرد.');
        return;
      }
    }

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
    const px = this.player.x + this.player.width / 2;
    const py = this.player.y + this.player.height / 2;
    let best: Interactable | null = null;
    let bestDist = 92;

    for (const item of this.level.interactables) {
      if (
        item.used &&
        item.kind !== 'door' &&
        item.kind !== 'stairs' &&
        item.kind !== 'note' &&
        item.kind !== 'hide_spot' &&
        item.kind !== 'chained_door'
      ) {
        continue;
      }
      const ix = item.x + item.width / 2;
      const iy = item.y + item.height / 2;
      const dist = Math.hypot(px - ix, (py - iy) * 0.75);
      if (dist < bestDist) {
        bestDist = dist;
        best = item;
      }
    }
    return best;
  }

  private handleInteract(item: Interactable): void {
    if (item.kind === 'hide_spot') {
      const nowHidden = this.player.toggleHidingSpot(item.x + item.width / 2);
      if (nowHidden) {
        this.player.flashlightOn = false;
        this.showToast('در مخفیگاه پنهان شدی — دشمن تو را نمی‌بیند');
      } else {
        this.showToast('از مخفیگاه خارج شدی');
      }
      this.emitHud();
      return;
    }

    if (item.kind === 'note' || item.kind === 'chained_door') {
      if (!this.readNotes.has(item.id)) {
        this.readNotes.add(item.id);
      }
      item.used = true;
      this.usedInteractables.add(item.id);

      // Track bedroom code pieces discovered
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
          const exitGate = this.level.interactables.find((i) => i.id === 'ritual_final_exit');
          if (exitGate) {
            exitGate.locked = false;
            this.unlockedDoors.add('ritual_final_exit');
          }
          this.audio.playSecretSlide();
          this.shake(0.75, 6);
          this.saveProgress();
          this.openDialogue({
            speaker: 'آیین سه شمع کامل شد!',
            lines: [
              'هر سه شعله هم‌زمان به لرزه درآمدند و سایه‌های تالار عقب نشستند.',
              'طلسم عمارت شکسته شد! دروازه رهایی در انتهای تالار گشوده است — از آن عبور کن!',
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
      if (item.locked) {
        this.audio.playWrongPuzzle();
        this.openDialogue({
          speaker: 'دروازه رهایی مهر و موم شده',
          lines: [
            'تا زمانی که هر سه شمع آیینی روی محراب‌های این تالار روشن نشوند، این دروازه باز نخواهد شد.',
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
    this.phase = GamePhase.VICTORY;
    try {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    this.emitHud();
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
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

    this.drawParallaxBackdrop(ctx, clampedCamX, viewWorldW, 640);

    ctx.save();
    ctx.translate(-clampedCamX, 0);

    this.drawRoomDecor(ctx);
    this.drawInteractables(ctx);
    this.drawPlatforms(ctx);
    this.player.draw(ctx);

    for (const enemy of this.enemies) {
      enemy.draw(ctx);
    }

    this.drawParticles(ctx);

    ctx.restore();

    this.drawDarknessVignette(ctx, clampedCamX, viewWorldW, 640);

    ctx.restore();

    // Heartbeat crimson pulse when enemy is close (< 250px)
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

    // Smooth room door transition fade
    if (this.transitionAlpha > 0) {
      ctx.fillStyle = `rgba(3, 4, 7, ${this.transitionAlpha})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  private drawParallaxBackdrop(
    ctx: CanvasRenderingContext2D,
    camX: number,
    viewW: number,
    viewH: number
  ): void {
    const theme = this.level.theme;
    const bgGrad = ctx.createLinearGradient(0, 0, 0, viewH);
    bgGrad.addColorStop(0, theme.wallTop);
    bgGrad.addColorStop(1, theme.wallBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    if (theme.hasWindows) {
      ctx.save();
      const skyAlpha = 0.35 + this.lightningAlpha * 0.65;
      ctx.fillStyle = `rgba(148, 163, 184, ${this.lightningAlpha * 0.14})`;
      ctx.fillRect(0, 0, viewW, viewH);

      ctx.strokeStyle = `rgba(10, 14, 22, ${skyAlpha})`;
      ctx.lineCap = 'round';
      for (let tx = -100; tx < viewW + 250; tx += 190) {
        const px = tx - ((camX * 0.25) % 190);
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(px, 390);
        ctx.quadraticCurveTo(px - 12, 260, px + 8, 170);
        ctx.stroke();

        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(px - 2, 240);
        ctx.lineTo(px - 44, 185);
        ctx.moveTo(px + 4, 215);
        ctx.lineTo(px + 48, 165);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    const panelSpacing = 140;
    const offset = (camX * 0.55) % panelSpacing;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 2;
    for (let x = -offset; x < viewW + panelSpacing; x += panelSpacing) {
      ctx.strokeRect(x + 14, 52, panelSpacing - 28, 310);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(x, 385, panelSpacing - 4, 110);
    }
    ctx.restore();
  }

  private drawRoomDecor(ctx: CanvasRenderingContext2D): void {
    const theme = this.level.theme;

    for (const wx of theme.hasWindows ? this.level.decorWindows : []) {
      ctx.save();
      const grad = ctx.createLinearGradient(wx, 95, wx, 300);
      const lum = 0.12 + this.lightningAlpha * 0.55;
      grad.addColorStop(0, `rgba(100, 125, 165, ${lum})`);
      grad.addColorStop(1, `rgba(25, 35, 55, ${lum * 0.5})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(wx, 300);
      ctx.lineTo(wx, 155);
      ctx.arc(wx + 45, 155, 45, Math.PI, 0);
      ctx.lineTo(wx + 90, 300);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#07080c';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wx + 45, 110);
      ctx.lineTo(wx + 45, 300);
      ctx.moveTo(wx, 205);
      ctx.lineTo(wx + 90, 205);
      ctx.stroke();
      ctx.restore();
    }

    for (const sx of this.level.decorSconces) {
      const flicker = Math.sin(this.simClock * 9 + sx) * 3;
      ctx.save();
      const glow = ctx.createRadialGradient(sx, 265, 2, sx, 265, 68 + flicker);
      glow.addColorStop(0, 'rgba(245, 158, 11, 0.34)');
      glow.addColorStop(0.5, 'rgba(217, 119, 6, 0.08)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, 265, 72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1f232c';
      ctx.fillRect(sx - 3, 275, 6, 22);
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(sx - 4, 263, 8, 14);

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(sx, 257 + flicker * 0.2, 3.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (theme.hasChains) {
      ctx.save();
      ctx.strokeStyle = 'rgba(82, 82, 91, 0.45)';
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

  private drawStyledPlatform(ctx: CanvasRenderingContext2D, p: Platform): void {
    ctx.save();
    if (p.material === 'wood' || p.material === 'catwalk' || p.material === 'bookshelf') {
      const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
      grad.addColorStop(0, p.material === 'bookshelf' ? '#3d2518' : '#322016');
      grad.addColorStop(0.18, '#23150e');
      grad.addColorStop(1, '#0b0705');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.fillStyle = 'rgba(217, 160, 102, 0.14)';
      ctx.fillRect(p.x, p.y, p.width, 3);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.lineWidth = 1.5;
      for (let x = p.x + 56; x < p.x + p.width; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x, p.y);
        ctx.lineTo(x, p.y + Math.min(28, p.height));
        ctx.stroke();
      }
    } else {
      const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
      grad.addColorStop(0, '#2a2f3a');
      grad.addColorStop(0.22, '#1b1f27');
      grad.addColorStop(1, '#090b0f');
      ctx.fillStyle = grad;
      ctx.fillRect(p.x, p.y, p.width, p.height);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.12)';
      ctx.fillRect(p.x, p.y, p.width, 3);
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
      ctx.save();

      if (isNearby) {
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 14;
      }

      switch (item.visualStyle) {
        case 'door':
        case 'locked_door': {
          const grad = ctx.createLinearGradient(item.x, item.y, item.x + item.width, item.y);
          grad.addColorStop(0, '#2e1d13');
          grad.addColorStop(0.5, '#3b2519');
          grad.addColorStop(1, '#1d110b');
          ctx.fillStyle = grad;
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#120b07';
          ctx.lineWidth = 4;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          // Lock status indicator
          ctx.fillStyle = item.locked ? '#dc2626' : '#eab308';
          ctx.beginPath();
          ctx.arc(item.x + 16, item.y + item.height * 0.55, 6, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'chained_door': {
          ctx.fillStyle = '#251710';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#0f0906';
          ctx.lineWidth = 4;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          // Iron chains across main door
          ctx.strokeStyle = '#52525b';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(item.x, item.y + 45);
          ctx.lineTo(item.x + item.width, item.y + 95);
          ctx.moveTo(item.x + item.width, item.y + 45);
          ctx.lineTo(item.x, item.y + 95);
          ctx.stroke();
          break;
        }
        case 'stairs_up':
        case 'stairs_down': {
          ctx.fillStyle = '#1f140d';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#3c2719';
          ctx.lineWidth = 2;
          const steps = 6;
          for (let i = 0; i < steps; i++) {
            const sy =
              item.visualStyle === 'stairs_up'
                ? item.y + item.height - (i + 1) * (item.height / steps)
                : item.y + i * (item.height / steps);
            ctx.fillStyle = '#3a2417';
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
          // Center door seam & ventilation slats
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
          ctx.fillStyle = '#45121b';
          ctx.fillRect(item.x, item.y + 4, item.width, item.height - 4);
          ctx.strokeStyle = '#b45309';
          ctx.lineWidth = 2;
          ctx.strokeRect(item.x + 6, item.y + 7, item.width - 12, item.height - 10);
          break;
        }
        case 'sink_tool': {
          ctx.fillStyle = '#475569';
          ctx.fillRect(item.x, item.y + 22, item.width, 18);
          ctx.fillRect(item.x + item.width / 2 - 8, item.y + 40, 16, 42);
          if (!item.used) {
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(item.x + 14, item.y + 16, 26, 5);
            ctx.fillStyle = '#d97706';
            ctx.fillRect(item.x + 40, item.y + 14, 14, 9);
          }
          break;
        }
        case 'safe': {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 4;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = item.used ? '#22c55e' : '#eab308';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(item.x + item.width / 2, item.y + item.height / 2, 16, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'fusebox': {
          ctx.fillStyle = '#334155';
          ctx.fillRect(item.x, item.y, item.width, item.height);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 3;
          ctx.strokeRect(item.x, item.y, item.width, item.height);
          // Red if power off, green if power restored
          ctx.fillStyle = this.puzzleState.powerRestored ? '#22c55e' : '#ef4444';
          ctx.beginPath();
          ctx.arc(item.x + item.width / 2, item.y + 24, 7, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'candle': {
          if (item.used) break;
          const pulse = 0.7 + 0.3 * Math.sin(this.simClock * 6);
          const glow = ctx.createRadialGradient(
            item.x + item.width / 2,
            item.y + 10,
            2,
            item.x + item.width / 2,
            item.y + 10,
            45
          );
          glow.addColorStop(0, `rgba(251, 191, 36, ${0.42 * pulse})`);
          glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(item.x + item.width / 2, item.y + 10, 45, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#e7e5e4';
          ctx.fillRect(item.x + 12, item.y + 18, 14, 34);
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.ellipse(item.x + 19, item.y + 12, 4, 7, 0, 0, Math.PI * 2);
          ctx.fill();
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
            item.y + item.height / 2,
            10,
            item.x + item.width / 2,
            item.y + item.height / 2,
            120
          );
          glow.addColorStop(
            0,
            unlocked ? 'rgba(251, 191, 36, 0.48)' : 'rgba(153, 27, 27, 0.25)'
          );
          glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(item.x + item.width / 2, item.y + item.height / 2, 120, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = unlocked ? '#fbbf24' : '#64748b';
          ctx.lineWidth = 4;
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
          item.kind === 'hide_spot')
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
      floor: r.mapPos.floor,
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
      roomId: this.roomId,
      floorLabel: this.level.theme.floorLabel,
      roomTitle: this.level.theme.title,
      roomSubtitle: this.level.theme.subtitle,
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
        discoveredCodeDigits: [...this.puzzleState.discoveredCodeDigits],
      },
      visitedRooms: this.getMapNodes(),
      hasSavedGame: this.hasValidSave(),
      deaths: this.deaths,
      elapsedSeconds: Math.floor(this.elapsedSeconds),
      notesRead: this.readNotes.size,
      muted: this.audio.isMuted(),
      spriteReady: this.player.spriteLoaded,
      spriteError: this.player.spriteError,
      toastMessage: this.toastMessage,
      deathReason: this.deathReason,
    });
  }
}
