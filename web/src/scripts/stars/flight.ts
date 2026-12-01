import type { SlideOffset } from "../slide-offsets.ts";

// Rate (1/s) at which the stars close the gap to the screen position; higher follows the scroll more closely
export const STAR_RUBBER_RATE = 6;

// Shader slot 0 is the virtual slide -1; real slide k is slot k + 1
export const VIRTUAL_SLOT = 0;
export const slotOf = (realIndex: number) => realIndex + 1;
export const HERO_SLOT = slotOf(0);

export interface FlightState {
	// Fractional slot the stars are at: 1.5 is halfway from slot 1 to slot 2
	starsSlidePosition: number;
}

// Stars start on the virtual slot, so the intro flies in from above the hero
export const createFlightState = (): FlightState => ({ starsSlidePosition: VIRTUAL_SLOT });

// Fractional slide position of the screen: 1.01 means just past slide 1
export const getScrollPosition = (offsets: SlideOffset[], scrollY: number) => {
	let i = 0;
	while (i + 1 < offsets.length && scrollY >= offsets[i + 1].top) i++;
	if (i + 1 >= offsets.length) return i;
	const span = offsets[i + 1].top - offsets[i].top;
	return i + (scrollY - offsets[i].top) / span;
};

// Moves the stars toward the screen slot position `y` with an exponential lag.
// The step depends only on the gap and `dt`, so the result is the same for both scroll directions and any frame rate.
export const stepFlight = (state: FlightState, y: number, dt: number) => {
	const blend = 1 - Math.exp(-STAR_RUBBER_RATE * dt);
	state.starsSlidePosition += (y - state.starsSlidePosition) * blend;
};
