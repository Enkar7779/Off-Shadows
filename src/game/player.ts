import { HidingPillar, InputState, Platform, PlayerState, PushCrate } from './types';

export const SPRITE_PATH = '/assets/aistudio/spritesheet_e1221fc8.png';
export const TOTAL_FRAMES = 6;
const RUN_FRAME_INTERVAL_MS = 100;

interface PoseRegion {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  headCenterX: number;
  excludeRect?: { x0: number; y0: number; x1: number; y1: number };
}

export class Player {
  public x = 140;
  public y = 346;
  public vx = 0;
  public vy = 0;
  public width = 109;
  public height = 164;
  public facing: 1 | -1 = 1;
  public grounded = false;
  public state: PlayerState = PlayerState.IDLE;
  public isHiding = false;
  public isHidingInside = false;
  public flashlightOn = true;
  public hasLantern = false;

  private sprite: HTMLImageElement;
  private sheetCanvas: HTMLCanvasElement | null = null;
  public spriteLoaded = false;
  public spriteError = false;
  public frameWidth = 0;
  public frameHeight = 0;

  private animTimer = 0;
  public currentFrame = 0;

  private interactTimer = 0;
  private jumpBufferTimer = 0;
  private coyoteTimer = 0;
  private squashTimer = 0;
  private squashDuration = 0.14;
  private squashFromX = 1;
  private squashFromY = 1;

  private readonly moveSpeed = 260;
  private readonly crouchSpeed = 135;
  private readonly gravity = 1450;
  private readonly jumpVelocity = -685;

  constructor(onLoadState?: (ready: boolean, error: boolean) => void) {
    this.sprite = new Image();
    this.sprite.onload = () => {
      this.sheetCanvas = this.buildCleanStrip();
      const source = this.sheetCanvas ?? this.sprite;
      this.frameWidth = source.width / TOTAL_FRAMES;
      this.frameHeight = source.height;

      // Maintain exact aspect ratio of the source frame
      if (this.frameHeight > 0) {
        const prevWidth = this.width;
        this.width = Math.max(1, Math.round(this.height * (this.frameWidth / this.frameHeight)));
        this.x -= Math.round((this.width - prevWidth) / 2);
      }

      this.spriteLoaded = true;
      onLoadState?.(true, false);
    };
    this.sprite.onerror = () => {
      this.spriteError = true;
      onLoadState?.(false, true);
    };
    this.sprite.src = SPRITE_PATH;
  }

