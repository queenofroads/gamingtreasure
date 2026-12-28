/** Follows one finger or the mouse from a press on a card to its release. No game rules here. */

/** Pixels a press may wander and still be a tap. */
const THRESHOLD = 6;

export interface Offset {
  x: number;
  y: number;
}

interface Handlers {
  /** The press became a drag. Returns the piles the cards may be dropped on. */
  onLift: () => HTMLElement[];
  /**
   * Always called once. `lifted` is false for a press that never became a drag, and
   * `held` is true when the drag was called off with the finger or button still down.
   */
  onEnd: (result: {
    lifted: boolean;
    held: boolean;
    pile: HTMLElement | null;
    offset: Offset;
  }) => void;
}

export interface Drag {
  readonly lifted: boolean;
  cancel: () => void;
}

/** The pile that the card covers most, so a sloppy drop still counts. */
function nearest(card: DOMRect, piles: HTMLElement[]): HTMLElement | null {
  const slack = card.width * 0.2;
  let best: HTMLElement | null = null;
  let most = 0;
  for (const pile of piles) {
    const r = pile.getBoundingClientRect();
    const width = Math.min(card.right, r.right + slack) - Math.max(card.left, r.left - slack);
    const height = Math.min(card.bottom, r.bottom + slack) - Math.max(card.top, r.top - slack);
    const covered = Math.max(0, width) * Math.max(0, height);
    if (covered > most) {
      most = covered;
      best = pile;
    }
  }
  return best;
}

export function beginDrag(down: PointerEvent, cards: HTMLElement[], handlers: Handlers): Drag {
  const offset: Offset = { x: 0, y: 0 };
  let lifted = false;
  let done = false;
  let piles: HTMLElement[] = [];
  let over: HTMLElement | null = null;

  const setOver = (pile: HTMLElement | null) => {
    if (pile === over) return;
    if (over) delete over.dataset.over;
    if (pile) pile.dataset.over = '';
    over = pile;
  };

  const move = (event: PointerEvent) => {
    if (event.pointerId !== down.pointerId) return;
    offset.x = event.clientX - down.clientX;
    offset.y = event.clientY - down.clientY;
    if (!lifted) {
      if (Math.hypot(offset.x, offset.y) < THRESHOLD) return;
      lifted = true;
      piles = handlers.onLift();
      try {
        cards[0]!.setPointerCapture(down.pointerId);
      } catch {
        // The pointer has just gone; its cancel event ends the drag.
      }
      for (const card of cards) {
        for (const flight of card.getAnimations()) flight.cancel();
        card.dataset.dragging = '';
      }
    }
    for (const card of cards) card.style.transform = `translate(${offset.x}px, ${offset.y}px)`;
    setOver(nearest(cards[0]!.getBoundingClientRect(), piles));
  };

  const finish = (drop: boolean, held = false) => {
    if (done) return;
    done = true;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', stop);
    window.removeEventListener('blur', cancel);
    const pile = drop ? over : null;
    setOver(null);
    for (const card of cards) {
      delete card.dataset.dragging;
      card.style.transform = '';
    }
    handlers.onEnd({ lifted, held, pile, offset });
  };
  const up = (event: PointerEvent) => event.pointerId === down.pointerId && finish(true);
  const stop = (event: PointerEvent) => event.pointerId === down.pointerId && finish(false);
  const cancel = () => finish(false, true);

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', stop);
  window.addEventListener('blur', cancel);

  return {
    get lifted() {
      return lifted;
    },
    cancel,
  };
}
