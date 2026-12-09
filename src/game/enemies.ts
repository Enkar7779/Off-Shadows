import { EnemyState, PushCrate } from './types';
import { Player } from './player';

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

export class ShadowEnemy {
  public id: string;
  public x: number;
  public y: number;
  public readonly width = 58;
  public readonly height = 114;
  public facing: 1 | -1 = -1;
  public state: EnemyState = EnemyState.PATROL;
  public active: boolean;
  public isFastChaser: boolean;

  private patrolMinX: number;
  private patrolMaxX: number;
  private patrolSpeed: number;
  private chaseSpeed: number;
  private visionRange: number;
  private animClock = 0;
  private suspicionTimer = 0;
  private blockedTimer = 0;
  private growlCooldown = 0;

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
  ): { caughtPlayer: boolean; distance: number } {
    this.animClock += dt;
    if (this.growlCooldown > 0) this.growlCooldown -= dt;

    if (!this.active) {
      return { caughtPlayer: false, distance: 9999 };
    }

    const enemyCenterX = this.x + this.width / 2;
    const enemyCenterY = this.y + this.height / 2;
    const playerCenter = player.getCenter();
    const dx = playerCenter.x - enemyCenterX;
    const dy = playerCenter.y - enemyCenterY;
    const distance = Math.hypot(dx, dy);

    // Check if a crate physically sits between enemy and player
    const blockedByCrate = crates.some((crate) => {
      const crateCenterX = crate.x + crate.width / 2;
      const between =
        (enemyCenterX < crateCenterX && crateCenterX < playerCenter.x) ||
        (playerCenter.x < crateCenterX && crateCenterX < enemyCenterX);
      return between && Math.abs(dy) < 95;
    });

    // Determine effective detection distance based on stealth & light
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

      // Movement by state
      let moveStep = 0;
      if (this.state === EnemyState.CHASE) {
        moveStep = this.facing * this.chaseSpeed * dt;
      } else if (this.state === EnemyState.PATROL) {
        moveStep = this.facing * this.patrolSpeed * dt;
      }

      const nextX = this.x + moveStep;

      // Check direct collision with heavy crate (blocks monster!)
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

    // Catch check (forgiving hitbox so stealth feels fair)
    const caughtPlayer =
      !player.isHiding &&
      Math.abs(playerCenter.x - (this.x + this.width / 2)) < 30 &&
      Math.abs(playerCenter.y - (this.y + this.height / 2)) < 56;

    return { caughtPlayer, distance };
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    if (!this.active) return;

    const cx = this.x + this.width / 2;
    const bottomY = this.y + this.height;
    const hover = Math.sin(this.animClock * 3.4) * 5;
    const isChasing = this.state === EnemyState.CHASE;

    ctx.save();
    ctx.translate(cx, bottomY + hover);

    // Subtle vision cone telegraph
    if (!this.isFastChaser) {
      const coneLen = this.visionRange * 0.85;
      const coneGrad = ctx.createLinearGradient(0, -68, this.facing * coneLen, -68);
      if (isChasing) {
        coneGrad.addColorStop(0, 'rgba(220, 38, 38, 0.24)');
        coneGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      } else {
        coneGrad.addColorStop(0, 'rgba(180, 190, 210, 0.08)');
        coneGrad.addColorStop(1, 'rgba(180, 190, 210, 0)');
      }
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(0, -76);
      ctx.lineTo(this.facing * coneLen, -120);
      ctx.lineTo(this.facing * coneLen, -10);
      ctx.closePath();
      ctx.fill();
    }

    // Writhing dark smoke tendrils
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

    // Shadow cloak silhouette
    ctx.fillStyle = 'rgba(4, 4, 8, 0.95)';
    ctx.beginPath();
    ctx.moveTo(-24, -6);
    ctx.quadraticCurveTo(-28, -58, -16, -98);
    ctx.quadraticCurveTo(0, -118, 16, -98);
    ctx.quadraticCurveTo(28, -58, 24, -6);
    for (let t = 24; t >= -24; t -= 8) {
      const wave = Math.sin(this.animClock * 7 + t) * 5;
      ctx.lineTo(t, -2 + wave);
    }
    ctx.closePath();
    ctx.fill();

    // Glowing eyes
    const eyeX = this.facing * 7;
    const eyeY = -88;
    const eyeColor = isChasing ? '#ef4444' : this.state === EnemyState.SUSPICIOUS ? '#f59e0b' : '#cbd5e1';
    ctx.shadowColor = eyeColor;
    ctx.shadowBlur = isChasing ? 18 : 10;
    ctx.fillStyle = eyeColor;

    ctx.beginPath();
    ctx.ellipse(eyeX - 5, eyeY, 3.2, 2.1, this.facing * 0.2, 0, Math.PI * 2);
    ctx.ellipse(eyeX + 6, eyeY + 1, 2.8, 1.9, this.facing * -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
