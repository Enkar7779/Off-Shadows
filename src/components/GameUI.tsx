import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Compass,
  Eye,
  EyeOff,
  Flame,
  Flashlight,
  Hand,
  HeartPulse,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import { GamePhase, HudSnapshot, InventoryItemId, RoomMapNode } from '../game/types';
import { CutsceneOverlay } from './CutsceneOverlay';

interface GameUIProps {
  hud: HudSnapshot;
  onStartNewGame: () => void;
  onSkipCutscene: () => void;
  onContinueGame: () => void;
  onRetryRoom: () => void;
  onAdvanceDialogue: () => void;
  onJoystickMove: (moveX: number, crouch: boolean) => void;
  onJump: () => void;
  onInteract: () => void;
  onToggleFlashlight: () => void;
  onToggleMute: () => void;
  onToggleMap: () => void;
  onSubmitSafeCode: (code: string) => boolean;
  onUnscrewFuseBox: () => boolean;
  onInsertFuse: () => boolean;
  onCloseModal: () => void;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderItemIcon(id: InventoryItemId) {
  switch (id) {
    case 'basement_key':
    case 'balcony_key':
      return <KeyRound className="w-5 h-5" />;
    case 'screwdriver':
      return <Wrench className="w-5 h-5" />;
    case 'fuse':
      return <Zap className="w-5 h-5" />;
    case 'candle_dining':
    case 'candle_balcony':
    case 'candle_basement':
      return <Flame className="w-5 h-5" />;
  }
}

export const GameUI: React.FC<GameUIProps> = ({
  hud,
  onStartNewGame,
  onSkipCutscene,
  onContinueGame,
  onRetryRoom,
  onAdvanceDialogue,
  onJoystickMove,
  onJump,
  onInteract,
  onToggleFlashlight,
  onToggleMute,
  onToggleMap,
  onSubmitSafeCode,
  onUnscrewFuseBox,
  onInsertFuse,
  onCloseModal,
}) => {
  const [selectedItemDesc, setSelectedItemDesc] = useState<string | null>(null);

  const threatLabel =
    hud.threat === 'danger'
      ? 'در خطر! فرار کن'
      : hud.threat === 'hidden'
      ? 'پنهان در مخفیگاه'
      : hud.threat === 'suspicious'
      ? 'تهدید نزدیک'
      : 'وضعیت آرام';

  const threatColor =
    hud.threat === 'danger'
      ? 'text-red-400'
      : hud.threat === 'hidden'
      ? 'text-sky-300'
      : hud.threat === 'suspicious'
      ? 'text-amber-400'
      : 'text-zinc-300';

  return (
    <div className="pointer-events-none fixed inset-0 flex flex-col justify-between z-10">
      {/* 30-SECOND INTRO CUTSCENE */}
      {hud.phase === GamePhase.CUTSCENE && (
        <CutsceneOverlay
          elapsed={hud.cutsceneElapsed}
          fadingOut={hud.cutsceneFadingOut}
          onSkip={onSkipCutscene}
        />
      )}

      {/* TOP BAR HUD */}
      {hud.phase !== GamePhase.MENU && hud.phase !== GamePhase.CUTSCENE && (
        <header className="pointer-events-auto flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-gradient-to-b from-black/85 via-black/55 to-transparent">
          {/* Zone 1: Floor & Room Title */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden sm:inline text-xs text-amber-400/90 font-medium whitespace-nowrap">
              {hud.floorLabel}
            </span>
            <span className="hidden sm:inline text-zinc-600" aria-hidden="true">
              ·
            </span>
            <h1 className="text-sm sm:text-base font-bold text-zinc-100 whitespace-nowrap truncate">
              {hud.roomTitle}
            </h1>
          </div>

          {/* Zone 2: Threat & Heartbeat BPM */}
          <div className={`flex items-center gap-2.5 text-xs sm:text-sm font-medium ${threatColor}`}>
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              {hud.threat === 'hidden' ? (
                <EyeOff className="w-4 h-4" />
              ) : hud.threat === 'danger' ? (
                <ShieldAlert className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">{threatLabel}</span>
            </span>
            <span className="text-zinc-600" aria-hidden="true">
              ·
            </span>
            <span className="flex items-center gap-1 text-zinc-300 tabular-nums whitespace-nowrap">
              <HeartPulse className="w-4 h-4 text-rose-400" />
              <span>{hud.heartbeatBpm}</span>
            </span>
          </div>

          {/* Zone 3: Map, Flashlight, Retry, Speaker (Top-Left in RTL) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleMap}
              title="نقشه عمارت"
              className="min-h-[40px] px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-950/85 text-zinc-200 hover:border-zinc-600 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4 text-amber-400" />
              <span className="hidden md:inline">نقشه</span>
            </button>

            <button
              type="button"
              onClick={onToggleFlashlight}
              title={hud.flashlightOn ? 'خاموش کردن چراغ' : 'روشن کردن چراغ'}
              className={`min-h-[40px] px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                hud.flashlightOn
                  ? 'bg-amber-950/60 border-amber-700/70 text-amber-200 hover:bg-amber-900/70'
                  : 'bg-zinc-900/80 border-zinc-700 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Flashlight className="w-4 h-4" />
              <span className="hidden lg:inline">
                {hud.flashlightOn ? 'چراغ روشن' : 'چراغ خاموش'}
              </span>
            </button>

            <button
              type="button"
              onClick={onRetryRoom}
              aria-label="بازگشت به ورودی اتاق"
              title="بازگشت به ورودی اتاق"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:text-white hover:border-zinc-700 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'روشن کردن صدا' : 'قطع صدا'}
              title={hud.muted ? 'روشن کردن صدا' : 'قطع صدا'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950/80 text-zinc-300 hover:text-white hover:border-zinc-700 transition-colors cursor-pointer"
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </header>
      )}

      {/* TOAST NOTIFICATION */}
      {hud.toastMessage && hud.phase === GamePhase.PLAYING && (
        <div className="mx-auto mt-2 px-4 py-2 rounded-lg bg-zinc-950/92 border border-amber-800/50 text-amber-100 text-xs sm:text-sm shadow-lg">
          {hud.toastMessage}
        </div>
      )}

      {/* CENTER OVERLAYS */}
      <div className="flex-1 flex items-center justify-center p-4">
        {/* MENU / START SCREEN */}
        {hud.phase === GamePhase.MENU && (
          <div className="pointer-events-auto max-w-lg w-full bg-[#090a0f]/94 border border-zinc-800/90 rounded-xl p-7 sm:p-9 shadow-2xl text-center">
            <p className="text-xs text-zinc-400 mb-2">
              ماجراجویی مترویدوانیا · ۱۷ اتاق در ۳ طبقه
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-zinc-100 tracking-tight mb-3 horror-flicker">
              سایه‌های خاموش
            </h1>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed mb-6">
              در عمارتی عظیم و نفرین‌شده با اتاق‌های به‌هم‌پیوسته بیدار شده‌ای. طبقات همکف، اول و زیرزمین را جستجو کن، معماهای چندمرحله‌ای را حل کن، در کمدها و زیر تخت‌ها پنهان شو و پیش از آنکه سایه‌ها تو را بیابند، طلسم سه شمع را بشکن.
            </p>

            {/* Mobile Icon Controls Guide */}
            <div className="grid grid-cols-3 gap-2 text-center text-xs text-zinc-300 bg-zinc-950/75 border border-zinc-800/80 rounded-lg p-3.5 mb-6">
              <div className="flex flex-col items-center gap-1">
                <span className="text-xl" aria-hidden="true">🕹️</span>
                <span className="font-semibold">حرکت</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-xl" aria-hidden="true">⬆️</span>
                <span className="font-semibold">پرش</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <span className="text-xl" aria-hidden="true">✋</span>
                <span className="font-semibold">تعامل</span>
              </div>
            </div>

            {hud.spriteError ? (
              <div className="text-sm text-red-400 py-3">
                خطا در بارگذاری تصویر شخصیت بازی. لطفاً صفحه را تازه کنید.
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={!hud.spriteReady}
                  onClick={onStartNewGame}
                  className="w-full min-h-[48px] px-6 py-3 rounded-lg bg-red-900 hover:bg-red-800 disabled:opacity-50 text-zinc-50 font-bold text-base transition-colors cursor-pointer"
                >
                  شروع بازی
                </button>
                {hud.hasSavedGame && (
                  <button
                    type="button"
                    disabled={!hud.spriteReady}
                    onClick={onContinueGame}
                    className="w-full min-h-[46px] px-6 py-2.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 text-zinc-200 font-bold text-sm transition-colors cursor-pointer"
                  >
                    ادامه بازی ذخیره‌شده
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* PAUSED: DIALOGUE OVERLAY */}
        {hud.phase === GamePhase.PAUSED && hud.pausedModal === 'dialogue' && hud.dialogue && (
          <div className="pointer-events-auto max-w-xl w-full bg-black/90 border border-zinc-700/80 rounded-xl p-6 sm:p-7 shadow-2xl">
            <div className="flex items-center justify-between text-xs text-amber-400/90 mb-3">
              <span className="font-semibold">{hud.dialogue.speaker}</span>
              <span className="text-zinc-500 tabular-nums">
                {hud.dialogueLineIndex + 1} / {hud.dialogue.lines.length}
              </span>
            </div>
            <p className="text-base sm:text-lg text-zinc-100 leading-loose mb-6">
              {hud.dialogue.lines[hud.dialogueLineIndex]}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onAdvanceDialogue}
                className="min-h-[44px] px-7 py-2.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-bold text-sm transition-colors cursor-pointer"
              >
                ادامه
              </button>
            </div>
          </div>
        )}

        {/* PAUSED: PUZZLE B - LIBRARY SAFE MODAL */}
        {hud.phase === GamePhase.PAUSED && hud.pausedModal === 'safe' && (
          <SafePuzzleModal
            discoveredDigits={hud.puzzleState.discoveredCodeDigits}
            onSubmit={onSubmitSafeCode}
            onClose={onCloseModal}
          />
        )}

        {/* PAUSED: PUZZLE A - BOILER ROOM FUSE BOX MODAL */}
        {hud.phase === GamePhase.PAUSED && hud.pausedModal === 'fuse' && (
          <FuseBoxModal
            hasScrewdriver={hud.inventory.some((i) => i.id === 'screwdriver')}
            hasFuse={hud.inventory.some((i) => i.id === 'fuse')}
            unscrewed={hud.puzzleState.fuseBoxUnscrewed}
            fuseInserted={hud.puzzleState.fuseInserted}
            onUnscrew={onUnscrewFuseBox}
            onInsertFuse={onInsertFuse}
            onClose={onCloseModal}
          />
        )}

        {/* PAUSED: MANSION 3-FLOOR METROIDVANIA MAP MODAL */}
        {hud.phase === GamePhase.PAUSED && hud.pausedModal === 'map' && (
          <MansionMapModal
            nodes={hud.visitedRooms}
            notesRead={hud.notesRead}
            altarsLit={hud.puzzleState.altarsLit}
            powerRestored={hud.puzzleState.powerRestored}
            onClose={onCloseModal}
          />
        )}

        {/* GAME OVER OVERLAY */}
        {hud.phase === GamePhase.GAME_OVER && (
          <div className="pointer-events-auto max-w-md w-full bg-[#0a0406]/95 border border-red-900/70 rounded-xl p-7 text-center shadow-2xl">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-red-400 mb-3">
              تاریکی تو را بلعید
            </h2>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed mb-6">
              {hud.deathReason || 'سایه‌ها تو را در راهرو پیدا کردند.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onRetryRoom}
                className="flex-1 min-h-[46px] px-5 py-2.5 rounded-lg bg-red-800 hover:bg-red-700 text-white font-bold text-sm transition-colors cursor-pointer"
              >
                تلاش مجدد در همین اتاق
              </button>
              <button
                type="button"
                onClick={onStartNewGame}
                className="min-h-[46px] px-5 py-2.5 rounded-lg border border-zinc-700 hover:bg-zinc-900 text-zinc-200 font-medium text-sm transition-colors cursor-pointer"
              >
                شروع بازی جدید
              </button>
            </div>
          </div>
        )}

        {/* VICTORY OVERLAY */}
        {hud.phase === GamePhase.VICTORY && (
          <div className="pointer-events-auto max-w-lg w-full bg-[#090b10]/95 border border-amber-800/50 rounded-xl p-7 sm:p-8 text-center shadow-2xl">
            <p className="text-xs text-amber-400 mb-2">شکستن طلسم سه شمع</p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-100 mb-3">
              از عمارت سایه‌های خاموش گریختی
            </h2>
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed mb-6">
              با روشن شدن هر سه شمع بر محراب‌های تالار آیین، زنجیرهای عمارت گسسته شد و دروازه خروجی به سوی سپیده‌دم جنگل باز شد.
            </p>

            <div className="flex items-center justify-center gap-4 text-xs sm:text-sm text-zinc-300 mb-6 py-3 border-y border-zinc-800 tabular-nums">
              <span>زمان: {formatTime(hud.elapsedSeconds)}</span>
              <span className="text-zinc-600" aria-hidden="true">
                ·
              </span>
              <span>یادداشت‌ها: {hud.notesRead}</span>
              <span className="text-zinc-600" aria-hidden="true">
                ·
              </span>
              <span>تعداد مرگ: {hud.deaths}</span>
            </div>

            <button
              type="button"
              onClick={onStartNewGame}
              className="w-full min-h-[46px] px-6 py-3 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-bold text-sm transition-colors cursor-pointer"
            >
              بازی دوباره
            </button>
          </div>
        )}
      </div>

      {/* BOTTOM CONTROLS & INVENTORY */}
      {hud.phase === GamePhase.PLAYING && (
        <footer className="pb-3 px-4 sm:px-6 flex flex-col gap-2">
          <div dir="ltr" className="flex items-end justify-between gap-4">
            {/* LEFT: Virtual Joystick */}
            <VirtualJoystick onChange={onJoystickMove} />

            {/* CENTER: Inventory Bar */}
            <div
              dir="rtl"
              className="pointer-events-auto hidden md:flex flex-col items-center gap-1.5"
            >
              {selectedItemDesc && (
                <div className="px-3 py-1 rounded bg-black/85 border border-zinc-800 text-xs text-zinc-300 max-w-xs text-center">
                  {selectedItemDesc}
                </div>
              )}
              <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/75 border border-zinc-800/90 max-w-xl overflow-x-auto">
                <span className="text-xs text-zinc-400 pl-1 shrink-0">وسایل:</span>
                {hud.inventory.length === 0 ? (
                  <span className="text-xs text-zinc-500 px-2">خالی</span>
                ) : (
                  hud.inventory.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        setSelectedItemDesc((prev) =>
                          prev === `${item.name}: ${item.description}`
                            ? null
                            : `${item.name}: ${item.description}`
                        )
                      }
                      title={item.name}
                      className="min-w-[40px] min-h-[40px] px-2.5 rounded-lg bg-zinc-900 border border-zinc-700 hover:border-amber-600/70 flex items-center gap-1.5 text-xs text-zinc-200 transition-colors cursor-pointer shrink-0"
                    >
                      <span style={{ color: item.accentColor }}>{renderItemIcon(item.id)}</span>
                      <span className="hidden xl:inline">{item.name}</span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* RIGHT: Jump & Interact Buttons */}
            <div dir="rtl" className="pointer-events-auto flex flex-col items-end gap-2">
              {hud.nearbyPrompt && (
                <div className="px-3 py-1 rounded-md bg-amber-950/92 border border-amber-700/70 text-amber-100 text-xs font-medium whitespace-nowrap">
                  {hud.nearbyPrompt}
                </div>
              )}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onInteract();
                  }}
                  className={`min-w-[60px] min-h-[60px] px-3 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 text-xs font-bold transition-transform active:scale-95 cursor-pointer ${
                    hud.nearbyPrompt
                      ? 'bg-amber-900/80 border-amber-500 text-amber-100 shadow-lg shadow-amber-950/60'
                      : 'bg-zinc-900/85 border-zinc-700 text-zinc-200'
                  }`}
                >
                  <Hand className="w-5 h-5" />
                  <span>تعامل</span>
                </button>

                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onJump();
                  }}
                  className="min-w-[64px] min-h-[64px] px-3 rounded-full bg-zinc-900/85 border-2 border-zinc-600 hover:border-zinc-400 text-zinc-100 flex flex-col items-center justify-center gap-0.5 text-xs font-bold transition-transform active:scale-95 cursor-pointer"
                >
                  <ArrowUp className="w-5 h-5" />
                  <span>پرش</span>
                </button>
              </div>
            </div>
          </div>

          {/* Mobile inventory strip */}
          <div className="pointer-events-auto flex md:hidden items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-black/75 border border-zinc-800/80 overflow-x-auto">
            <span className="text-[11px] text-zinc-400 shrink-0">وسایل:</span>
            {hud.inventory.length === 0 ? (
              <span className="text-[11px] text-zinc-500">خالی</span>
            ) : (
              hud.inventory.map((item) => (
                <span
                  key={item.id}
                  className="flex items-center gap-1 text-[11px] text-zinc-200 shrink-0 px-1.5 py-0.5 bg-zinc-900 rounded border border-zinc-800"
                >
                  <span style={{ color: item.accentColor }}>{renderItemIcon(item.id)}</span>
                  <span>{item.name}</span>
                </span>
              ))
            )}
          </div>
        </footer>
      )}
    </div>
  );
};

interface VirtualJoystickProps {
  onChange: (moveX: number, crouch: boolean) => void;
}

const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onChange }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const activePointerId = useRef<number | null>(null);
  const maxRadius = 38;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    const normX = Math.max(-1, Math.min(1, dx / maxRadius));
    const crouch = dy / maxRadius > 0.55;
    onChange(normX, crouch);
  };

  const resetStick = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onChange(0, false);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.preventDefault();
        activePointerId.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (activePointerId.current !== e.pointerId) return;
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activePointerId.current === e.pointerId) {
          resetStick();
        }
      }}
      onPointerCancel={resetStick}
      aria-label="جوی‌استیک حرکت"
      className="pointer-events-auto relative w-28 h-28 rounded-full bg-black/60 border-2 border-zinc-700/80 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
    >
      <div
        style={{
          transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
        }}
        className="w-12 h-12 rounded-full bg-zinc-700/90 border border-zinc-400/60 shadow-inner transition-transform duration-75"
      />
    </div>
  );
};

