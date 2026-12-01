import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { STAR_CONFIG } from "../src/data/star-config.ts";
import {
	HERO_SLOT,
	VIRTUAL_SLOT,
	createFlightState,
	getScrollPosition,
	slotOf,
	stepFlight,
	type FlightState,
} from "../src/scripts/stars/flight.ts";

const FRAME_DT = 1 / 60;
// Time for the lag to settle: 10 time constants, so the gap is below e^-10 of its start
const SETTLE_SECONDS = 10 / STAR_CONFIG.motion.rubberRate;

// Portrait page: sections are unequal in height, so one slot spans a different number of pixels each
const PORTRAIT_OFFSETS = [
	{ id: "hero", top: 0 },
	{ id: "a", top: 844 },
	{ id: "b", top: 844 + 1900 },
	{ id: "c", top: 844 + 1900 + 1200 },
];

// Stars start resting on slot `startSlot`, then the screen moves linearly from slot `from` to slot `to` over `seconds`
const flyBetween = (startSlot: number, from: number, to: number, seconds: number, tail = 0) => {
	const state: FlightState = createFlightState();
	state.starsSlidePosition = startSlot;
	const trace: { t: number; screen: number; stars: number }[] = [];
	const steps = Math.round(seconds / FRAME_DT);
	const tailSteps = Math.round(tail / FRAME_DT);
	for (let i = 0; i <= steps + tailSteps; i++) {
		const progress = Math.min(i / steps, 1);
		const screen = from + (to - from) * progress;
		stepFlight(state, screen, FRAME_DT);
		trace.push({ t: i * FRAME_DT, screen, stars: state.starsSlidePosition });
	}
	return trace;
};

describe("slotOf / slot constants", () => {
	it("puts real slide k in slot k + 1 and the hero right after the virtual slot", () => {
		console.log("slotOf(0..3) =", [0, 1, 2, 3].map(slotOf), "VIRTUAL_SLOT =", VIRTUAL_SLOT, "HERO_SLOT =", HERO_SLOT);
		assert.deepEqual([0, 1, 2, 3].map(slotOf), [1, 2, 3, 4]);
		assert.equal(VIRTUAL_SLOT, 0);
		assert.equal(HERO_SLOT, 1);
	});
});

describe("createFlightState", () => {
	it("starts the stars on the virtual slot, so the intro flies in from above the hero", () => {
		const state = createFlightState();
		console.log("initial state:", state);
		assert.deepEqual(state, { starsSlidePosition: VIRTUAL_SLOT });
	});
});

describe("getScrollPosition", () => {
	it("is the slide index at a slide top and the fraction between tops", () => {
		const cases: [number, number][] = [
			[0, 0],
			[422, 0.5],
			[844, 1],
			[844 + 950, 1.5],
			[844 + 1900, 2],
		];
		for (const [scrollY, expected] of cases) {
			const actual = getScrollPosition(PORTRAIT_OFFSETS, scrollY);
			console.log(`scrollY=${scrollY} -> slide position ${actual} (expected ${expected})`);
			assert.ok(Math.abs(actual - expected) < 1e-9);
		}
	});

	it("stays on the last slide index at and below the last top", () => {
		const last = PORTRAIT_OFFSETS.length - 1;
		assert.equal(getScrollPosition(PORTRAIT_OFFSETS, PORTRAIT_OFFSETS[last].top), last);
		assert.equal(getScrollPosition(PORTRAIT_OFFSETS, PORTRAIT_OFFSETS[last].top + 500), last);
	});

	it("measures progress in the section's own height, so the same pixels move less in a taller section", () => {
		const inShortSection = getScrollPosition(PORTRAIT_OFFSETS, 422);
		const inTallSection = getScrollPosition(PORTRAIT_OFFSETS, 844 + 422) - 1;
		console.log(`422 px into a 844 px section: ${inShortSection}; into a 1900 px section: ${inTallSection}`);
		assert.ok(inShortSection > inTallSection);
	});
});

