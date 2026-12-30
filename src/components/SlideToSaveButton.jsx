import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Check, Loader2 } from 'lucide-react';

const TONES = {
  brown: {
    trackFill: 'from-[#6E5340] via-[#8C6D56] to-[#A6846B]',
    glow: 'shadow-[0_0_18px_rgba(140,109,86,0.35)]',
    accentText: 'text-[#6E5340]',
    doneFill: 'from-[#15803D] via-[#16A34A] to-[#22C55E]',
  },
  gold: {
    trackFill: 'from-[#7A5B24] via-[#B58938] to-[#D1A550]',
    glow: 'shadow-[0_0_18px_rgba(181,137,56,0.38)]',
    accentText: 'text-[#7A5B24]',
    doneFill: 'from-[#15803D] via-[#16A34A] to-[#22C55E]',
  },
  sage: {
    trackFill: 'from-[#3B5E4B] via-[#4F7A5E] to-[#659676]',
    glow: 'shadow-[0_0_18px_rgba(79,122,94,0.38)]',
    accentText: 'text-[#3B5E4B]',
    doneFill: 'from-[#15803D] via-[#16A34A] to-[#22C55E]',
  },
  rust: {
    trackFill: 'from-[#8F4338] via-[#B85C4F] to-[#CF7366]',
    glow: 'shadow-[0_0_18px_rgba(184,92,79,0.38)]',
    accentText: 'text-[#8F4338]',
    doneFill: 'from-[#15803D] via-[#16A34A] to-[#22C55E]',
  },
  emerald: {
    trackFill: 'from-[#047857] via-[#10B981] to-[#34D399]',
    glow: 'shadow-[0_0_18px_rgba(16,185,129,0.38)]',
    accentText: 'text-[#047857]',
    doneFill: 'from-[#15803D] via-[#16A34A] to-[#22C55E]',
  },
};

/**
 * Tombol konfirmasi dengan interaksi geser (slide-to-confirm) untuk mencegah
 * aksi simpan/bayar tidak sengaja, lengkap dengan animasi status loading & sukses.
 */
