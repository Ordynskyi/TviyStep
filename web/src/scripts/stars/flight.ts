import { STAR_CONFIG } from "../../data/star-config.ts";
import type { SlideOffset } from "../slide-offsets.ts";

// Shader slot 0 is the virtual slide -1; real slide k is slot k + 1
export const VIRTUAL_SLOT = 0;
export const slotOf = (realIndex: number) => realIndex + 1;
export const HERO_SLOT = slotOf(0);

export interface FlightState {
	// Fractional slot the stars are at: 1.5 is halfway from slot 1 to slot 2
	starsSlidePosition: number;
	// 0 for the scroll-down morph, 1 for the scroll-up morph; eases toward `upTarget`
	upBlend: number;
	// 1 while the screen moves up, 0 while it moves down
	upTarget: number;
	// Farthest screen slot position reached since the last direction change
	scrollExtreme: number;
}

// Stars start on the virtual slot, so the intro flies in from above the hero
export const createFlightState = (): FlightState => ({ starsSlidePosition: VIRTUAL_SLOT, upBlend: 0, upTarget: 0, scrollExtreme: VIRTUAL_SLOT });

// Fractional slide position of the screen: 1.01 means just past slide 1
export const getScrollPosition = (offsets: SlideOffset[], scrollY: number) => {
	let i = 0;
	while (i + 1 < offsets.length && scrollY >= offsets[i + 1].top) i++;
	if (i + 1 >= offsets.length) return i;
	const span = offsets[i + 1].top - offsets[i].top;
	return i + (scrollY - offsets[i].top) / span;
};

// Moves the stars toward the screen slot position `y` with an exponential lag.
// The direction changes only after the screen has moved `directionHysteresis` back from its farthest point,
// so jitter does not flip it. `upBlend` eases toward `upTarget` on every step, so the crossfade runs in real time.
export const stepFlight = (state: FlightState, y: number, dt: number) => {
	const blend = 1 - Math.exp(-STAR_CONFIG.motion.rubberRate * dt);
	state.starsSlidePosition += (y - state.starsSlidePosition) * blend;

	const hysteresis = STAR_CONFIG.motion.directionHysteresis;
	if (state.upTarget === 0) {
		state.scrollExtreme = Math.max(state.scrollExtreme, y);
		if (y < state.scrollExtreme - hysteresis) {
			state.upTarget = 1;
			state.scrollExtreme = y;
		}
	} else {
		state.scrollExtreme = Math.min(state.scrollExtreme, y);
		if (y > state.scrollExtreme + hysteresis) {
			state.upTarget = 0;
			state.scrollExtreme = y;
		}
	}
	const directionBlend = 1 - Math.exp(-STAR_CONFIG.motion.directionBlendRate * dt);
	state.upBlend += (state.upTarget - state.upBlend) * directionBlend;
};