interface SafePuzzleModalProps {
  discoveredDigits: string[];
  onSubmit: (code: string) => boolean;
  onClose: () => void;
}

const SafePuzzleModal: React.FC<SafePuzzleModalProps> = ({
  discoveredDigits,
  onSubmit,
  onClose,
}) => {
  const [digits, setDigits] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pressDigit = (d: string) => {
    if (digits.length >= 4) return;
    setErrorMsg(null);
    setDigits((prev) => prev + d);
  };

  const handleConfirm = () => {
    if (digits.length < 4) return;
    const ok = onSubmit(digits);
    if (!ok) {
      setErrorMsg('رمز اشتباه است! ارقام پنهان در سه اتاق خواب طبقه اول را بررسی کن.');
      setDigits('');
    }
  };

  return (
    <div className="pointer-events-auto max-w-md w-full bg-[#0b0a0f]/96 border border-amber-900/60 rounded-xl p-6 shadow-2xl">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold text-zinc-100">گاوصندوق کتابخانه</h2>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] px-3 rounded-lg border border-zinc-700 text-xs text-zinc-300 hover:text-white cursor-pointer"
        >
          بستن
        </button>
      </div>
      <p className="text-xs sm:text-sm text-zinc-400 mb-4">
        رمز ۴ رقمی گاوصندوق را وارد کن. سرنخ‌های پیداشده:
      </p>

      <div className="flex flex-wrap gap-2 mb-4 text-xs text-amber-300/90">
        {discoveredDigits.length === 0 ? (
          <span className="text-zinc-500">هنوز هیچ رقمی از اتاق‌های خواب پیدا نکرده‌ای.</span>
        ) : (
          discoveredDigits.map((c) => (
            <span key={c} className="px-2 py-1 rounded bg-zinc-900 border border-zinc-800">
              {c}
            </span>
          ))
        )}
      </div>

      {/* Digital 4-digit display */}
      <div
        dir="ltr"
        className="grid grid-cols-4 gap-2 mb-4 bg-black/70 border border-zinc-800 rounded-lg p-3 text-center font-mono text-2xl text-amber-300 tracking-widest tabular-nums"
      >
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="py-1 border-b border-zinc-700">
            {digits[i] ?? '•'}
          </div>
        ))}
      </div>

      {/* Keypad */}
      <div dir="ltr" className="grid grid-cols-3 gap-2 mb-4">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'پاک', '0', 'تأیید'].map((key) => {
          if (key === 'پاک') {
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setDigits('');
                  setErrorMsg(null);
                }}
                className="min-h-[44px] rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-zinc-300 hover:bg-zinc-800 cursor-pointer"
              >
                پاک
              </button>
            );
          }
          if (key === 'تأیید') {
            return (
              <button
                key={key}
                type="button"
                disabled={digits.length < 4}
                onClick={handleConfirm}
                className="min-h-[44px] rounded-lg bg-amber-800 hover:bg-amber-700 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
              >
                تأیید
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              onClick={() => pressDigit(key)}
              className="min-h-[44px] rounded-lg bg-zinc-900 border border-zinc-700 hover:bg-zinc-800 text-base font-bold text-zinc-100 tabular-nums cursor-pointer"
            >
              {key}
            </button>
          );
        })}
      </div>

      {errorMsg && <p className="text-xs text-red-400 text-center">{errorMsg}</p>}
    </div>
  );
};

