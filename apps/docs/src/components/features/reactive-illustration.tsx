'use client';

import Image from 'next/image';
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  animate,
  domMin,
  LazyMotion,
  m,
  type MotionStyle,
  type MotionValue,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  useTransform,
} from 'motion/react';

import { EASE_OUT } from '@/lib/easing';

import { createLiveScene } from './live-scene';
import {
  angleForHeading,
  arrowAtPointer,
  type ArrowPose,
  arrowTip,
  entryPoint,
  exitDistance,
  headingForAngle,
  headingToward,
  pointAlong,
  shortestTurn,
  STILL_FRAME_ARROW,
  STILL_FRAME_HEADING,
  STILL_FRAME_TIP,
  swoopPose,
} from './reactive-arrow';
import styles from './reactive-illustration.module.css';
import { MOCK_HEIGHT, MOCK_WIDTH, pointOnJ, REACTIVE_SMUDGE } from './reactive-smudge';
import { createScenePause, type ScenePause } from './scene-pause';
import { type HeldBy, type HeldStage, type HeldStory, useHeldStory } from './story';

const useReactiveScene = createLiveScene(() => import('./reactive-scene'));

type ArrowStyle = MotionStyle & {
  '--arrow-x': MotionValue<number>;
  '--arrow-y': MotionValue<number>;
  '--arrow-angle': MotionValue<number>;
};

const MotionImage = m.create(Image);

function Arrow({ style }: { style: ArrowStyle }) {
  return (
    <>
      <MotionImage
        alt=""
        className={styles.pointer}
        data-part="halo"
        height={88}
        src="/features/reactive-pointer-halo.svg"
        style={style}
        width={72}
      />
      <MotionImage
        alt=""
        className={styles.pointer}
        data-part="body"
        height={88}
        src="/features/reactive-pointer.svg"
        style={style}
        width={72}
      />
    </>
  );
}

const OUT_SECONDS = 0.25;
const IN_SECONDS = 0.35;

const OUT_DISTANCE = 260;

const CLEAR_SECONDS = 0.35;

const TURN_SMOOTHING = 0.025;

const MIN_EVENT_GAP = 1 / 240;

const TURN_SPRING = { stiffness: 400, damping: 40, mass: 1 };

const FOLLOW_SPRING = { stiffness: 625, damping: 50, mass: 1 };

const MIN_TURN_SPEED = 40;

interface CardPointer {
  x: MotionValue<number>;
  y: MotionValue<number>;
  heading: MotionValue<number>;
  enteredAt: RefObject<[number, number] | null>;
}

function useEasedPointer(illustrationRef: RefObject<HTMLDivElement | null>) {
  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const x = useSpring(targetX, FOLLOW_SPRING);
  const y = useSpring(targetY, FOLLOW_SPRING);
  const heading = useMotionValue(STILL_FRAME_HEADING);
  const enteredAt = useRef<[number, number] | null>(null);
  const pointer = useMemo<CardPointer>(() => ({ x, y, heading, enteredAt }), [x, y, heading]);
  const lastMoveRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const velocityRef = useRef<[number, number]>([0, 0]);

  const onPointerMove = (event: PointerEvent) => {
    const rect = illustrationRef.current?.getBoundingClientRect();

    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nextX = ((event.clientX - rect.left) / rect.width) * MOCK_WIDTH;
    const nextY = ((event.clientY - rect.top) / rect.height) * MOCK_HEIGHT;
    const time = event.timeStamp / 1000;
    const last = lastMoveRef.current;

    targetX.set(nextX);
    targetY.set(nextY);
    lastMoveRef.current = { x: nextX, y: nextY, time };
    if (!last) {
      x.jump(nextX);
      y.jump(nextY);
      enteredAt.current = [nextX, nextY];
      velocityRef.current = [0, 0];

      return;
    }
    const elapsed = Math.max(time - last.time, MIN_EVENT_GAP);
    const keep = Math.exp(-elapsed / TURN_SMOOTHING);
    const [velocityX, velocityY] = velocityRef.current;
    const nextVelocity: [number, number] = [
      velocityX * keep + ((nextX - last.x) / elapsed) * (1 - keep),
      velocityY * keep + ((nextY - last.y) / elapsed) * (1 - keep),
    ];

    velocityRef.current = nextVelocity;
    if (Math.hypot(...nextVelocity) < MIN_TURN_SPEED) return;
    heading.set(headingToward(heading.get(), ...nextVelocity));
  };

  const reset = useCallback(() => {
    enteredAt.current = null;
    lastMoveRef.current = null;
    velocityRef.current = [0, 0];
    heading.jump(STILL_FRAME_HEADING);
  }, [heading]);

  return { pointer, onPointerMove, reset };
}

