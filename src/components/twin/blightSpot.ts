/**
 * Where early blight starts inside a zone (zone-local coordinates, metres).
 * Shared by the crop colouring, the beacon marker, the spot-sprayer and the camera fly-to.
 */
export const BLIGHT_SPOT = { x: -0.78, z: 2.5 } as const;
/** Radius of the infected patch (metres). */
export const BLIGHT_RADIUS = 4.2;