interface FuseBoxModalProps {
  hasScrewdriver: boolean;
  hasFuse: boolean;
  unscrewed: boolean;
  fuseInserted: boolean;
  onUnscrew: () => boolean;
  onInsertFuse: () => boolean;
  onClose: () => void;
}

const FuseBoxModal: React.FC<FuseBoxModalProps> = ({
  hasScrewdriver,
  hasFuse,
  unscrewed,
  fuseInserted,
  onUnscrew,
  onInsertFuse,
  onClose,
}) => {
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div className="pointer-events-auto max-w-md w-full bg-[#0a0c10]/96 border border-zinc-700 rounded-xl p-6 shadow-2xl">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold text-zinc-100">جعبه فیوز موتورخانه</h2>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] px-3 rounded-lg border border-zinc-700 text-xs text-zinc-300 hover:text-white cursor-pointer"
        >
          بستن
        </button>
      </div>
      <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed mb-5">
        برای وصل کردن برق درِ تالار آیین، ابتدا قاب پیچ‌شده جعبه را باز کن و سپس فیوز سالم را جا بزن.
      </p>

      <div className="space-y-3 mb-4">
        <button
          type="button"
          disabled={unscrewed}
          onClick={() => {
            const ok = onUnscrew();
            setFeedback(
              ok
                ? 'پیچ‌ها باز شدند! حالا فیوز برق را قرار بده.'
                : 'به «پیچ‌گوشتی» نیاز داری (در حمام طبقه اول جستجو کن).'
            );
          }}
          className={`w-full min-h-[48px] px-4 py-2.5 rounded-lg border text-sm font-bold flex items-center justify-between transition-colors cursor-pointer ${
            unscrewed
              ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
              : hasScrewdriver
              ? 'bg-zinc-900 border-amber-600/70 text-zinc-100 hover:bg-zinc-800'
              : 'bg-zinc-950 border-zinc-800 text-zinc-500'
          }`}
        >
          <span>۱. باز کردن قاب با پیچ‌گوشتی</span>
          <span className="text-xs">{unscrewed ? 'انجام شد' : hasScrewdriver ? 'آماده' : 'نداری'}</span>
        </button>

        <button
          type="button"
          disabled={!unscrewed || fuseInserted}
          onClick={() => {
            const ok = onInsertFuse();
            if (!ok) {
              setFeedback('به «فیوز برق» سالم نیاز داری (در آشپزخانه طبقه همکف بگرد).');
            }
          }}
          className={`w-full min-h-[48px] px-4 py-2.5 rounded-lg border text-sm font-bold flex items-center justify-between transition-colors cursor-pointer ${
            fuseInserted
              ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
              : unscrewed && hasFuse
              ? 'bg-amber-800 hover:bg-amber-700 border-amber-500 text-white'
              : 'bg-zinc-950 border-zinc-800 text-zinc-500'
          }`}
        >
          <span>۲. قرار دادن فیوز برق</span>
          <span className="text-xs">{fuseInserted ? 'برق وصل شد' : hasFuse ? 'آماده' : 'نداری'}</span>
        </button>
      </div>

      {feedback && <p className="text-xs text-amber-300 text-center">{feedback}</p>}
    </div>
  );
};