describe("stepFlight", () => {
	it("flies from the virtual slot to the hero when the page loads at the top", () => {
		const state = createFlightState();
		stepFlight(state, HERO_SLOT, FRAME_DT);
		const afterFirstFrame = state.starsSlidePosition;
		for (let i = 0; i < Math.round(SETTLE_SECONDS / FRAME_DT); i++) stepFlight(state, HERO_SLOT, FRAME_DT);
		console.log(`after 1 frame: ${afterFirstFrame}; after ${SETTLE_SECONDS.toFixed(1)} s: ${state.starsSlidePosition}`);
		assert.ok(afterFirstFrame > VIRTUAL_SLOT && afterFirstFrame < HERO_SLOT);
		assert.ok(Math.abs(state.starsSlidePosition - HERO_SLOT) < 1e-3);
	});

	it("keeps resting stars still while the screen rests on their slide", () => {
		const state = createFlightState();
		state.starsSlidePosition = 3;
		for (let i = 0; i < 120; i++) stepFlight(state, 3, FRAME_DT);
		assert.equal(state.starsSlidePosition, 3);
	});

	it("moves the stars toward the next slide, never past the screen's slide", () => {
		const trace = flyBetween(2, 2, 3, 1.5, SETTLE_SECONDS);
		const maxStars = Math.max(...trace.map((p) => p.stars));
		console.log(`stars end at ${trace[trace.length - 1].stars.toFixed(5)}, max ${maxStars.toFixed(5)}`);
		assert.ok(trace[trace.length - 1].stars > 2.99);
		assert.ok(maxStars <= 3 + 1e-9);
	});

	it("moves the stars toward the previous slide when scrolling up", () => {
		const trace = flyBetween(3, 3, 2, 1.5, SETTLE_SECONDS);
		const minStars = Math.min(...trace.map((p) => p.stars));
		console.log(`stars end at ${trace[trace.length - 1].stars.toFixed(5)}, min ${minStars.toFixed(5)}`);
		assert.ok(trace[trace.length - 1].stars < 2.01);
		assert.ok(minStars >= 2 - 1e-9);
	});

	it("trails a steadily moving screen by about speed / rate", () => {
		// The screen moves 1 slot over SETTLE_SECONDS, so the steady gap is (1 / SETTLE_SECONDS) / rate = 0.1 slot
		const trace = flyBetween(2, 2, 3, SETTLE_SECONDS);
		const last = trace[trace.length - 1];
		const gap = last.screen - last.stars;
		const expectedGap = 1 / SETTLE_SECONDS / STAR_CONFIG.motion.rubberRate;
		console.log(`gap at the end of the move: ${gap.toFixed(5)} (steady-state estimate ${expectedGap.toFixed(5)})`);
		assert.ok(Math.abs(gap - expectedGap) < 0.1 * expectedGap, `gap ${gap}`);
	});

	it("keeps the stars within a hair of their slot while the screen jitters around it", () => {
		// Slow scrolling makes scrollY wobble by tiny amounts; the stars must not follow each wobble
		const state = createFlightState();
		state.starsSlidePosition = 2.5;
		let worst = 0;
		for (let i = 0; i < 300; i++) {
			const jitter = i % 2 === 0 ? 1e-4 : -1e-4;
			stepFlight(state, 2.5 + jitter, FRAME_DT);
			worst = Math.max(worst, Math.abs(state.starsSlidePosition - 2.5));
		}
		console.log(`worst star offset while the screen jitters by 1e-4 slots: ${worst.toExponential(3)}`);
		assert.ok(worst < 2e-4, `offset ${worst}`);
	});

	it("does not jump when the scroll reverses mid-range", () => {
		// Screen goes 2 -> 2.6 -> 2.4 (a reversal at 2.6), stars start at 2; the stars stay within [2, 2.6]
		const state = createFlightState();
		state.starsSlidePosition = 2;
		const screenAt = (i: number) => (i <= 36 ? 2 + (0.6 * i) / 36 : 2.6 - (0.2 * (i - 36)) / 30);
		let previous = state.starsSlidePosition;
		let largestJump = 0;
		for (let i = 1; i <= 66; i++) {
			stepFlight(state, screenAt(i), FRAME_DT);
			largestJump = Math.max(largestJump, Math.abs(state.starsSlidePosition - previous));
			previous = state.starsSlidePosition;
		}
		// A frame moves at most blend * gap, with gap <= 0.6 and blend = 1 - e^(-rate / 60)
		const bound = (1 - Math.exp(-STAR_CONFIG.motion.rubberRate * FRAME_DT)) * 0.6;
		console.log(`largest per-frame star move at the reversal: ${largestJump.toFixed(5)} (bound ${bound.toFixed(5)})`);
		assert.ok(largestJump <= bound + 1e-12, `jump ${largestJump}`);
	});

	it("gives the same position for one 100 ms frame as for ten 10 ms steps at the same screen position", () => {
		const oneFrame = createFlightState();
		oneFrame.starsSlidePosition = 2;
		const tenSteps = createFlightState();
		tenSteps.starsSlidePosition = 2;
		stepFlight(oneFrame, 3, 0.1);
		for (let i = 0; i < 10; i++) stepFlight(tenSteps, 3, 0.01);
		console.log(`one 100 ms frame: ${oneFrame.starsSlidePosition}; ten 10 ms steps: ${tenSteps.starsSlidePosition}`);
		assert.ok(Math.abs(oneFrame.starsSlidePosition - tenSteps.starsSlidePosition) < 1e-12);
	});
});

