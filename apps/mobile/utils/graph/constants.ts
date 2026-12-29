/**
 * Maximum number of price/balance points fetched, stored, and rendered per
 * graph series. Denser API responses are downsampled to this size at sync
 * time and sparser ranges are linearly interpolated up to it, keeping graph
 * computation cheap on low-end devices.
 */
export const GRAPH_MAX_DATA_POINTS = 50;