  /**
   * Builds a clean single-row horizontal strip of TOTAL_FRAMES uniform cells
   * with zero frame overlap, zero sub-pixel bleed, and grounded foot alignment.
   */
  private buildCleanStrip(): HTMLCanvasElement | null {
    const w = this.sprite.width;
    const h = this.sprite.height;
    if (w <= 0 || h <= 0) return null;

    if (TOTAL_FRAMES === 6 && w === 1024 && h === 683) {
      const poses: PoseRegion[] = [
        // Frame 0: Standing IDLE
        { minX: 19, maxX: 98, minY: 121, maxY: 449, headCenterX: 64 },
        // Frame 1: Run stride 1
        { minX: 127, maxX: 304, minY: 148, maxY: 448, headCenterX: 223 },
        // Frame 2: Run stride 2 (excludes Frame 3 trailing shoe in bottom-right)
        {
          minX: 322,
          maxX: 479,
          minY: 150,
          maxY: 447,
          headCenterX: 405.5,
          excludeRect: { x0: 457, y0: 350, x1: 480, y1: 455 },
        },
        // Frame 3: Run stride 3 (excludes Frame 2 front fist/hair in top-left)
        {
          minX: 457,
          maxX: 668,
          minY: 150,
          maxY: 447,
          headCenterX: 579.5,
          excludeRect: { x0: 450, y0: 140, x1: 480, y1: 290 },
        },
        // Frame 4: Run stride 4 (excludes Frame 5 heel tip at x>=814, y>=330)
        {
          minX: 677,
          maxX: 815,
          minY: 158,
          maxY: 447,
          headCenterX: 760.5,
          excludeRect: { x0: 814, y0: 330, x1: 820, y1: 455 },
        },
        // Frame 5: Run stride 5 (excludes Frame 4 fingertip at x<=815, y<=310)
        {
          minX: 814,
          maxX: 1011,
          minY: 158,
          maxY: 447,
          headCenterX: 934,
          excludeRect: { x0: 810, y0: 145, x1: 816, y1: 310 },
        },
      ];

      const cellWidth = 228;
      const cellHeight = 344;
      const headAnchorX = 128;
      const strip = document.createElement('canvas');
      strip.width = cellWidth * TOTAL_FRAMES;
      strip.height = cellHeight;
      const sctx = strip.getContext('2d');
      if (!sctx) return null;

      const temp = document.createElement('canvas');
      const tctx = temp.getContext('2d');
      if (!tctx) return null;

      for (let i = 0; i < poses.length; i++) {
        const pose = poses[i];
        const sw = pose.maxX - pose.minX + 1;
        const sh = pose.maxY - pose.minY + 1;

        temp.width = sw;
        temp.height = sh;
        tctx.clearRect(0, 0, sw, sh);
        tctx.drawImage(this.sprite, pose.minX, pose.minY, sw, sh, 0, 0, sw, sh);

        if (pose.excludeRect) {
          const ex = pose.excludeRect.x0 - pose.minX;
          const ey = pose.excludeRect.y0 - pose.minY;
          const ew = pose.excludeRect.x1 - pose.excludeRect.x0 + 1;
          const eh = pose.excludeRect.y1 - pose.excludeRect.y0 + 1;
          tctx.clearRect(ex, ey, ew, eh);
        }

        const headOffsetInCrop = pose.headCenterX - pose.minX;
        const destX = i * cellWidth + Math.round(headAnchorX - headOffsetInCrop);
        const destY = cellHeight - sh;
        sctx.drawImage(temp, 0, 0, sw, sh, destX, destY, sw, sh);
      }

      return strip;
    }

    // Generic fallback for any TOTAL_FRAMES single-row sprite sheet
    const cellWidth = Math.floor(w / TOTAL_FRAMES);
    const cellHeight = h;
    const strip = document.createElement('canvas');
    strip.width = cellWidth * TOTAL_FRAMES;
    strip.height = cellHeight;
    const sctx = strip.getContext('2d');
    if (!sctx) return null;

    for (let i = 0; i < TOTAL_FRAMES; i++) {
      sctx.drawImage(
        this.sprite,
        i * cellWidth,
        0,
        cellWidth,
        cellHeight,
        i * cellWidth,
        0,
        cellWidth,
        cellHeight
      );
    }
    return strip;
  }

  public reset(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.state = PlayerState.IDLE;
    this.currentFrame = 0;
    this.animTimer = 0;
    this.interactTimer = 0;
    this.isHiding = false;
    this.isHidingInside = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.squashTimer = 0;
    this.squashFromX = 1;
    this.squashFromY = 1;
  }

  private triggerSquash(scaleX: number, scaleY: number, duration: number): void {
    this.squashFromX = scaleX;
    this.squashFromY = scaleY;
    this.squashDuration = duration;
    this.squashTimer = duration;
  }

  public toggleHidingSpot(centerX: number): boolean {
    this.isHidingInside = !this.isHidingInside;
    if (this.isHidingInside) {
      this.x = centerX - this.width / 2;
      this.vx = 0;
      this.isHiding = true;
      this.state = PlayerState.IDLE;
      this.currentFrame = 0;
      this.animTimer = 0;
    } else {
      this.isHiding = false;
    }
    return this.isHidingInside;
  }

  public triggerInteract(): void {
    if (this.isHidingInside) return;
    this.interactTimer = 0.42;
    this.state = PlayerState.INTERACT;
  }

  public update(
    dt: number,
    input: InputState,
    platforms: Platform[],
    crates: PushCrate[],
    pillars: HidingPillar[],
    levelWidth: number,
    onStep?: () => void,
    onJump?: () => void
  ): void {
    if (this.interactTimer > 0) {
      this.interactTimer = Math.max(0, this.interactTimer - dt);
    }
    if (this.squashTimer > 0) {
      this.squashTimer = Math.max(0, this.squashTimer - dt);
    }

    if (this.isHidingInside) {
      this.vx = 0;
      this.vy = 0;
      this.isHiding = true;
      this.state = PlayerState.IDLE;
      this.currentFrame = 0;
      this.animTimer = 0;
      return;
    }

    const wasGrounded = this.grounded;

    // Horizontal movement
    const deadzone = 0.14;
    const rawMove = Math.abs(input.moveX) > deadzone ? input.moveX : 0;
    const maxSpeed = input.crouch ? this.crouchSpeed : this.moveSpeed;
    const targetVx = rawMove * maxSpeed;

    const accel = this.grounded ? 16 : 10;
    this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);
    if (Math.abs(this.vx) < 4 && rawMove === 0) {
      this.vx = 0;
    }