interface MansionMapModalProps {
  nodes: RoomMapNode[];
  notesRead: number;
  altarsLit: [boolean, boolean, boolean];
  powerRestored: boolean;
  onClose: () => void;
}

const MansionMapModal: React.FC<MansionMapModalProps> = ({
  nodes,
  notesRead,
  altarsLit,
  powerRestored,
  onClose,
}) => {
  const floors: { id: 1 | 0 | -1; title: string }[] = [
    { id: 1, title: 'طبقه اول' },
    { id: 0, title: 'طبقه همکف' },
    { id: -1, title: 'زیرزمین' },
  ];

  const litCount = altarsLit.filter(Boolean).length;

  return (
    <div className="pointer-events-auto max-w-2xl w-full bg-[#08090e]/96 border border-zinc-700 rounded-xl p-6 shadow-2xl">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-bold text-zinc-100">نقشه عمارت</h2>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] px-3 rounded-lg border border-zinc-700 text-xs text-zinc-300 hover:text-white cursor-pointer"
        >
          بستن
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400 mb-4 pb-3 border-b border-zinc-800">
        <span>اتاق‌های کشف‌شده: {nodes.filter((n) => n.visited).length} / {nodes.length}</span>
        <span aria-hidden="true">·</span>
        <span>یادداشت‌ها: {notesRead} / ۱۵</span>
        <span aria-hidden="true">·</span>
        <span>برق زیرزمین: {powerRestored ? 'وصل' : 'قطع'}</span>
        <span aria-hidden="true">·</span>
        <span>شمع‌های محراب: {litCount} / ۳</span>
      </div>

      <div className="space-y-4">
        {floors.map((fl) => {
          const floorRooms = nodes.filter((n) => n.floor === fl.id);
          return (
            <div key={fl.id} className="space-y-1.5">
              <h3 className="text-xs font-semibold text-amber-400">{fl.title}</h3>
              <div className="flex flex-wrap gap-2">
                {floorRooms.map((rm) => (
                  <div
                    key={rm.id}
                    className={`px-3 py-1.5 rounded-lg border text-xs ${
                      rm.current
                        ? 'bg-amber-900/60 border-amber-500 text-amber-100 font-bold'
                        : rm.visited
                        ? 'bg-zinc-900 border-zinc-700 text-zinc-300'
                        : 'bg-zinc-950 border-zinc-900 text-zinc-600'
                    }`}
                  >
                    {rm.visited ? rm.title : 'اتاق ناشناخته'}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