describe("flight symmetry: up and down take the same relative path", () => {
	// Relative progress of the stars along their flight: 0 = from, 1 = to
	const downProgress = (trace: ReturnType<typeof flyBetween>, from: number) => trace.map((p) => p.stars - from);
	const upProgress = (trace: ReturnType<typeof flyBetween>, from: number) => trace.map((p) => from - p.stars);

	for (const slide of [1, 2, 3]) {
		it(`slot ${slide} -> ${slide + 1} down and back up trace the same progress`, () => {
			const down = downProgress(flyBetween(slide, slide, slide + 1, 1.5, 2), slide);
			const up = upProgress(flyBetween(slide + 1, slide + 1, slide, 1.5, 2), slide + 1);
			let worst = 0;
			for (let i = 0; i < down.length; i++) {
				worst = Math.max(worst, Math.abs(down[i] - up[i]));
			}
			console.log(`slot ${slide}<->${slide + 1}: worst progress difference over ${down.length} frames = ${worst.toExponential(3)}`);
			console.log("  down @0.25/0.5/1/2s:", [15, 30, 60, 120].map((i) => down[i].toFixed(4)).join(" "));
			console.log("  up   @0.25/0.5/1/2s:", [15, 30, 60, 120].map((i) => up[i].toFixed(4)).join(" "));
			assert.ok(worst < 0.02, `difference ${worst}`);
		});
	}

	it("does not depend on how tall the sections are in pixels", () => {
		const scrollAtSlot = (offsets: typeof PORTRAIT_OFFSETS, slot: number) => {
			const index = slot - HERO_SLOT;
			return offsets[index].top;
		};
		const run = (offsets: typeof PORTRAIT_OFFSETS) => {
			const state = createFlightState();
			const startY = scrollAtSlot(offsets, 2);
			const endY = scrollAtSlot(offsets, 3);
			state.starsSlidePosition = 2;
			const seconds = 1.5;
			const steps = Math.round(seconds / FRAME_DT);
			for (let i = 0; i <= steps; i++) {
				const y = startY + (endY - startY) * (i / steps);
				stepFlight(state, getScrollPosition(offsets, y) + HERO_SLOT, FRAME_DT);
			}
			return state.starsSlidePosition;
		};
		const tall = run(PORTRAIT_OFFSETS);
		const landscape = run([
			{ id: "hero", top: 0 },
			{ id: "a", top: 900 },
			{ id: "b", top: 1800 },
			{ id: "c", top: 2700 },
		]);
		console.log(`stars after the same 1.5 s flight: tall sections ${tall.toFixed(5)}, equal sections ${landscape.toFixed(5)}`);
		assert.ok(Math.abs(tall - landscape) < 1e-9);
	});
});