    if (rawMove > 0.1) this.facing = 1;
    else if (rawMove < -0.1) this.facing = -1;

    // Coyote time & jump buffer
    if (this.grounded) {
      this.coyoteTimer = 0.11;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = this.jumpVelocity;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.triggerSquash(1.1, 0.9, 0.08);
      onJump?.();
    }

    // Gravity
    this.vy += this.gravity * dt;
    if (this.vy > 920) this.vy = 920;

    const hitbox = this.getHitbox();
    const hbInsetX = hitbox.x - this.x;

    // Horizontal step + Crate pushing + Crate side collision
    this.x += this.vx * dt;
    if (this.x + hbInsetX < 18) {
      this.x = 18 - hbInsetX;
      this.vx = 0;
    }
    if (this.x + this.width - hbInsetX > levelWidth - 18) {
      this.x = levelWidth - 18 - (this.width - hbInsetX);
      this.vx = 0;
    }

    for (const crate of crates) {
      if (this.intersectsRect(crate.x, crate.y, crate.width, crate.height)) {
        if (this.y + this.height > crate.y + 16) {
          const playerCenter = this.getFootCenterX();
          const crateCenter = crate.x + crate.width / 2;
          if (playerCenter < crateCenter) {
            const overlap = this.x + this.width - hbInsetX - crate.x;
            const pushed = Math.min(overlap, Math.max(0, crate.maxX - crate.x));
            crate.x += pushed;
            this.x = crate.x - (this.width - hbInsetX);
            if (Math.abs(this.vx) > 20) {
              this.interactTimer = Math.max(this.interactTimer, 0.12);
            }
          } else {
            const overlap = crate.x + crate.width - (this.x + hbInsetX);
            const pushed = Math.min(overlap, Math.max(0, crate.x - crate.minX));
            crate.x -= pushed;
            this.x = crate.x + crate.width - hbInsetX;
            if (Math.abs(this.vx) > 20) {
              this.interactTimer = Math.max(this.interactTimer, 0.12);
            }
          }
        }
      }
    }

    // Vertical step + platform & crate landing
    const prevBottom = this.y + this.height;
    const impactVy = this.vy;
    this.y += this.vy * dt;
    this.grounded = false;

    const allSolids = [
      ...platforms.map((p) => ({ x: p.x, y: p.y, width: p.width, height: p.height })),
      ...crates.map((c) => ({ x: c.x, y: c.y, width: c.width, height: c.height })),
    ];

    const curHb = this.getHitbox();
    for (const solid of allSolids) {
      const horizOverlap =
        curHb.x + curHb.width - 4 > solid.x && curHb.x + 4 < solid.x + solid.width;
      if (!horizOverlap) continue;

      if (
        this.vy >= 0 &&
        prevBottom <= solid.y + 14 &&
        this.y + this.height >= solid.y
      ) {
        this.y = solid.y - this.height;
        this.vy = 0;
        this.grounded = true;
      }
    }

    // Landing squash feedback
    if (!wasGrounded && this.grounded && impactVy > 110) {
      const impactIntensity = Math.min(1.4, Math.max(0.75, impactVy / 650));
      this.triggerSquash(1 + 0.1 * impactIntensity, 1 - 0.1 * impactIntensity, 0.15);
    }

    // Check hiding behind pillars
    const playerCenterX = this.getFootCenterX();
    const playerBottom = this.y + this.height;
    this.isHiding = pillars.some(
      (pillar) =>
        playerCenterX >= pillar.x + 8 &&
        playerCenterX <= pillar.x + pillar.width - 8 &&
        playerBottom >= pillar.y + pillar.height - 20 &&
        (!this.flashlightOn || input.crouch || Math.abs(this.vx) < 35)
    );

