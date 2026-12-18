'use client';

import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

import { useReducedMotion } from 'motion/react';

import { useCanHover } from '@/lib/use-can-hover';

const CardContext = createContext<RefObject<HTMLLIElement | null> | null>(null);

export function StoryCard({ className, children }: { className?: string; children: ReactNode }) {
  const cardRef = useRef<HTMLLIElement>(null);

  return (
    <li className={className} ref={cardRef}>
      <CardContext value={cardRef}>{children}</CardContext>
    </li>
  );
}

function useCardPointer(onEnter: () => void, onLeave?: () => void): RefObject<boolean> {
  const cardRef = useContext(CardContext);
  const canHover = useCanHover();
  const reducedMotion = useReducedMotion() === true;
  const pointerOnCardRef = useRef(false);
  const callbacksRef = useRef({ onEnter, onLeave });

  useEffect(() => {
    callbacksRef.current = { onEnter, onLeave };
  });

  useEffect(() => {
    const card = cardRef?.current;

    if (!card || !canHover || reducedMotion) return undefined;

    const onPointerEnter = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointerOnCardRef.current = true;
      callbacksRef.current.onEnter();
    };
    const onPointerLeave = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointerOnCardRef.current = false;
      callbacksRef.current.onLeave?.();
    };

    card.addEventListener('pointerenter', onPointerEnter);
    card.addEventListener('pointerleave', onPointerLeave);

    return () => {
      card.removeEventListener('pointerenter', onPointerEnter);
      card.removeEventListener('pointerleave', onPointerLeave);

      if (pointerOnCardRef.current) {
        pointerOnCardRef.current = false;
        callbacksRef.current.onLeave?.();
      }
    };
  }, [cardRef, canHover, reducedMotion]);

  return pointerOnCardRef;
}

interface Story {
  playing: boolean;
  plays: number;
  onStoryEnd: () => void;
}

export function useStory(): Story {
  const [story, setStory] = useState({ playing: false, plays: 0 });
  const pointerOnCardRef = useCardPointer(() =>
    setStory((current) =>
      current.playing ? current : { playing: true, plays: current.plays + 1 },
    ),
  );

  const onStoryEnd = () => {
    const keepGoing = pointerOnCardRef.current;

    setStory((current) =>
      keepGoing ? { playing: true, plays: current.plays + 1 } : { ...current, playing: false },
    );
  };

  return { ...story, onStoryEnd };
}

export type HeldStage = 'still' | 'holding' | 'ending';

interface HeldStory {
  stage: HeldStage;
  plays: number;
  onStoryEnd: () => void;
}

export function useHeldStory(): HeldStory {
  const [story, setStory] = useState<{ stage: HeldStage; plays: number }>({
    stage: 'still',
    plays: 0,
  });
  const pointerOnCardRef = useCardPointer(
    () =>
      setStory((current) =>
        current.stage === 'still' ? { stage: 'holding', plays: current.plays + 1 } : current,
      ),
    () =>
      setStory((current) =>
        current.stage === 'holding' ? { ...current, stage: 'ending' } : current,
      ),
  );

  const onStoryEnd = useCallback(() => {
    const replaying = pointerOnCardRef.current;

    setStory((current) => {
      if (current.stage !== 'ending') return current;

      return replaying
        ? { stage: 'holding', plays: current.plays + 1 }
        : { ...current, stage: 'still' };
    });
  }, [pointerOnCardRef]);

  return { ...story, onStoryEnd };
}
