import React from 'react';

interface CutsceneOverlayProps {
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
    title: 'فصل اول · نفرین عمارت',
    caption:
      'سال‌ها پیش، این عمارت محل یک آیین تاریک و ممنوعه بود؛ شبی که ساکنانش ناپدید شدند و سایه‌ها از دیوارها بیرون خزیدند...',
  },
  {
    title: 'فصل دوم · بیداری در تاریکی',
    caption:
      'من اینجا از خواب بیدار شدم، اما حافظه‌ام پاک شده است و هیچ‌چیز از دیشب و دلیل حضورم در این مکان به یاد نمی‌آورم...',
  },
  {
    title: 'فصل سوم · چشمان در کمین',
    caption:
      'صدای قدم‌های سنگینی در راهروها می‌پیچد؛ سایه‌های خاموش میان طبقات پرسه می‌زنند و درِ اصلی با زنجیر مهر و موم شده است...',
  },
  {
    title: 'فصل چهارم · آیین سه شمع',
    caption:
      'تنها یک راه برای رهایی وجود دارد: کشف راز سه طبقه، یافتن سه شمع مقدس، و شکستن طلسم پیش از آنکه تاریکی مرا ببلعد!',
  },
];

const PANEL_DURATION = 7.5; // 4 * 7.5s = 30s total

function renderComicArtwork(panelIndex: number) {
  switch (panelIndex) {
    case 0:
      // Panel 1: Cursed Mansion Silhouette under Storm Lightning
      return (
        <svg viewBox="0 0 640 320" className="w-full h-full">
          <defs>
            <radialGradient id="sepiaSky" cx="50%" cy="30%" r="75%">
              <stop offset="0%" stopColor="#d6c4a4" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#0a0907" stopOpacity="1" />
            </radialGradient>
          </defs>
          <rect width="640" height="320" fill="url(#sepiaSky)" />
          {/* Moon & Lightning */}
          <circle cx="490" cy="76" r="36" fill="#dfd2b8" opacity="0.22" />
          <polyline
            points="155,0 132,72 162,84 128,165"
            fill="none"
            stroke="#f5e6cc"
            strokeWidth="3.5"
            opacity="0.75"
          />
          {/* Mansion Silhouette */}
          <path
            d="M140,290 L140,155 L205,110 L265,155 L265,92 L320,48 L375,92 L375,155 L435,110 L500,155 L500,290 Z"
            fill="#14110e"
            stroke="#8f7d60"
            strokeWidth="2"
          />
          {/* Lit Crimson Ritual Window */}
          <rect x="308" y="112" width="24" height="38" rx="12" fill="#e5d4b3" opacity="0.75" />
          <rect x="196" y="185" width="18" height="28" fill="#cbb796" opacity="0.25" />
          <rect x="426" y="185" width="18" height="28" fill="#cbb796" opacity="0.25" />
          {/* Gnarled Dead Trees */}
          <path d="M55,310 Q75,220 45,140 M60,210 L105,175" stroke="#0d0b09" strokeWidth="7" fill="none" />
          <path d="M585,310 Q560,210 595,130 M575,205 L530,170" stroke="#0d0b09" strokeWidth="7" fill="none" />
        </svg>
      );
    case 1:
      // Panel 2: Protagonist Silhouette Waking Up with Fractured Memory
      return (
        <svg viewBox="0 0 640 320" className="w-full h-full">
          <rect width="640" height="320" fill="#0d0b09" />
          {/* Fractured comic cracks across dark background */}
          <g stroke="#a89474" strokeWidth="1.5" opacity="0.45">
            <line x1="320" y1="120" x2="110" y2="20" />
            <line x1="320" y1="120" x2="540" y2="35" />
            <line x1="320" y1="120" x2="80" y2="230" />
            <line x1="320" y1="120" x2="570" y2="245" />
          </g>
          {/* Faint Spotlight Circle on Foyer Floor */}
          <ellipse cx="320" cy="272" rx="170" ry="26" fill="#d8c6a6" opacity="0.18" />
          {/* Silhouette of Young Boy Looking Around */}
          <circle cx="320" cy="128" r="24" fill="#1d1914" stroke="#cbb796" strokeWidth="2" />
          <path
            d="M286,268 L292,162 Q320,148 348,162 L354,268 Z"
            fill="#16130f"
            stroke="#cbb796"
            strokeWidth="2"
          />
          {/* Questioning Fractured Halo */}
          <circle
            cx="320"
            cy="128"
            r="52"
            fill="none"
            stroke="#e4d3b3"
            strokeWidth="1.5"
            strokeDasharray="8 6"
            opacity="0.5"
          />
        </svg>
      );
    case 2:
      // Panel 3: Shadow Monster Stalking Hallway & Chained Door
      return (
        <svg viewBox="0 0 640 320" className="w-full h-full">
          <rect width="640" height="320" fill="#090807" />
          {/* Perspective Corridor Walls */}
          <polygon points="0,0 200,70 200,250 0,320" fill="#171410" stroke="#5c4e3b" strokeWidth="1.5" />
          <polygon points="640,0 440,70 440,250 640,320" fill="#171410" stroke="#5c4e3b" strokeWidth="1.5" />
          {/* Chained Door at Back */}
          <rect x="260" y="95" width="120" height="155" fill="#110e0b" stroke="#968163" strokeWidth="2" />
          <line x1="260" y1="135" x2="380" y2="195" stroke="#cbb796" strokeWidth="4" />
          <line x1="380" y1="135" x2="260" y2="195" stroke="#cbb796" strokeWidth="4" />
          {/* Looming Shadow Wraith Foreground */}
          <path
            d="M240,310 Q220,180 285,120 Q320,90 355,120 Q420,180 400,310 Z"
            fill="#050404"
            stroke="#73634d"
            strokeWidth="1.5"
          />
          <ellipse cx="302" cy="148" rx="7" ry="4" fill="#f3e3c6" />
          <ellipse cx="338" cy="148" rx="7" ry="4" fill="#f3e3c6" />
        </svg>
      );
    case 3:
    default:
      // Panel 4: Three Ritual Candles & Escape Archway
      return (
        <svg viewBox="0 0 640 320" className="w-full h-full">
          <rect width="640" height="320" fill="#0b0908" />
          {/* Stone Archway */}
          <path
            d="M210,300 L210,130 A110,110 0 0,1 430,130 L430,300"
            fill="none"
            stroke="#9f8b6c"
            strokeWidth="4"
          />
          <ellipse cx="320" cy="175" rx="78" ry="102" fill="#d9c6a3" opacity="0.1" />
          {/* Three Lit Ritual Candles on Altars */}
          {[200, 320, 440].map((cx, i) => (
            <g key={i}>
              <rect x={cx - 18} y="242" width="36" height="58" fill="#1d1813" stroke="#7d6b52" strokeWidth="1.5" />
              <rect x={cx - 7} y="205" width="14" height="37" fill="#ded2bc" />
              <ellipse cx={cx} cy="195" rx="6" ry="11" fill="#f7e6c4" />
              <circle cx={cx} cy="195" r="24" fill="#f7e6c4" opacity="0.18" />
            </g>
          ))}
        </svg>
      );
  }
}

