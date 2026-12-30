import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

const THRESHOLD = 64;
const MAX_PULL = 92;

/**
 * Pembungkus gesture tarik-untuk-muat-ulang (pull-to-refresh) ala mobile native.
 */
export default function PullToRefresh({
  onRefresh,
  disabled = false,
  children,
}) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef(0);
  const pullingRef = useRef(false);
  const distanceRef = useRef(0);
  const refreshingRef = useRef(false);

  useEffect(() => {
    const getScrollTop = () =>
      window.scrollY ||
      document.documentElement.scrollTop ||
      document.body.scrollTop ||
      0;

    const handleTouchStart = (e) => {
      if (disabled || refreshingRef.current) return;
      if (e.touches.length !== 1) return;
      if (getScrollTop() > 0) return;

      startYRef.current = e.touches[0].clientY;
      pullingRef.current = true;
    };

    const handleTouchMove = (e) => {
      if (!pullingRef.current || disabled || refreshingRef.current) return;

      const currentY = e.touches[0].clientY;
      const rawDelta = currentY - startYRef.current;

      if (rawDelta <= 0 || getScrollTop() > 0) {
        if (distanceRef.current !== 0) {
          distanceRef.current = 0;
          setPullDistance(0);
        }
        return;
      }

      // Redam tarik berlebih agar terasa natural seperti native iOS
      const damped = Math.min(rawDelta * 0.45, MAX_PULL);
      distanceRef.current = damped;
      setPullDistance(damped);

      if (damped > 6 && e.cancelable) {
        e.preventDefault();
      }
    };

    const finishPull = async () => {
      if (!pullingRef.current) return;
      pullingRef.current = false;

      const pulled = distanceRef.current;
      if (pulled >= THRESHOLD && !disabled && !refreshingRef.current && onRefresh) {
        refreshingRef.current = true;
        setRefreshing(true);
        setPullDistance(52);
        distanceRef.current = 52;
        try {
          await onRefresh();
        } finally {
          refreshingRef.current = false;
          setRefreshing(false);
          distanceRef.current = 0;
          setPullDistance(0);
        }
      } else {
        distanceRef.current = 0;
        setPullDistance(0);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', finishPull, { passive: true });
    window.addEventListener('touchcancel', finishPull, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', finishPull);
      window.removeEventListener('touchcancel', finishPull);
    };
  }, [disabled, onRefresh]);

  const progress = Math.min(pullDistance / THRESHOLD, 1);
  const ready = pullDistance >= THRESHOLD;

  return (
    <div className="relative">
      {/* Indikator pull-to-refresh */}
      <div
        className="pointer-events-none flex items-center justify-center overflow-hidden transition-[height,opacity] duration-200"
        style={{
          height: `${pullDistance}px`,
          opacity: refreshing ? 1 : Math.min(progress * 1.15, 1),
          transitionProperty:
            pullingRef.current && !refreshing ? 'none' : 'height, opacity',
        }}
        aria-live="polite"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#EDE6DF] shadow-xs text-[11px] font-semibold text-[#735844]">
          <RefreshCw
            className={`w-3.5 h-3.5 text-[#8C6D56] ${refreshing ? 'animate-spin' : ''}`}
            style={
              !refreshing
                ? { transform: `rotate(${Math.round(progress * 270)}deg)` }
                : undefined
            }
          />
          <span>
            {refreshing
              ? 'Memuat ulang...'
              : ready
                ? 'Lepas untuk muat ulang'
                : 'Tarik untuk muat ulang'}
          </span>
        </div>
      </div>

      {children}
    </div>
  );
}
