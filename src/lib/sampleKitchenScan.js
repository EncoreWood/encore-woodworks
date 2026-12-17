/**
 * A sample kitchen scan in the exact shape the native RoomPlan bridge returns,
 * so the floor plan viewer and measurements can be previewed and tested on a
 * desktop browser with no LiDAR device.
 *
 * The room is 4.2 m × 3.4 m (about 13' 9" × 11' 2"): x runs across, z runs into
 * the room, and rotationYDegrees turns each item about the vertical axis.
 */
const kitchenScan = {
  name: "Sample Kitchen Scan",
  scannedAt: "2026-12-17T15:00:00.000Z",
  walls: [
    { id: "wall-1", category: "wall", confidence: "high", widthMeters: 4.2, heightMeters: 2.6, position: { x: 2.1, y: 1.3, z: 0 }, rotationYDegrees: 0 },
    { id: "wall-2", category: "wall", confidence: "high", widthMeters: 4.2, heightMeters: 2.6, position: { x: 2.1, y: 1.3, z: 3.4 }, rotationYDegrees: 0 },
    { id: "wall-3", category: "wall", confidence: "high", widthMeters: 3.4, heightMeters: 2.6, position: { x: 0, y: 1.3, z: 1.7 }, rotationYDegrees: 90 },
    { id: "wall-4", category: "wall", confidence: "medium", widthMeters: 3.4, heightMeters: 2.6, position: { x: 4.2, y: 1.3, z: 1.7 }, rotationYDegrees: 90 },
  ],
  doors: [
    { id: "door-1", category: "door", confidence: "high", widthMeters: 0.91, heightMeters: 2.03, position: { x: 1.0, y: 1.0, z: 3.4 }, rotationYDegrees: 0 },
  ],
  windows: [
    { id: "window-1", category: "window", confidence: "high", widthMeters: 1.52, heightMeters: 1.22, position: { x: 1.4, y: 1.6, z: 0 }, rotationYDegrees: 0 },
    { id: "window-2", category: "window", confidence: "medium", widthMeters: 1.22, heightMeters: 1.22, position: { x: 4.2, y: 1.6, z: 1.2 }, rotationYDegrees: 90 },
  ],
  openings: [
    { id: "opening-1", category: "opening", confidence: "high", widthMeters: 1.0, heightMeters: 2.2, isOpen: true, position: { x: 0, y: 1.1, z: 2.8 }, rotationYDegrees: 90 },
  ],
  objects: [
    { id: "obj-fridge", category: "refrigerator", confidence: "high", widthMeters: 0.91, heightMeters: 1.8, depthMeters: 0.72, position: { x: 0.5, y: 0.9, z: 0.36 }, rotationYDegrees: 0 },
    { id: "obj-stove", category: "stove", confidence: "high", widthMeters: 0.76, heightMeters: 0.91, depthMeters: 0.66, position: { x: 1.52, y: 0.45, z: 0.33 }, rotationYDegrees: 0 },
    { id: "obj-sink", category: "sink", confidence: "high", widthMeters: 0.81, heightMeters: 0.91, depthMeters: 0.61, position: { x: 2.44, y: 0.45, z: 0.31 }, rotationYDegrees: 0 },
    { id: "obj-dishwasher", category: "dishwasher", confidence: "medium", widthMeters: 0.61, heightMeters: 0.86, depthMeters: 0.61, position: { x: 3.28, y: 0.43, z: 0.31 }, rotationYDegrees: 0 },
    { id: "obj-storage", category: "storage", confidence: "medium", widthMeters: 0.56, heightMeters: 0.91, depthMeters: 0.61, position: { x: 3.9, y: 0.45, z: 0.31 }, rotationYDegrees: 0 },
    { id: "obj-island", category: "island", confidence: "high", widthMeters: 2.0, heightMeters: 0.91, depthMeters: 0.91, position: { x: 2.1, y: 0.45, z: 2.1 }, rotationYDegrees: 0 },
    { id: "obj-table", category: "table", confidence: "low", widthMeters: 1.2, heightMeters: 0.76, depthMeters: 0.8, position: { x: 3.4, y: 0.38, z: 2.5 }, rotationYDegrees: 90 },
  ],
  notes: "",
};

export default kitchenScan;