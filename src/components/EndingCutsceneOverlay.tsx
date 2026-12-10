import React from 'react';

interface EndingCutsceneOverlayProps {
  elapsed: number;
  fadingOut: boolean;
  onSkip: () => void;
}

interface ComicPanelData {
  title: string;
  caption: string;
}

const PANELS: ComicPanelData[] = [
  {
    title: 'صحنه پایانی ۱ · سپیده‌دم آزادی',
    caption:
      'سرانجام از دروازه‌های آهنین عمارت گریختم؛ نخستین پرتوهای خورشید پشت درختان کاج بالا می‌آمد...',
  },
  {
    title: 'صحنه پایانی ۲ · سایه تردید',
    caption: 'من فرار کردم، اما آیا این عمارت هرگز مرا رها خواهد کرد؟',
  },
  {
    title: 'صحنه پایانی ۳ · نگاهِ پشت پنجره',
    caption:
      'از دور برگشتم و نگاه کردم... شبح سیاه‌پوش در پنجره طبقه بالا ایستاده بود و بی‌حرکت مرا تماشا می‌کرد.',
  },
  {
    title: 'صحنه پایانی ۴ · ناپدید در مه',
    caption:
      'عمارت آرام‌آرام در مه غلیظ ناپدید شد... اما زمزمه‌اش هنوز در باد باقی است. پایان...',
  },
];

const PANEL_DURATION = 5; // 4 * 5s = 20s total
const TOTAL_DURATION = PANELS.length * PANEL_DURATION;

