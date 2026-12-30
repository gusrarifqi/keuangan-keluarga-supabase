import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Overlay loading layar penuh dengan progress bar halus selama sinkronisasi data.
 */
export default function LoadingOverlay({
  open,
  label = 'Memproses...',
  sublabel = 'Mohon tunggu sebentar',
}) {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let rafId;
    let finishTimer;
    let hideTimer;

    if (open) {
      setVisible(true);
      setProgress(0);

      // Beri 1 frame agar browser merender 0% dulu, lalu jalan ke 88%
      rafId = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setProgress(88);
        });
      });
    } else if (visible) {
      // Selesaikan bar ke 100% sebelum overlay memudar keluar
      setProgress(100);
      finishTimer = setTimeout(() => {
        setVisible(false);
      }, 220);
      hideTimer = setTimeout(() => {
        setProgress(0);
      }, 450);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(finishTimer);
      clearTimeout(hideTimer);
    };
  }, [open, visible]);

  const isShown = open || visible;

  return (
    <div
      aria-live="polite"
      aria-busy={open}
      className={`fixed inset-0 z-[70] flex items-center justify-center p-4 transition-opacity duration-200 ${
        isShown
          ? 'opacity-100 pointer-events-auto bg-black/35 backdrop-blur-[2px]'
          : 'opacity-0 pointer-events-none bg-black/0'
      }`}
    >
      <div
        className={`w-full max-w-[260px] bg-white border border-[#EDE6DF] rounded-3xl px-5 py-6 flex flex-col items-center text-center shadow-xl transition-all duration-200 ${
          isShown ? 'scale-100 translate-y-0' : 'scale-95 translate-y-2'
        }`}
      >
        <div className="w-12 h-12 rounded-2xl bg-[#F3ECE5] flex items-center justify-center mb-3">
          <Loader2 className="w-6 h-6 text-[#8C6D56] animate-spin" />
        </div>

        <div className="text-sm font-bold text-[#3D3129]">{label}</div>
        {sublabel && (
          <div className="text-[11px] text-[#8A7E75] mt-1">{sublabel}</div>
        )}

        <div className="w-full h-1.5 bg-[#F3ECE6] rounded-full overflow-hidden mt-4">
          <div
            className="h-full bg-[#8C6D56] rounded-full"
            style={{
              width: `${progress}%`,
              transition:
                progress === 0
                  ? 'none'
                  : progress === 100
                    ? 'width 200ms ease-out'
                    : 'width 2200ms cubic-bezier(0.12, 0.8, 0.25, 1)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