export default function SlideToSaveButton({
  label = 'Geser untuk menyimpan',
  loadingLabel = 'Menyimpan...',
  doneLabel = 'Success',
  disabled = false,
  loading = false,
  tone = 'brown',
  resetAfter = 1400,
  onConfirm,
  onAfterSuccess,
  className = '',
}) {
  const trackRef = useRef(null);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const maxOffsetRef = useRef(0);
  const resetTimerRef = useRef(null);

  const [offset, setOffset] = useState(0);
  const [maxOffset, setMaxOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  // phase: 'idle' | 'confirming' | 'done' | 'error'
  const [phase, setPhase] = useState('idle');

  const toneStyle = TONES[tone] || TONES.brown;
  const isConfirming = loading || phase === 'confirming';
  const isDone = phase === 'done' && !loading;
  const isError = phase === 'error';
  const locked = disabled || isConfirming || isDone;

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, []);

  // Menghitung jarak geser maksimum knob berdasarkan lebar container track
  const measure = () => {
    const track = trackRef.current;
    if (!track) return 0;
    const knobSize = 44;
    const padding = 8;
    const max = Math.max(0, track.clientWidth - knobSize - padding);
    maxOffsetRef.current = max;
    setMaxOffset(max);
    return max;
  };

  // Mengembalikan posisi tombol geser ke kondisi awal (idle)
  const resetToStart = () => {
    setPhase('idle');
    setOffset(0);
  };

  // Memulai gesture drag saat user menekan knob
  const handlePointerDown = (e) => {
    if (locked) return;
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);

    const max = measure();
    if (max <= 0) return;

    draggingRef.current = true;
    setIsDragging(true);
    setPhase('idle');
    startXRef.current = e.clientX - offset;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  // Memperbarui posisi knob selama jari/kursor digeser
  const handlePointerMove = (e) => {
    if (!draggingRef.current || locked) return;
    const max = maxOffsetRef.current || measure();
    const next = Math.max(0, Math.min(max, e.clientX - startXRef.current));
    setOffset(next);
  };

  // Menjalankan `onConfirm` bila geseran melewati ambang batas 80%, atau memantul kembali
  const finishDrag = async () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);

    const max = maxOffsetRef.current || measure();
    const threshold = max * 0.8;

    if (offset >= threshold && max > 0) {
      setOffset(max);
      setPhase('confirming');
      try {
        navigator.vibrate?.(15);
      } catch {
        // Abaikan jika browser tidak mendukung vibrate
      }

      try {
        const result = await onConfirm?.();
        // Jika handler mengembalikan false (mis. validasi form gagal), batal & pantul balik
        if (result === false) {
          setPhase('error');
          setOffset(0);
          resetTimerRef.current = setTimeout(() => {
            setPhase('idle');
          }, 550);
          return;
        }

        setPhase('done');
        try {
          navigator.vibrate?.([12, 40, 18]);
        } catch {
          // Abaikan jika browser tidak mendukung vibrate
        }

        if (onAfterSuccess) {
          resetTimerRef.current = setTimeout(() => {
            onAfterSuccess();
            resetToStart();
          }, 900);
        } else if (resetAfter !== null) {
          resetTimerRef.current = setTimeout(() => {
            resetToStart();
          }, resetAfter);
        }
      } catch {
        // Jika promise ditolak, getar & pantul kembali ke awal
        setPhase('error');
        setOffset(0);
        resetTimerRef.current = setTimeout(() => {
          setPhase('idle');
        }, 550);
      }
    } else {
      setOffset(0);
    }
  };

  const progress = maxOffset > 0 ? Math.min(1, offset / maxOffset) : 0;
  const displayProgress = isConfirming || isDone ? 1 : progress;
  const currentFill = isDone ? toneStyle.doneFill : toneStyle.trackFill;

  const activeText = isDone
    ? doneLabel
    : isConfirming
      ? loadingLabel
      : label;

  return (
    <div
      ref={trackRef}
      className={`relative h-[54px] w-full rounded-2xl bg-[#EFE7DF] border border-[#E2D5C8] p-1 select-none overflow-hidden touch-none ${
        disabled && !isConfirming && !isDone ? 'opacity-50' : ''
      } ${isError ? 'sts-shake' : ''} ${className}`}
    >
      <style>{`
        @keyframes sts-shimmer {
          0% { background-position: 200% center; }
          100% { background-position: -200% center; }
        }
        @keyframes sts-nudge {
          0%, 100% { opacity: 0.35; transform: translateX(0px); }
          50% { opacity: 1; transform: translateX(2.5px); }
        }
        @keyframes sts-pop {
          0% { transform: scale(0.6); opacity: 0; }
          70% { transform: scale(1.16); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        @keyframes sts-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-6px); }
          40% { transform: translateX(5px); }
          60% { transform: translateX(-3px); }
          80% { transform: translateX(2px); }
        }
        .sts-shimmer-text {
          background-image: linear-gradient(
            110deg,
            rgba(110,83,64,0.68) 28%,
            rgba(255,255,255,0.95) 50%,
            rgba(110,83,64,0.68) 72%
          );
          background-size: 220% auto;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation: sts-shimmer 2.8s linear infinite;
        }
        .sts-chevron-1 { animation: sts-nudge 1.4s ease-in-out infinite; }
        .sts-chevron-2 { animation: sts-nudge 1.4s ease-in-out 0.18s infinite; }
        .sts-pop { animation: sts-pop 0.32s cubic-bezier(0.34, 1.56, 0.64, 1) both; }
        .sts-shake { animation: sts-shake 0.42s ease-in-out; }
        @media (prefers-reduced-motion: reduce) {
          .sts-shimmer-text, .sts-chevron-1, .sts-chevron-2, .sts-pop, .sts-shake {
            animation: none !important;
          }
          .sts-shimmer-text {
            color: #6E5340;
            background: none;
          }
        }
      `}</style>

      {/* Track fill dengan transisi mulus mengikuti progres */}
      <div
        className={`absolute inset-y-1 left-1 rounded-xl bg-gradient-to-r ${currentFill} ${
          displayProgress > 0.12 ? toneStyle.glow : ''
        } ${
          isDragging
            ? 'transition-none'
            : 'transition-[width,background] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
        style={{
          width: `calc(${Math.round(displayProgress * 100)}% + 44px)`,
          maxWidth: 'calc(100% - 8px)',
        }}
      />

      {/* Label 3 tahap: idle (shimmer) → confirming → done (Success / Paid) */}
      <div className="relative z-10 h-full flex items-center justify-center pointer-events-none px-12">
        {isConfirming || isDone ? (
          <span
            key={phase}
            className="text-xs font-bold tracking-wide text-white truncate sts-pop"
          >
            {activeText}
          </span>
        ) : (
          <span
            className={`text-xs font-bold tracking-wide truncate transition-opacity duration-200 ${
              progress > 0.35 ? 'text-white' : 'sts-shimmer-text'
            }`}
            style={{
              opacity: progress > 0.35 ? 1 : Math.max(0.25, 1 - progress * 1.4),
            }}
          >
            {activeText}
          </span>
        )}
      </div>

      {/* Thumb / knob yang bisa digeser */}
      <button
        type="button"
        disabled={locked}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          transform: `translateX(${isConfirming || isDone ? maxOffset : offset}px) scale(${
            isDragging ? 1.04 : 1
          })`,
        }}
        className={`absolute top-1 left-1 z-20 w-11 h-[44px] rounded-xl bg-white ${
          isDone ? 'text-emerald-700' : toneStyle.accentText
        } shadow-md border border-[#EDE6DF] flex items-center justify-center cursor-grab active:cursor-grabbing ${
          isDragging
            ? 'transition-none'
            : 'transition-transform duration-350 ease-[cubic-bezier(0.34,1.56,0.64,1)]'
        }`}
        aria-label={activeText}
      >
        {isConfirming ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : isDone ? (
          <Check className="w-5 h-5 text-emerald-600 sts-pop" strokeWidth={2.75} />
        ) : (
          <span className="flex items-center -space-x-2.5">
            <ChevronRight className="w-4 h-4 sts-chevron-1" />
            <ChevronRight className="w-4 h-4 sts-chevron-2" />
          </span>
        )}
      </button>
    </div>
  );
}