function renderEndingComicArtwork(panelIndex: number) {
  switch (panelIndex) {
    case 0:
      // Panel 1: Player escaping the mansion gates as the sun rises
      return (
        <svg viewBox="0 0 640 320" className="w-full h-full">
          <defs>
            <radialGradient id="dawnGlow" cx="76%" cy="56%" r="55%">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.55" />
              <stop offset="45%" stopColor="#7f1d1d" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#07080c" stopOpacity="1" />
            </radialGradient>
          </defs>
          <rect width="640" height="320" fill="url(#dawnGlow)" />
          {/* Rising Sun */}
          <circle cx="490" cy="182" r="56" fill="#fbbf24" opacity="0.38" />
          <circle cx="490" cy="182" r="34" fill="#fde68a" opacity="0.55" />
          {/* Distant Pine Ridge */}
          <polygon
            points="0,245 45,190 85,230 135,175 185,235 235,195 290,245 640,245 640,320 0,320"
            fill="#0b0c11"
          />
          {/* Open Wrought-Iron Mansion Gates */}
          <g stroke="#9ca3af" strokeWidth="3" fill="none" opacity="0.8">
            <rect x="115" y="108" width="16" height="158" fill="#18181b" stroke="#52525b" />
            <rect x="330" y="108" width="16" height="158" fill="#18181b" stroke="#52525b" />
            {/* Swung-open left & right gate wings */}
            <polygon points="131,126 65,146 65,260 131,260" fill="#111318" stroke="#71717a" strokeWidth="2" />
            <polygon points="330,126 392,146 392,260 330,260" fill="#111318" stroke="#71717a" strokeWidth="2" />
            <line x1="88" y1="139" x2="88" y2="260" strokeWidth="1.5" />
            <line x1="110" y1="133" x2="110" y2="260" strokeWidth="1.5" />
            <line x1="352" y1="133" x2="352" y2="260" strokeWidth="1.5" />
            <line x1="373" y1="139" x2="373" y2="260" strokeWidth="1.5" />
          </g>
          {/* Running Player Silhouette Escaping Right */}
          <g transform="translate(385, 165)">
            <circle cx="24" cy="14" r="13" fill="#090a0f" stroke="#fde68a" strokeWidth="1.5" />
            <path d="M18,27 L36,27 L44,64 L20,68 Z" fill="#0d0f17" stroke="#e4d3b3" strokeWidth="1.2" />
            {/* Running legs */}
            <path d="M22,66 L4,96 L13,100 L28,72" fill="#090a0f" stroke="#d4d4d8" strokeWidth="1.2" />
            <path d="M35,65 L58,92 L49,97 L29,70" fill="#090a0f" stroke="#d4d4d8" strokeWidth="1.2" />
          </g>
          {/* Road Ground */}
          <rect x="0" y="264" width="640" height="56" fill="#08090d" />
        </svg>
      );
    case 1:
      // Panel 2: Close-up of the player's scared face, looking back
      return (
        <svg viewBox="0 0 640 320" className="w-full h-full">
          <defs>
            <radialGradient id="scaredFaceGlow" cx="38%" cy="48%" r="65%">
              <stop offset="0%" stopColor="#991b1b" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#05060a" stopOpacity="1" />
            </radialGradient>
          </defs>
          <rect width="640" height="320" fill="url(#scaredFaceGlow)" />
          {/* Dramatic Speed / Tension Lines */}
          <g stroke="#71717a" strokeWidth="1" opacity="0.32">
            <line x1="0" y1="35" x2="170" y2="95" />
            <line x1="0" y1="160" x2="155" y2="160" />
            <line x1="0" y1="280" x2="175" y2="225" />
            <line x1="640" y1="45" x2="470" y2="105" />
            <line x1="640" y1="265" x2="480" y2="215" />
          </g>
          {/* Close-up Shoulder & Turned Head */}
          <path
            d="M170,320 Q195,245 270,228 L395,228 Q455,248 475,320 Z"
            fill="#14161f"
            stroke="#52525b"
            strokeWidth="2"
          />
          {/* Face Turning Back Over Shoulder */}
          <path
            d="M245,148 Q248,68 328,66 Q405,68 412,148 Q408,218 334,232 Q256,222 245,148 Z"
            fill="#d6c2a8"
            stroke="#27272a"
            strokeWidth="2.5"
          />
          {/* Heavy Shadow Across Half Face */}
          <path
            d="M328,66 Q405,68 412,148 Q408,218 334,232 Q355,155 328,66 Z"
            fill="#18181b"
            opacity="0.72"
          />
          {/* Messy Dark Hair */}
          <path
            d="M236,138 Q228,60 326,48 Q418,52 422,135 Q396,86 346,94 Q306,82 268,104 Z"
            fill="#0b0c10"
          />
          {/* Wide Terrified Eyes Looking Sideways */}
          <ellipse cx="292" cy="144" rx="18" ry="11" fill="#fafafa" stroke="#18181b" strokeWidth="2" />
          <circle cx="286" cy="144" r="5" fill="#09090b" />
          <circle cx="284" cy="142" r="1.8" fill="#ffffff" />

          <ellipse cx="358" cy="144" rx="16" ry="10" fill="#e4e4e7" stroke="#18181b" strokeWidth="2" />
          <circle cx="352" cy="144" r="4.5" fill="#09090b" />
          {/* Sweat Drop */}
          <path d="M262,165 Q257,178 262,184 Q267,178 262,165 Z" fill="#93c5fd" opacity="0.85" />
          {/* Tense Parted Mouth */}
          <path d="M302,195 Q325,186 348,196" fill="none" stroke="#18181b" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 2:
      // Panel 3: The Ghost appearing at the mansion window, watching
      return (
        <svg viewBox="0 0 640 320" className="w-full h-full">
          <defs>
            <radialGradient id="windowShadow" cx="50%" cy="48%" r="65%">
              <stop offset="0%" stopColor="#1e1b2e" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#040407" stopOpacity="1" />
            </radialGradient>
          </defs>
          <rect width="640" height="320" fill="#07080d" />
          {/* Mansion Exterior Stone Wall */}
          <rect x="0" y="0" width="640" height="320" fill="#0c0d13" />
          {/* Tall Gothic Arched Window */}
          <path
            d="M220,300 L220,120 A100,100 0 0,1 420,120 L420,300 Z"
            fill="url(#windowShadow)"
            stroke="#52525b"
            strokeWidth="6"
          />
          {/* Hooded Ghost Watching Silently Inside Window */}
          <path
            d="M258,295 Q254,175 288,118 Q320,76 352,118 Q386,175 382,295 Z"
            fill="#030305"
            stroke="#3f3f46"
            strokeWidth="1.5"
          />
          {/* Deep Hood Cowl */}
          <path
            d="M286,136 Q320,88 354,136 Q344,182 320,188 Q296,182 286,136 Z"
            fill="#000000"
          />
          {/* Piercing Glowing Crimson Ghost Eyes */}
          <ellipse cx="306" cy="144" rx="7" ry="4" fill="#ef4444" />
          <ellipse cx="334" cy="144" rx="7" ry="4" fill="#ef4444" />
          <circle cx="306" cy="144" r="14" fill="#dc2626" opacity="0.28" />
          <circle cx="334" cy="144" r="14" fill="#dc2626" opacity="0.28" />
          {/* Outstretched Claw Touching Window Glass */}
          <path d="M352,202 L386,176 L396,164 M386,176 L400,174 M386,176 L396,184" stroke="#27272a" strokeWidth="3.5" fill="none" />
          {/* Window Mullions / Crossbars */}
          <line x1="320" y1="20" x2="320" y2="300" stroke="#27272a" strokeWidth="4" />
          <line x1="220" y1="196" x2="420" y2="196" stroke="#27272a" strokeWidth="4" />
          {/* Tattered Curtains */}
          <path d="M220,120 Q258,180 230,300 L220,300 Z" fill="#181214" opacity="0.9" />
          <path d="M420,120 Q382,180 410,300 L420,300 Z" fill="#181214" opacity="0.9" />
        </svg>
      );
    case 3:
    default:
      // Panel 4: The mansion fading into fog, with the text "پایان..."
      return (
        <svg viewBox="0 0 640 320" className="w-full h-full">
          <defs>
            <linearGradient id="fogVeil" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#090b10" stopOpacity="0.25" />
              <stop offset="55%" stopColor="#1e222b" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#07080c" stopOpacity="0.98" />
            </linearGradient>
          </defs>
          <rect width="640" height="320" fill="#07080c" />
          {/* Ghostly Fading Mansion Outline */}
          <path
            d="M170,255 L170,155 L220,122 L270,155 L270,104 L320,64 L370,104 L370,155 L420,122 L470,155 L470,255 Z"
            fill="#11131a"
            stroke="#52525b"
            strokeWidth="1.5"
            opacity="0.35"
          />
          <rect x="313" y="118" width="14" height="22" rx="7" fill="#dc2626" opacity="0.25" />
          {/* Layered Swirling Fog Clouds */}
          <ellipse cx="180" cy="225" rx="220" ry="52" fill="#9ca3af" opacity="0.14" />
          <ellipse cx="440" cy="210" rx="240" ry="58" fill="#cbd5e1" opacity="0.16" />
          <ellipse cx="320" cy="260" rx="310" ry="62" fill="#94a3b8" opacity="0.18" />
          <rect width="640" height="320" fill="url(#fogVeil)" />
          {/* Dramatic Persian Ending Title inside Artwork */}
          <text
            x="320"
            y="168"
            textAnchor="middle"
            fill="#f4f4f5"
            fontSize="44"
            fontWeight="800"
            letterSpacing="1"
            opacity="0.92"
          >
            پایان...
          </text>
        </svg>
      );
  }
}

export const EndingCutsceneOverlay: React.FC<EndingCutsceneOverlayProps> = ({
  elapsed,
  fadingOut,
  onSkip,
}) => {
  const clampedElapsed = Math.max(0, Math.min(TOTAL_DURATION - 0.01, elapsed));
  const panelIndex = Math.min(PANELS.length - 1, Math.floor(clampedElapsed / PANEL_DURATION));
  const localTime = clampedElapsed - panelIndex * PANEL_DURATION;

  let panelOpacity = 1;
  if (localTime < 0.65) {
    panelOpacity = localTime / 0.65;
  } else if (localTime > PANEL_DURATION - 0.65) {
    panelOpacity = Math.max(0, (PANEL_DURATION - localTime) / 0.65);
  }
  if (fadingOut) {
    panelOpacity = 0;
  }

  const currentPanel = PANELS[panelIndex];
  const progressPct = Math.min(100, (clampedElapsed / TOTAL_DURATION) * 100);

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 bg-[#040407] flex flex-col items-center justify-center p-4 sm:p-8 select-none">
      <div
        style={{ opacity: panelOpacity }}
        className="max-w-3xl w-full transition-opacity duration-300"
      >
        <div className="bg-[#0b0c12] border-4 border-[#9a8668]/70 shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#12131b] border-b-2 border-[#9a8668]/40 text-xs text-[#d9c7a6]">
            <span className="font-bold">{currentPanel.title}</span>
            <span className="tabular-nums">
              {panelIndex + 1} / {PANELS.length}
            </span>
          </div>

          <div className="relative aspect-[2/1] w-full bg-[#07080c] border-b-2 border-[#9a8668]/40 overflow-hidden">
            {renderEndingComicArtwork(panelIndex)}
            <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_70px_rgba(0,0,0,0.88)]" />
          </div>

          <div className="p-5 sm:p-7 bg-[#0d0e14]">
            <p className="text-base sm:text-xl text-[#efe4cf] leading-loose font-medium text-center">
              {currentPanel.caption}
            </p>
          </div>
        </div>

        <div className="mt-4 w-full h-1 bg-zinc-900 rounded-full overflow-hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-[#cbb796] transition-[width] duration-150"
          />
        </div>
      </div>

      <div className="fixed bottom-5 left-5 sm:bottom-7 sm:left-7">
        <button
          type="button"
          onClick={onSkip}
          className="min-h-[44px] px-5 py-2.5 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
        >
          رد کردن
        </button>
      </div>
    </div>
  );
};
