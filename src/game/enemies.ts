import { EnemyConfig, EnemyState, Particle, PushCrate } from './types';
import { Player } from './player';

export const GHOST_SPRITE_PATH = '/assets/aistudio/ghost_8546e740.png';
const GHOST_FRAME_COUNT = 4;

interface GhostFrameRegion {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  anchorX: number;
  excludeRect?: { x0: number; y0: number; x1: number; y1: number };
}

export interface EnemyUpdateResult {
  caughtPlayer: boolean;
  damageDealt: number;
  distance: number;
  removed: boolean;
  spawnedParticles?: Particle[];
}

export class ShadowEnemy {
  public id: string;
  public x: number;
  public y: number;
  public width = 58;
  public height = 114;
  public facing: 1 | -1 = -1;
  public state: EnemyState = EnemyState.PATROL;
  public active: boolean;
  public removed = false;
  public isFastChaser: boolean;

  protected patrolMinX: number;
  protected patrolMaxX: number;
  protected patrolSpeed: number;
  protected chaseSpeed: number;
  protected visionRange: number;
  protected animClock = 0;
  protected suspicionTimer = 0;
  protected blockedTimer = 0;
  protected growlCooldown = 0;

  constructor(config: EnemyConfig) {
    this.id = config.id;
    this.x = config.x;
    this.y = config.y;
    this.patrolMinX = config.patrolMinX;
    this.patrolMaxX = config.patrolMaxX;
    this.patrolSpeed = config.patrolSpeed;
    this.chaseSpeed = config.chaseSpeed;
    this.visionRange = config.visionRange;
    this.isFastChaser = Boolean(config.isFastChaser);
    this.active = config.active ?? true;
    if (this.isFastChaser) {
      this.facing = 1;
      this.state = EnemyState.CHASE;
    }
  }

  public activate(): void {
    this.active = true;
    this.removed = false;
    if (this.isFastChaser) {
      this.state = EnemyState.CHASE;
      this.facing = 1;
    }
  }