type Leg = 'resting' | 'out' | 'in' | 'following' | 'pushing' | 'leaving' | 'clearing' | 'swooping';

type TimedLeg = 'out' | 'in' | 'leaving' | 'clearing';

function legOf(stage: HeldStage, heldBy: HeldBy, finished: TimedLeg | null): Leg {
  if (stage === 'still') return 'resting';
  if (stage === 'holding') {
    if (heldBy === 'push') return 'pushing';
    if (finished === null) return 'out';

    return finished === 'out' ? 'in' : 'following';
  }
  if (finished === 'clearing') return 'swooping';
  if (finished === 'leaving' || heldBy === 'push') return 'clearing';

  return 'leaving';
}

const DECAY: Record<Leg, number> = {
  resting: 0,
  out: 0.4,
  in: 0.4,
  following: 0.4,
  pushing: 0.4,
  leaving: 1,
  clearing: 1,
  swooping: 0,
};

const canvasTip = (pose: ArrowPose): [number, number] => {
  const [x, y] = arrowTip(pose);

  return [x / MOCK_WIDTH, y / MOCK_HEIGHT];
};

interface Flights {
  out: MotionValue<number>;
  flightIn: MotionValue<number>;
  leave: MotionValue<number>;
  swoop: MotionValue<number>;
  entryX: MotionValue<number>;
  entryY: MotionValue<number>;
  leftX: MotionValue<number>;
  leftY: MotionValue<number>;
  leftHeading: MotionValue<number>;
}

function useFlights(): Flights {
  const out = useMotionValue(0);
  const flightIn = useMotionValue(0);
  const leave = useMotionValue(0);
  const swoop = useMotionValue(0);
  const entryX = useMotionValue(0);
  const entryY = useMotionValue(0);
  const leftX = useMotionValue(STILL_FRAME_TIP[0]);
  const leftY = useMotionValue(STILL_FRAME_TIP[1]);
  const leftHeading = useMotionValue(STILL_FRAME_HEADING);

  return useMemo(
    () => ({ out, flightIn, leave, swoop, entryX, entryY, leftX, leftY, leftHeading }),
    [out, flightIn, leave, swoop, entryX, entryY, leftX, leftY, leftHeading],
  );
}