export const CutsceneOverlay: React.FC<CutsceneOverlayProps> = ({
  elapsed,
  fadingOut,
  onSkip,
}) => {
  const clampedElapsed = Math.max(0, Math.min(29.99, elapsed));
  const panelIndex = Math.min(PANELS.length - 1, Math.floor(clampedElapsed / PANEL_DURATION));
  const localTime = clampedElapsed - panelIndex * PANEL_DURATION;

  // Smooth fade-in (0 -> 0.8s) and fade-out (6.7s -> 7.5s) per slide
  let panelOpacity = 1;
  if (localTime < 0.8) {
    panelOpacity = localTime / 0.8;
  } else if (localTime > PANEL_DURATION - 0.8) {
    panelOpacity = Math.max(0, (PANEL_DURATION - localTime) / 0.8);
  }
  if (fadingOut) {
    panelOpacity = 0;
  }

  const currentPanel = PANELS[panelIndex];
  const progressPct = Math.min(100, (clampedElapsed / 30) * 100);

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 bg-[#050403] flex flex-col items-center justify-center p-4 sm:p-8 select-none">
      {/* Comic-Book Panel Container */}
      <div
        style={{ opacity: panelOpacity }}
        className="max-w-3xl w-full transition-opacity duration-300"
      >
        <div className="bg-[#0e0c09] border-4 border-[#c7b391]/70 shadow-2xl overflow-hidden">
          {/* Comic Top Header Strip */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#16120d] border-b-2 border-[#c7b391]/40 text-xs text-[#d9c7a6]">
            <span className="font-bold">{currentPanel.title}</span>
            <span className="tabular-nums">
              {panelIndex + 1} / {PANELS.length}
            </span>
          </div>

          {/* Sepia / B&W Illustrated Comic Frame */}
          <div className="relative aspect-[2/1] w-full bg-[#090806] border-b-2 border-[#c7b391]/40 overflow-hidden">
            {renderComicArtwork(panelIndex)}
            {/* Subtle comic ink vignette */}
            <div className="pointer-events-none absolute inset-0 shadow-[inset_0_0_65px_rgba(0,0,0,0.85)]" />
          </div>

          {/* Rich Persian Narrative Caption Box */}
          <div className="p-5 sm:p-7 bg-[#120f0b]">
            <p className="text-base sm:text-xl text-[#efe4cf] leading-loose font-medium text-center">
              {currentPanel.caption}
            </p>
          </div>
        </div>

        {/* 30-second Cutscene Timeline Progress */}
        <div className="mt-4 w-full h-1 bg-zinc-900 rounded-full overflow-hidden">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-[#cbb796] transition-[width] duration-150"
          />
        </div>
      </div>

      {/* Bottom Corner Skip Button */}
      <div className="fixed bottom-5 left-5 sm:bottom-7 sm:left-7">
        <button
          type="button"
          onClick={onSkip}
          className="min-h-[44px] px-5 py-2.5 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
        >
          رد کردن (Skip)
        </button>
      </div>
    </div>
  );
};
