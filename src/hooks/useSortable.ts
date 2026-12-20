"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from "react";
import { reorder, targetIndex } from "@/lib/dragDrop";

export interface SortableOptions<T> {
  items: T[];
  getKey: (item: T) => string;
  onReorder: (items: T[], from: number, to: number) => void;
  /** Name read out in announcements. */
  getLabel?: (item: T) => string;
  axis?: "x" | "y";
  /** Pixels the mouse must move before a press becomes a drag. Defaults to 5. */
  threshold?: number;
  /** Touch press length (ms) before dragging starts, so a swipe still scrolls. Defaults to 200. */
  touchDelay?: number;
}

interface DragState {
  from: number;
  over: number;
  mode: "pointer" | "keyboard";
}

/**
 * Reorderable lists with mouse, touch and keyboard.
 *
 * - Mouse: press and move past `threshold` to drag; release to drop.
 * - Touch: press and hold for `touchDelay`, then move; a quick swipe scrolls.
 * - Keyboard (on the handle): Space or Enter picks up, arrows move, Space or
 *   Enter drops, Escape cancels. Each step is announced for screen readers.
 */
export function useSortable<T>({
  items,
  getKey,
  onReorder,
  getLabel = getKey,
  axis = "y",
  threshold = 5,
  touchDelay = 200,
}: SortableOptions<T>) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const nodes = useRef(new Map<string, HTMLElement>());
  const press = useRef<{ index: number; x: number; y: number; active: boolean; touch: boolean; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  dragRef.current = drag;

  const boxes = useCallback(() => items.map((item) => nodes.current.get(getKey(item))?.getBoundingClientRect() ?? { top: 0, left: 0, width: 0, height: 0 }), [items, getKey]);

  const finish = useCallback(
    (commit: boolean) => {
      const current = dragRef.current;
      setDrag(null);
      if (!current) return;
      const label = getLabel(items[current.from]);
      if (commit && current.over !== current.from) {
        onReorder(reorder(items, current.from, current.over), current.from, current.over);
        setAnnouncement(`${label} dropped at position ${current.over + 1} of ${items.length}.`);
      } else {
        setAnnouncement(commit ? `${label} dropped in its original position.` : `Reordering cancelled. ${label} returned to position ${current.from + 1}.`);
      }
    },
    [getLabel, items, onReorder],
  );

  // Pointer tracking lives on window so a drag continues outside the item.
  useEffect(() => {
    const move = (x: number, y: number, e?: Event) => {
      const p = press.current;
      if (!p) return;
      const distance = Math.hypot(x - p.x, y - p.y);
      if (!p.active) {
        if (p.touch) {
          // Moving before the long press completes is a scroll, not a drag.
          if (distance > threshold) {
            clearTimeout(p.timer);
            press.current = null;
          }
          return;
        }
        if (distance < threshold) return;
        p.active = true;
        setDrag({ from: p.index, over: p.index, mode: "pointer" });
        setAnnouncement(`Dragging ${getLabel(items[p.index])}.`);
      }
      if (p.touch) e?.preventDefault(); // stop the page scrolling under an active drag
      const over = targetIndex(boxes(), p.index, axis === "y" ? y : x, axis);
      setDrag((d) => (d && d.over !== over ? { ...d, over } : d));
    };
    const end = () => {
      const p = press.current;
      press.current = null;
      if (p?.timer) clearTimeout(p.timer);
      if (p?.active) finish(true);
    };
    const onMouseMove = (e: globalThis.MouseEvent) => move(e.clientX, e.clientY);
    const onTouchMove = (e: globalThis.TouchEvent) => e.touches[0] && move(e.touches[0].clientX, e.touches[0].clientY, e);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", end);
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", end);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", end);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, [axis, boxes, finish, getLabel, items, threshold]);

  const startPress = (index: number, x: number, y: number, touch: boolean) => {
    if (dragRef.current?.mode === "keyboard") return;
    press.current = { index, x, y, active: false, touch };
    if (touch) {
      press.current.timer = setTimeout(() => {
        if (!press.current) return;
        press.current.active = true;
        setDrag({ from: index, over: index, mode: "pointer" });
        setAnnouncement(`Dragging ${getLabel(items[index])}.`);
      }, touchDelay);
    }
  };

  const onHandleKeyDown = (index: number) => (e: KeyboardEvent) => {
    const d = dragRef.current;
    const prev = axis === "y" ? "ArrowUp" : "ArrowLeft";
    const next = axis === "y" ? "ArrowDown" : "ArrowRight";
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!d) {
        setDrag({ from: index, over: index, mode: "keyboard" });
        setAnnouncement(`Picked up ${getLabel(items[index])}, position ${index + 1} of ${items.length}. Use the arrow keys to move, Space to drop, Escape to cancel.`);
      } else finish(true);
    } else if (d && (e.key === prev || e.key === next)) {
      e.preventDefault();
      const over = Math.max(0, Math.min(items.length - 1, d.over + (e.key === next ? 1 : -1)));
      setDrag({ ...d, over });
      setAnnouncement(`${getLabel(items[d.from])}, position ${over + 1} of ${items.length}.`);
    } else if (d && e.key === "Escape") {
      e.preventDefault();
      finish(false);
    }
  };

  const getItemProps = (item: T, index: number) => ({
    ref: (el: HTMLElement | null) => {
      if (el) nodes.current.set(getKey(item), el);
      else nodes.current.delete(getKey(item));
    },
    "data-dragging": drag?.from === index || undefined,
    "data-drop-target": (drag && drag.from !== index && drag.over === index) || undefined,
  });

  const getHandleProps = (item: T, index: number) => ({
    role: "button" as const,
    tabIndex: 0,
    "aria-label": `Reorder ${getLabel(item)}`,
    "aria-pressed": drag?.from === index,
    onMouseDown: (e: MouseEvent) => {
      if (e.button !== 0) return;
      e.preventDefault(); // no text selection while dragging
      startPress(index, e.clientX, e.clientY, false);
    },
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) startPress(index, t.clientX, t.clientY, true);
    },
    onKeyDown: onHandleKeyDown(index),
    style: { touchAction: drag ? "none" : "manipulation", cursor: drag ? "grabbing" : "grab" },
  });

  /** Items in the order they would land if dropped now, for a live preview. */
  const preview = drag ? reorder(items, drag.from, drag.over) : items;

  return { drag, preview, announcement, getItemProps, getHandleProps };
}