function useArrowPoses(pointer: CardPointer, turn: MotionValue<number>, flights: Flights) {
  const { out, flightIn, leave, swoop, entryX, entryY, leftX, leftY, leftHeading } = flights;
  const outPose = useTransform(out, (progress) =>
    arrowAtPointer(
      pointAlong(STILL_FRAME_TIP, STILL_FRAME_HEADING, progress * OUT_DISTANCE),
      STILL_FRAME_ARROW.angle,
    ),
  );
  const inPose = useTransform(() => {
    const progress = flightIn.get();
    const fromX = entryX.get();
    const fromY = entryY.get();
    const pointerX = pointer.x.get();
    const pointerY = pointer.y.get();
    const flying = (Math.atan2(pointerY - fromY, pointerX - fromX) * 180) / Math.PI;
    const heading = flying + shortestTurn(flying, turn.get()) * progress * progress;

    return arrowAtPointer(
      [fromX + (pointerX - fromX) * progress, fromY + (pointerY - fromY) * progress],
      angleForHeading(heading),
    );
  });
  const followPose = useTransform(() =>
    arrowAtPointer([pointer.x.get(), pointer.y.get()], angleForHeading(turn.get())),
  );
  const leavePose = useTransform(() => {
    const from: [number, number] = [leftX.get(), leftY.get()];
    const heading = leftHeading.get();

    return arrowAtPointer(
      pointAlong(from, heading, leave.get() * exitDistance(from, heading)),
      angleForHeading(heading),
    );
  });
  const swoopingPose = useTransform(swoop, swoopPose);

  return {
    poses: { outPose, inPose, followPose, leavePose, swoopingPose },
    tips: {
      outTip: useTransform(outPose, canvasTip),
      inTip: useTransform(inPose, canvasTip),
      followTip: useTransform(followPose, canvasTip),
      jPoint: useTransform(swoop, pointOnJ),
    },
  };
}

function useLegTimeline(
  leg: Leg,
  { plays, heldBy, onStoryEnd }: HeldStory,
  finish: (timed: TimedLeg) => void,
  {
    pointer,
    flights,
    turn,
    resetPointer,
    scenePause,
  }: {
    pointer: CardPointer;
    flights: Flights;
    turn: MotionValue<number>;
    resetPointer: () => void;
    scenePause: ScenePause;
  },
) {
  useEffect(() => {
    const { out, flightIn, leave, swoop, entryX, entryY } = flights;
    const run = (value: MotionValue<number>, duration: number, then: () => void) => {
      const controls = animate(value, 1, { duration, ease: EASE_OUT });

      void controls.then(then);

      return scenePause.hold(controls);
    };
    const steps: Partial<Record<Leg, () => () => void>> = {
      out: () =>
        run(out, OUT_SECONDS, () => {
          const [fromX, fromY] = entryPoint(
            pointer.enteredAt.current ?? [pointer.x.get(), pointer.y.get()],
          );

          entryX.jump(fromX);
          entryY.jump(fromY);
          flightIn.jump(0);
          finish('out');
        }),
      in: () => run(flightIn, IN_SECONDS, () => finish('in')),
      leaving: () => run(leave, OUT_SECONDS, () => finish('leaving')),
      clearing: () => {
        const seconds = heldBy === 'push' ? OUT_SECONDS + CLEAR_SECONDS : CLEAR_SECONDS;
        const wait = animate(0, 1, { duration: seconds });

        void wait.then(() => {
          swoop.jump(0);
          finish('clearing');
        });

        return scenePause.hold(wait);
      },
      swooping: () =>
        run(swoop, REACTIVE_SMUDGE.laySeconds, () => {
          out.jump(0);
          leave.jump(0);
          resetPointer();
          turn.jump(STILL_FRAME_HEADING);
          onStoryEnd();
        }),
    };

    return steps[leg]?.();
  }, [leg, plays, heldBy, finish, pointer, flights, turn, resetPointer, scenePause, onStoryEnd]);
}

const isHidden = (leg: Leg, heldBy: HeldBy) =>
  leg === 'pushing' || (leg === 'clearing' && heldBy === 'push');

function useLegPose(
  leg: Leg,
  heldBy: HeldBy,
  poses: ReturnType<typeof useArrowPoses>['poses'],
): MotionValue<ArrowPose> {
  const clearingPose = heldBy === 'push' ? null : poses.leavePose;
  const poseOn: Record<Leg, MotionValue<ArrowPose> | null> = {
    resting: null,
    out: poses.outPose,
    in: poses.inPose,
    following: poses.followPose,
    pushing: null,
    leaving: poses.leavePose,
    clearing: clearingPose,
    swooping: poses.swoopingPose,
  };
  const legPose = poseOn[leg];

  return useTransform((): ArrowPose => legPose?.get() ?? STILL_FRAME_ARROW);
}

