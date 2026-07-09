import { useRef, useCallback } from 'react';

interface Options {
  onTap?: () => void;       // fires on mouse left-click
  onTouchTap?: () => void;  // fires on touch/pen tap (use for zoom-to-inspect)
  tapSlopPx?: number;
}

export function useTouchGesture({ onTap, onTouchTap, tapSlopPx = 12 }: Options) {
  const s = useRef<{ startX: number; startY: number; moved: boolean; pointerType: string } | null>(null);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    s.current = { startX: e.clientX, startY: e.clientY, moved: false, pointerType: e.pointerType };
  }, []);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!s.current) return;
    const dx = Math.abs(e.clientX - s.current.startX);
    const dy = Math.abs(e.clientY - s.current.startY);
    if (dx > tapSlopPx || dy > tapSlopPx) s.current.moved = true;
  }, [tapSlopPx]);

  const onPointerUp = useCallback(() => {
    if (!s.current) return;
    const { moved, pointerType } = s.current;
    s.current = null;
    if (moved) return;
    if (pointerType === 'mouse') onTap?.();
    else onTouchTap?.();
  }, [onTap, onTouchTap]);

  const onPointerCancel = useCallback(() => { s.current = null; }, []);

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel };
}
