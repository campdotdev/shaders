export type HeldStage = 'still' | 'holding' | 'ending';

export type HeldBy = 'pointer' | 'push';

export interface HeldStoryState {
  stage: HeldStage;
  plays: number;
  heldBy: HeldBy;
}

export type HeldStoryEvent =
  | { type: 'pointer-enter' }
  | { type: 'pointer-leave' }
  | { type: 'push-start' }
  | { type: 'push-end' }
  | { type: 'ending-landed'; pointerOnCard: boolean; pushing: boolean };

export const STILL: HeldStoryState = { stage: 'still', plays: 0, heldBy: 'pointer' };

const hold = (state: HeldStoryState, heldBy: HeldBy): HeldStoryState => ({
  stage: 'holding',
  plays: state.plays + 1,
  heldBy,
});

const STARTED_BY = { 'pointer-enter': 'pointer', 'push-start': 'push' } as const;
const ENDED_BY = { 'pointer-leave': 'pointer', 'push-end': 'push' } as const;

function land(state: HeldStoryState, pointerOnCard: boolean, pushing: boolean): HeldStoryState {
  if (pointerOnCard) return hold(state, 'pointer');
  if (pushing) return hold(state, 'push');

  return { ...state, stage: 'still' };
}

export function heldStoryReducer(state: HeldStoryState, event: HeldStoryEvent): HeldStoryState {
  if (event.type === 'ending-landed') {
    return state.stage === 'ending' ? land(state, event.pointerOnCard, event.pushing) : state;
  }
  if (event.type === 'pointer-enter' || event.type === 'push-start') {
    return state.stage === 'still' ? hold(state, STARTED_BY[event.type]) : state;
  }

  return state.stage === 'holding' && state.heldBy === ENDED_BY[event.type]
    ? { ...state, stage: 'ending' }
    : state;
}