function useHeldTip(pose: MotionValue<ArrowPose>, stage: HeldStage, flights: Flights) {
  const holdingRef = useRef(false);

  useEffect(() => {
    holdingRef.current = stage === 'holding';
  }, [stage]);
  useMotionValueEvent(pose, 'change', (current) => {
    if (!holdingRef.current) return;
    const [tipX, tipY] = arrowTip(current);

    flights.leftX.set(tipX);
    flights.leftY.set(tipY);
    flights.leftHeading.set(headingForAngle(current.angle));
  });
}

function useArrow(
  story: HeldStory,
  pointer: CardPointer,
  resetPointer: () => void,
  scenePause: ScenePause,
) {
  const { stage, plays, heldBy } = story;
  const [finished, setFinished] = useState<{ play: number; leg: TimedLeg } | null>(null);
  const leg = legOf(stage, heldBy, finished?.play === plays ? finished.leg : null);
  const finish = useCallback(
    (timed: TimedLeg) => setFinished({ play: plays, leg: timed }),
    [plays],
  );
  const flights = useFlights();
  const turn = useSpring(pointer.heading, TURN_SPRING);
  const { poses, tips } = useArrowPoses(pointer, turn, flights);
  const pose = useLegPose(leg, heldBy, poses);
  const stillPoint = useMotionValue<[number, number]>([0.5, 0.5]);

  useHeldTip(pose, stage, flights);
  useLegTimeline(leg, story, finish, { pointer, flights, turn, resetPointer, scenePause });

  const strokeOn: Record<Leg, MotionValue<[number, number]> | null> = {
    resting: stillPoint,
    out: tips.outTip,
    in: tips.inTip,
    following: tips.followTip,
    pushing: null,
    leaving: stillPoint,
    clearing: stillPoint,
    swooping: tips.jPoint,
  };
  const style: ArrowStyle = {
    '--arrow-x': useTransform(pose, ({ x }) => x),
    '--arrow-y': useTransform(pose, ({ y }) => y),
    '--arrow-angle': useTransform(pose, ({ angle }) => angle),
  };

  return {
    leg,
    hidden: isHidden(leg, heldBy),
    decay: DECAY[leg],
    style,
    strokeAt: strokeOn[leg],
  };
}

export function ReactiveIllustration() {
  const Scene = useReactiveScene();
  const [stillFrameReady, setStillFrameReady] = useState(false);
  const live = Scene !== null && stillFrameReady;
  const [scenePause] = useState(createScenePause);
  const illustrationRef = useRef<HTMLDivElement>(null);
  const { pointer, onPointerMove, reset } = useEasedPointer(illustrationRef);
  const story = useHeldStory({ enabled: live, onPointerMove, pausesHero: true });
  const arrow = useArrow(story, pointer, reset, scenePause);

  return (
    <LazyMotion features={domMin} strict>
      <div
        aria-hidden
        className={styles.illustration}
        data-arrow={arrow.leg}
        data-arrow-hidden={arrow.hidden || undefined}
        data-scene={live ? 'laid' : 'still'}
        data-stage={story.stage}
        ref={illustrationRef}
      >
        {Scene && (
          <Scene
            decay={arrow.decay}
            onPausedChange={scenePause.setPaused}
            onPushEnd={story.onPushEnd}
            onPushStart={story.onPushStart}
            onStillFrameChange={setStillFrameReady}
            resting={arrow.leg === 'resting'}
            strokeAt={arrow.strokeAt}
          />
        )}
        <Arrow style={arrow.style} />
        {!live && (
          <Image
            alt=""
            className={styles.still}
            height={MOCK_HEIGHT}
            src="/features/reactive.png"
            width={MOCK_WIDTH}
          />
        )}
      </div>
    </LazyMotion>
  );
}