    // State resolution
    if (this.interactTimer > 0) {
      this.state = PlayerState.INTERACT;
    } else if (!this.grounded) {
      this.state = PlayerState.JUMP;
    } else if (Math.abs(this.vx) > 24) {
      this.state = PlayerState.RUN;
      onStep?.();
    } else {
      this.state = PlayerState.IDLE;
    }

    // Clean frame-based animation (10 FPS run cycle across Frames 1..TOTAL_FRAMES-1)
    if (this.state === PlayerState.RUN && TOTAL_FRAMES > 1) {
      if (this.currentFrame < 1 || this.currentFrame >= TOTAL_FRAMES) {
        this.currentFrame = 1;
      }
      this.animTimer += dt * 1000;
      while (this.animTimer >= RUN_FRAME_INTERVAL_MS) {
        this.animTimer -= RUN_FRAME_INTERVAL_MS;
        this.currentFrame += 1;
        if (this.currentFrame >= TOTAL_FRAMES) {
          this.currentFrame = 1;
        }
      }
    } else {
      // IDLE, JUMP/FALL, and INTERACT cleanly display Frame 0 without distortion
      this.currentFrame = 0;
      this.animTimer = 0;
    }
  }

  public getFootCenterX(): number {
    return this.x + this.width * 0.5;
  }

  public getHitbox(): { x: number; y: number; width: number; height: number } {
    const insetX = Math.round(this.width * 0.22);
    const insetTop = Math.round(this.height * 0.05);
    return {
      x: this.x + insetX,
      y: this.y + insetTop,
      width: Math.max(24, this.width - insetX * 2),
      height: Math.max(40, this.height - insetTop),
    };
  }

  private intersectsRect(rx: number, ry: number, rw: number, rh: number): boolean {
    const hb = this.getHitbox();
    return (
      hb.x < rx + rw &&
      hb.x + hb.width > rx &&
      hb.y < ry + rh &&
      hb.y + hb.height > ry
    );
  }

  public getCenter(): { x: number; y: number } {
    const hb = this.getHitbox();
    return {
      x: hb.x + hb.width / 2,
      y: hb.y + hb.height * 0.45,
    };
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    const sheet = this.sheetCanvas ?? this.sprite;
    if (!this.spriteLoaded || this.frameWidth <= 0 || this.frameHeight <= 0) {
      return;
    }

    const sx = Math.floor(this.currentFrame * this.frameWidth);
    const sy = 0;
    const sw = Math.floor(this.frameWidth);
    const sh = Math.floor(this.frameHeight);
    const dx = Math.floor(this.x);
    const dy = Math.floor(this.y);

    // Squash & stretch + velocity tilt for lively jump takeoff, airtime, and landing
    let scaleX = 1;
    let scaleY = 1;
    let airTilt = 0;

    if (this.squashTimer > 0 && this.squashDuration > 0) {
      const t = this.squashTimer / this.squashDuration;
      const eased = t * t;
      scaleX = 1 + (this.squashFromX - 1) * eased;
      scaleY = 1 + (this.squashFromY - 1) * eased;
    } else if (!this.grounded) {
      const speedRatio = Math.min(1, Math.abs(this.vy) / 520);
      scaleX = 1 - 0.1 * speedRatio; // Stretches to 0.9
      scaleY = 1 + 0.1 * speedRatio; // Stretches to 1.1
      const rawTilt = (this.vy / 60) * 0.012 * this.facing;
      airTilt = Math.max(-0.16, Math.min(0.16, rawTilt));
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (this.isHidingInside) {
      ctx.globalAlpha = 0.16;
    } else if (this.isHiding) {
      ctx.globalAlpha = 0.56;
    }

    // Anchor transforms at bottom-center of feet so squash/stretch stays grounded
    const pivotX = dx + this.width * 0.5;
    const pivotY = dy + this.height;
    ctx.translate(pivotX, pivotY);
    if (airTilt !== 0) {
      ctx.rotate(airTilt);
    }
    ctx.scale(this.facing * scaleX, scaleY);
    ctx.drawImage(sheet, sx, sy, sw, sh, -this.width * 0.5, -this.height, this.width, this.height);

    ctx.restore();
  }
}
