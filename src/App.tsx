import { useEffect, useRef, useState } from 'react';
import { GameUI } from './components/GameUI';
import { SilentShadowsEngine } from './game/game';
import { GamePhase, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: GamePhase.MENU,
  pausedModal: null,
  cutsceneElapsed: 0,
  cutsceneFadingOut: false,
  endingCutsceneElapsed: 0,
  endingCutsceneFadingOut: false,
  roomId: 'foyer',
  floorLabel: 'طبقه همکف',
  roomTitle: 'سرسرای ورودی',
  roomSubtitle: 'قلب متروکه عمارت',
  playerHealth: 100,
  maxHealth: 100,
  threat: 'safe',
  heartbeatBpm: 60,
  flashlightOn: true,
  isHiding: false,
  inventory: [],
  nearbyPrompt: null,
  dialogue: null,
  dialogueLineIndex: 0,
  puzzleState: {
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
  },
  visitedRooms: [],
  hasSavedGame: false,
  deaths: 0,
  elapsedSeconds: 0,
  notesRead: 0,
  totalNotes: 30,
  muted: false,
  spriteReady: false,
  spriteError: false,
  assetsReady: false,
  assetsLoaded: 0,
  assetsTotal: 15,
  assetsError: false,
  toastMessage: null,
  deathReason: '',
  isRevivingAd: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SilentShadowsEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const engine = new SilentShadowsEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.startLoop();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        engine.setKeyboardMove('left', true);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        engine.setKeyboardMove('right', true);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        engine.setKeyboardMove('down', true);
      } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        engine.triggerJump();
      } else if (e.code === 'KeyE' || e.code === 'Enter') {
        engine.triggerInteract();
      } else if (e.code === 'KeyF') {
        engine.toggleFlashlight();
      } else if (e.code === 'KeyM') {
        engine.toggleMap();
      } else if (e.code === 'Escape') {
        engine.closePuzzleModal();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        engine.setKeyboardMove('left', false);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        engine.setKeyboardMove('right', false);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        engine.setKeyboardMove('down', false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative w-full h-full bg-[#050608] overflow-hidden">
      <canvas ref={canvasRef} className="block w-full h-full" />
      <GameUI
        hud={hud}
        onStartNewGame={() => engineRef.current?.startNewGame()}
        onSkipCutscene={() => engineRef.current?.skipCutscene()}
        onSkipEndingCutscene={() => engineRef.current?.skipEndingCutscene()}
        onContinueGame={() => engineRef.current?.continueSavedGame()}
        onRetryRoom={() => engineRef.current?.retryCurrentRoom()}
        onWatchAdRevive={() => {
          void engineRef.current?.attemptAdRevive();
        }}
        onReturnToMenu={() => engineRef.current?.returnToMenu()}
        onAdvanceDialogue={() => engineRef.current?.advanceDialogue()}
        onJoystickMove={(moveX, crouch) => engineRef.current?.setJoystickMove(moveX, crouch)}
        onJump={() => engineRef.current?.triggerJump()}
        onInteract={() => engineRef.current?.triggerInteract()}
        onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onToggleMap={() => engineRef.current?.toggleMap()}
        onSubmitSafeCode={(code) => engineRef.current?.submitSafeCode(code) ?? false}
        onUnscrewFuseBox={() => engineRef.current?.unscrewFuseBox() ?? false}
        onInsertFuse={() => engineRef.current?.insertFuse() ?? false}
        onAttachBellClapper={() => engineRef.current?.attachBellClapper() ?? false}
        onAttachBellRope={() => engineRef.current?.attachBellRope() ?? false}
        onRingChapelBell={() => engineRef.current?.ringChapelBell() ?? false}
        onPlaceBloodRune={(slotIndex) => engineRef.current?.placeBloodRune(slotIndex) ?? false}
        onCloseModal={() => engineRef.current?.closePuzzleModal()}
      />
    </main>
  );
}
