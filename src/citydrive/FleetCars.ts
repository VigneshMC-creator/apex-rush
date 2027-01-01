/** Written by scripts/fleet.mjs: the real size and the wheels of every model in public/fleet.bin. */
export const fleetCars = {
 "bmw-m2": {
  "halfLength": 2.234,
  "halfWidth": 0.946,
  "height": 1.428,
  "wheel": 0.344,
  "tyre": 0.456,
  "wheels": [ [ 0.787, 0.337, 1.429 ], [ -0.787, 0.337, 1.429 ], [ 0.771, 0.337, -1.27 ], [ -0.771, 0.337, -1.27 ]
  ]
 },
 "bmw-m4": {
  "halfLength": 2.4,
  "halfWidth": 0.96,
  "height": 1.375,
  "wheel": 0.338,
  "tyre": 0.385,
  "wheels": [ [ 0.815, 0.336, 1.48 ], [ -0.815, 0.336, 1.48 ], [ 0.815, 0.336, -1.351 ], [ -0.815, 0.336, -1.351 ]
  ]
 },
 "mercedes-e": {
  "halfLength": 2.432,
  "halfWidth": 0.996,
  "height": 1.445,
  "wheel": 0.329,
  "tyre": 0.41,
  "wheels": [ [ 0.802, 0.329, 1.572 ], [ -0.802, 0.329, 1.572 ], [ 0.802, 0.329, -1.293 ], [ -0.802, 0.329, -1.293 ]
  ]
 },
 "bmw-x5m": {
  "halfLength": 2.467,
  "halfWidth": 1.067,
  "height": 1.776,
  "wheel": 0.374,
  "tyre": 0.315,
  "wheels": [ [ 0.863, 0.374, 1.572 ], [ -0.863, 0.374, 1.572 ], [ 0.863, 0.374, -1.394 ], [ -0.863, 0.374, -1.394 ]
  ]
 },
 "defender": {
  "halfLength": 2.532,
  "halfWidth": 0.955,
  "height": 1.914,
  "wheel": 0.412,
  "tyre": 0.351,
  "wheels": [ [ 0.84, 0.41, 1.675 ], [ -0.84, 0.41, 1.675 ], [ 0.84, 0.411, -1.346 ], [ -0.84, 0.41, -1.346 ]
  ]
 },
 "raptor": {
  "halfLength": 3.007,
  "halfWidth": 1.121,
  "height": 1.985,
  "wheel": 0.472,
  "tyre": 0.552,
  "wheels": [ [ 0.888, 0.471, 2.031 ], [ -0.888, 0.47, 2.03 ], [ 0.897, 0.47, -1.659 ], [ -0.879, 0.47, -1.663 ]
  ]
 },
 "audi-r8": {
  "halfLength": 2.215,
  "halfWidth": 0.879,
  "height": 1.194,
  "wheel": 0.323,
  "tyre": 0.314,
  "wheels": [ [ 0.802, 0.323, 1.227 ], [ -0.802, 0.323, 1.227 ], [ 0.802, 0.323, -1.445 ], [ -0.802, 0.323, -1.445 ]
  ]
 },
 "challenger": {
  "halfLength": 2.504,
  "halfWidth": 1.008,
  "height": 1.427,
  "wheel": 0.362,
  "tyre": 0.317,
  "wheels": [ [ 0.809, 0.362, 1.542 ], [ -0.808, 0.362, 1.542 ], [ 0.829, 0.362, -1.413 ], [ -0.829, 0.362, -1.413 ]
  ]
 },
 "evo-ix": {
  "halfLength": 2.262,
  "halfWidth": 0.956,
  "height": 1.392,
  "wheel": 0.314,
  "tyre": 0.4,
  "wheels": [ [ 0.816, 0.319, 1.327 ], [ -0.791, 0.319, 1.327 ], [ 0.799, 0.314, -1.301 ], [ -0.799, 0.314, -1.301 ]
  ]
 },
 "huracan": {
  "halfLength": 2.256,
  "halfWidth": 1.044,
  "height": 1.119,
  "wheel": 0.332,
  "tyre": 0.336,
  "wheels": [ [ 0.803, 0.341, 1.164 ], [ -0.822, 0.341, 1.199 ], [ 0.83, 0.354, -1.472 ], [ -0.843, 0.354, -1.472 ]
  ]
 }
} as const;
export type FleetModel = keyof typeof fleetCars;