  public update(
    dt: number,
    player: Player,
    crates: PushCrate[],
    onSpotPlayer?: () => void
  ): EnemyUpdateResult {
    this.animClock += dt;
    if (this.growlCooldown > 0) this.growlCooldown -= dt;

    if (!this.active || this.removed) {
      return { caughtPlayer: false, damageDealt: 0, distance: 9999, removed: this.removed };
    }

    const enemyCenterX = this.x + this.width / 2;
    const enemyCenterY = this.y + this.height / 2;
    const playerCenter = player.getCenter();
    const dx = playerCenter.x - enemyCenterX;
    const dy = playerCenter.y - enemyCenterY;
    const distance = Math.hypot(dx, dy);

    const blockedByCrate = crates.some((crate) => {
      const crateCenterX = crate.x + crate.width / 2;
      const between =
        (enemyCenterX < crateCenterX && crateCenterX < playerCenter.x) ||
        (playerCenter.x < crateCenterX && crateCenterX < enemyCenterX);
      return between && Math.abs(dy) < 95;
    });

    const lightMultiplier = player.flashlightOn ? 1.15 : 0.52;
    const effectiveVision = this.visionRange * lightMultiplier;
    const inFront = (dx >= 0 && this.facing === 1) || (dx <= 0 && this.facing === -1);
    const closeHearingRadius = player.flashlightOn ? 135 : 78;

    const canSeePlayer =
      !player.isHiding &&
      !blockedByCrate &&
      Math.abs(dy) < 120 &&
      ((inFront && Math.abs(dx) < effectiveVision) || distance < closeHearingRadius);

    if (this.isFastChaser) {
      this.state = EnemyState.CHASE;
      this.facing = dx >= 0 ? 1 : -1;
      this.x += this.facing * this.chaseSpeed * dt;
    } else {
      if (canSeePlayer) {
        if (this.state !== EnemyState.CHASE) {
          this.suspicionTimer += dt;
          if (this.suspicionTimer > 0.22 || distance < 140) {
            this.state = EnemyState.CHASE;
            if (this.growlCooldown <= 0) {
              onSpotPlayer?.();
              this.growlCooldown = 2.5;
            }
          } else {
            this.state = EnemyState.SUSPICIOUS;
          }
        }
        this.facing = dx >= 0 ? 1 : -1;
      } else {
        this.suspicionTimer = Math.max(0, this.suspicionTimer - dt * 1.4);
        if (this.state === EnemyState.CHASE && this.suspicionTimer <= 0) {
          this.state = EnemyState.PATROL;
        } else if (this.state === EnemyState.SUSPICIOUS && this.suspicionTimer <= 0) {
          this.state = EnemyState.PATROL;
        }
      }

      let moveStep = 0;
      if (this.state === EnemyState.CHASE) {
        moveStep = this.facing * this.chaseSpeed * dt;
      } else if (this.state === EnemyState.PATROL) {
        moveStep = this.facing * this.patrolSpeed * dt;
      }

      const nextX = this.x + moveStep;
      const hittingCrate = crates.find(
        (c) =>
          nextX < c.x + c.width + 4 &&
          nextX + this.width > c.x - 4 &&
          this.y + this.height > c.y + 10
      );

      if (hittingCrate) {
        this.state = EnemyState.BLOCKED;
        this.blockedTimer += dt;
        if (this.blockedTimer > 1.35) {
          this.facing = this.facing === 1 ? -1 : 1;
          this.state = EnemyState.PATROL;
          this.blockedTimer = 0;
        }
      } else {
        this.blockedTimer = 0;
        this.x = nextX;
        if (this.state === EnemyState.PATROL) {
          if (this.x <= this.patrolMinX) {
            this.x = this.patrolMinX;
            this.facing = 1;
          } else if (this.x >= this.patrolMaxX) {
            this.x = this.patrolMaxX;
            this.facing = -1;
          }
        }
      }
    }

    const hb = player.getHitbox();
    const enemyHitW = this.width * 0.72;
    const enemyHitH = this.height * 0.85;
    const enemyLeft = this.x + (this.width - enemyHitW) / 2;
    const enemyTop = this.y + (this.height - enemyHitH) / 2;
    const caughtPlayer =
      !player.isHiding &&
      hb.x < enemyLeft + enemyHitW &&
      hb.x + hb.width > enemyLeft &&
      hb.y < enemyTop + enemyHitH &&
      hb.y + hb.height > enemyTop;

    return {
      caughtPlayer,
      damageDealt: caughtPlayer ? 100 : 0,
      distance,
      removed: false,
    };
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    if (!this.active || this.removed) return;

    const cx = this.x + this.width / 2;
    const bottomY = this.y + this.height;
    const hover = Math.sin(this.animClock * 3.4) * 5;
    const isChasing = this.state === EnemyState.CHASE;

    ctx.save();
    ctx.translate(cx, bottomY + hover);

    for (let i = 0; i < 6; i++) {
      const phase = this.animClock * (isChasing ? 6.5 : 3.2) + i * 1.1;
      const offsetX = Math.sin(phase) * (10 + i * 2);
      const offsetY = -18 - i * 16;
      const radius = 24 - i * 2.2 + Math.sin(phase * 1.4) * 3;
      const grad = ctx.createRadialGradient(offsetX, offsetY, 2, offsetX, offsetY, radius);
      grad.addColorStop(0, isChasing ? 'rgba(18, 4, 8, 0.95)' : 'rgba(6, 7, 12, 0.94)');
      grad.addColorStop(0.65, 'rgba(10, 10, 16, 0.72)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(offsetX, offsetY, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

export class Ghost extends ShadowEnemy {
  private static spriteImg: HTMLImageElement | null = null;
  private static stripCanvas: HTMLCanvasElement | null = null;
  private static spriteLoaded = false;

  private currentFrame = 0;
  private frameTimerMs = 0;
  private chaseElapsed = 0;
  private readonly maxChaseSeconds = 10;
  private attackTimer = 0;
  private attackCooldown = 0;
  private deathTimer = 0;
  private readonly deathDuration = 0.95;
  private spawnDelayRemaining = 0;
  private particleEmitClock = 0;
  private alpha = 1;
  private hasAnnouncedSpawn = false;

  constructor(config: EnemyConfig) {
    super(config);
    this.width = 128;
    this.height = 196;
    this.spawnDelayRemaining = config.spawnDelay ?? 0;
    this.state = EnemyState.CHASE;
    Ghost.preloadSprite();
  }

  public static isSpriteReady(): boolean {
    return (
      Ghost.spriteLoaded &&
      Ghost.spriteImg !== null &&
      Ghost.spriteImg.complete &&
      Ghost.spriteImg.naturalWidth > 0
    );
  }

  public static setSpriteImage(img: HTMLImageElement | null): void {
    if (!img || !img.complete || img.naturalWidth <= 0) return;
    Ghost.spriteImg = img;
    try {
      Ghost.stripCanvas = Ghost.buildCleanFourFrameStrip(img);
    } catch {
      Ghost.stripCanvas = null;
    }
    Ghost.spriteLoaded = true;
  }

  public static preloadSprite(onReady?: () => void): void {
    if (Ghost.isSpriteReady()) {
      onReady?.();
      return;
    }
    if (Ghost.spriteImg) return;
    const img = new Image();
    img.decoding = 'async';
    Ghost.spriteImg = img;
    img.onload = () => {
      try {
        Ghost.stripCanvas = Ghost.buildCleanFourFrameStrip(img);
      } catch {
        Ghost.stripCanvas = null;
      }
      Ghost.spriteLoaded = true;
      onReady?.();
    };
    img.onerror = () => {
      Ghost.spriteLoaded = false;
      Ghost.spriteImg = null;
    };
    img.src = GHOST_SPRITE_PATH;
  }

  private static buildCleanFourFrameStrip(img: HTMLImageElement): HTMLCanvasElement | null {
    const w = img.width;
    const h = img.height;
    if (w <= 0 || h <= 0) return null;

    if (w === 1248 && h === 832) {
      const regions: GhostFrameRegion[] = [
        // Frame 0: Floating Idle 1
        { minX: 41, maxX: 218, minY: 116, maxY: 714, anchorX: 152 },
        // Frame 1: Floating / Hunting 2 (exclude Frame 2 right wisp bleed)
        {
          minX: 229,
          maxX: 562,
          minY: 119,
          maxY: 702,
          anchorX: 479,
          excludeRect: { x0: 555, y0: 370, x1: 565, y1: 710 },
        },
        // Frame 2: Attack (reaching claw out; exclude Frame 3 tail bottom-right)
        {
          minX: 562,
          maxX: 952,
          minY: 136,
          maxY: 697,
          anchorX: 735,
          excludeRect: { x0: 895, y0: 400, x1: 960, y1: 710 },
        },
        // Frame 3: Death (fading mist; exclude Frame 2 outstretched claw top-left)
        {
          minX: 895,
          maxX: 1186,
          minY: 133,
          maxY: 710,
          anchorX: 1061,
          excludeRect: { x0: 890, y0: 120, x1: 955, y1: 250 },
        },
      ];

      const cellWidth = 392;
      const cellHeight = 602;
      const headAnchorInCell = 200;
      const strip = document.createElement('canvas');
      strip.width = cellWidth * GHOST_FRAME_COUNT;
      strip.height = cellHeight;
      const sctx = strip.getContext('2d');
      if (!sctx) return null;

      const temp = document.createElement('canvas');
      const tctx = temp.getContext('2d');
      if (!tctx) return null;

      for (let i = 0; i < regions.length; i++) {
        const reg = regions[i];
        const sw = reg.maxX - reg.minX + 1;
        const sh = reg.maxY - reg.minY + 1;
        temp.width = sw;
        temp.height = sh;
        tctx.clearRect(0, 0, sw, sh);
        tctx.drawImage(img, reg.minX, reg.minY, sw, sh, 0, 0, sw, sh);

        if (reg.excludeRect) {
          const ex = reg.excludeRect.x0 - reg.minX;
          const ey = reg.excludeRect.y0 - reg.minY;
          const ew = reg.excludeRect.x1 - reg.excludeRect.x0 + 1;
          const eh = reg.excludeRect.y1 - reg.excludeRect.y0 + 1;
          tctx.clearRect(ex, ey, ew, eh);
        }

        const anchorOffset = reg.anchorX - reg.minX;
        const destX = Math.max(
          i * cellWidth,
          Math.min(
            (i + 1) * cellWidth - sw,
            i * cellWidth + Math.round(headAnchorInCell - anchorOffset)
          )
        );
        const destY = Math.max(0, cellHeight - sh);
        sctx.drawImage(temp, 0, 0, sw, sh, destX, destY, sw, sh);
      }
      return strip;
    }

    return null;
  }

  public override activate(): void {
    this.active = true;
    this.removed = false;
    this.spawnDelayRemaining = 0;
    this.chaseElapsed = 0;
    this.deathTimer = 0;
    this.attackTimer = 0;
    this.alpha = 1;
    this.state = EnemyState.CHASE;
  }

  public override update(
    dt: number,
    player: Player,
    _crates: PushCrate[],
    onSpotPlayer?: () => void
  ): EnemyUpdateResult {
    this.animClock += dt;
    if (this.growlCooldown > 0) this.growlCooldown -= dt;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;

    if (!this.active || this.removed) {
      return { caughtPlayer: false, damageDealt: 0, distance: 9999, removed: this.removed };
    }

    // Do not draw, move, or enable hitbox until ghost.png is fully loaded
    if (!Ghost.isSpriteReady()) {
      return { caughtPlayer: false, damageDealt: 0, distance: 9999, removed: false };
    }

    if (this.spawnDelayRemaining > 0) {
      this.spawnDelayRemaining -= dt;
      return { caughtPlayer: false, damageDealt: 0, distance: 9999, removed: false };
    }

    if (!this.hasAnnouncedSpawn) {
      this.hasAnnouncedSpawn = true;
      onSpotPlayer?.();
    }

    const ghostCenterX = this.x + this.width / 2;
    const ghostCenterY = this.y + this.height * 0.45;
    const playerCenter = player.getCenter();
    const dx = playerCenter.x - ghostCenterX;
    const dy = playerCenter.y - ghostCenterY;
    const distance = Math.hypot(dx, dy);

    const spawnedParticles: Particle[] = [];

    // DEATH State: Show Frame 3 (fading) and remove entity
    if (this.state === EnemyState.DEATH) {
      this.currentFrame = 3;
      this.deathTimer += dt;
      this.y -= 26 * dt;
      this.alpha = Math.max(0, 1 - this.deathTimer / this.deathDuration);
      if (this.deathTimer >= this.deathDuration) {
        this.removed = true;
        this.active = false;
      }
      return {
        caughtPlayer: false,
        damageDealt: 0,
        distance,
        removed: this.removed,
        spawnedParticles,
      };
    }

    // 10-second hunt limit -> Ghost fades out into DEATH
    this.chaseElapsed += dt;
    if (this.chaseElapsed >= this.maxChaseSeconds) {
      this.state = EnemyState.DEATH;
      this.currentFrame = 3;
      this.deathTimer = 0;
      return { caughtPlayer: false, damageDealt: 0, distance, removed: false };
    }

    // ATTACK State: Show Frame 2 (reaching out)
    if (this.state === EnemyState.ATTACK) {
      this.currentFrame = 2;
      this.attackTimer -= dt;
      if (this.attackTimer <= 0) {
        this.state = EnemyState.CHASE;
      }
      return { caughtPlayer: false, damageDealt: 0, distance, removed: false };
    }

    // If player is hidden safely inside a wardrobe/bed, Ghost floats eerily (IDLE)
    if (player.isHidingInside) {
      this.state = EnemyState.IDLE;
      this.frameTimerMs += dt * 1000;
      if (this.frameTimerMs >= 520) {
        this.frameTimerMs = 0;
        this.currentFrame = this.currentFrame === 0 ? 1 : 0;
      }
      // Drift subtly nearby
      this.x += Math.sin(this.animClock * 1.5) * 28 * dt;
      return { caughtPlayer: false, damageDealt: 0, distance, removed: false };
    }

    // CHASE State: Ignores walls/platforms, hunts directly toward player in 2D
    this.state = EnemyState.CHASE;
    this.facing = dx >= 0 ? 1 : -1;

    // Rapidly loop Frame 0 and Frame 1
    this.frameTimerMs += dt * 1000;
    if (this.frameTimerMs >= 140) {
      this.frameTimerMs = 0;
      this.currentFrame = this.currentFrame === 0 ? 1 : 0;
    }

    if (distance > 4) {
      const speed = this.chaseSpeed;
      this.x += (dx / distance) * speed * dt;
      this.y += (dy / distance) * speed * dt;
    }

    // Emit dark ghostly particles while hunting
    this.particleEmitClock += dt;
    if (this.particleEmitClock >= 0.08) {
      this.particleEmitClock = 0;
      spawnedParticles.push({
        x: ghostCenterX + (Math.random() - 0.5) * 44,
        y: ghostCenterY + (Math.random() - 0.5) * 70,
        vx: -this.facing * (18 + Math.random() * 24),
        vy: -12 - Math.random() * 18,
        radius: 3 + Math.random() * 5,
        alpha: 0.45 + Math.random() * 0.25,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.45,
        kind: 'ghost_wisp',
      });
    }

    // Touch check -> ATTACK state (Frame 2) and deal heavy damage against player body hitbox
    const hb = player.getHitbox();
    const ghostHitW = this.width * 0.56;
    const ghostHitH = this.height * 0.72;
    const ghostLeft = this.x + (this.width - ghostHitW) / 2;
    const ghostTop = this.y + (this.height - ghostHitH) * 0.45;
    const touchesPlayer =
      hb.x < ghostLeft + ghostHitW &&
      hb.x + hb.width > ghostLeft &&
      hb.y < ghostTop + ghostHitH &&
      hb.y + hb.height > ghostTop;

    let damageDealt = 0;
    if (!player.isHiding && this.attackCooldown <= 0 && touchesPlayer) {
      this.state = EnemyState.ATTACK;
      this.currentFrame = 2;
      this.attackTimer = 0.48;
      this.attackCooldown = 1.6;
      damageDealt = 50;
    }

    return {
      caughtPlayer: false,
      damageDealt,
      distance,
      removed: false,
      spawnedParticles,
    };
  }

  public override draw(ctx: CanvasRenderingContext2D): void {
    if (
      !this.active ||
      this.removed ||
      this.spawnDelayRemaining > 0 ||
      !Ghost.isSpriteReady() ||
      !Ghost.spriteImg
    ) {
      return;
    }

    const hoverY =
      this.state === EnemyState.IDLE
        ? Math.sin(this.animClock * 2.8) * 7
        : Math.sin(this.animClock * 5.2) * 4;

    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2 + hoverY;

    ctx.save();

    // Subtle crimson aura behind the Ghost so it pierces dark rooms
    const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, 94);
    aura.addColorStop(
      0,
      this.state === EnemyState.ATTACK
        ? 'rgba(220, 38, 38, 0.45)'
        : 'rgba(185, 28, 28, 0.28)'
    );
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.85 * this.alpha;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, 94, 0, Math.PI * 2);
    ctx.fill();

    const sheet = Ghost.stripCanvas ?? Ghost.spriteImg;
    const frameWidth = Math.floor(sheet.width / GHOST_FRAME_COUNT);
    const frameHeight = Math.floor(sheet.height);
    const drawH = this.height;
    const drawW = Math.round(drawH * (frameWidth / Math.max(1, frameHeight)));
    const sx = Math.floor(this.currentFrame * frameWidth);

    ctx.globalAlpha = 0.85 * this.alpha;
    ctx.shadowColor = 'red';
    ctx.shadowBlur = 20;
    ctx.imageSmoothingEnabled = false;

    ctx.translate(Math.floor(cx), Math.floor(this.y + hoverY));
    ctx.scale(this.facing, 1);
    ctx.drawImage(
      sheet,
      sx,
      0,
      frameWidth,
      frameHeight,
      Math.floor(-drawW / 2),
      0,
      drawW,
      drawH
    );

    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}
