/**
 * Lightweight inline Lottie (Bodymovin 5.7.4) vector animations tuned to CariKostKita
 * brand tokens (Maroon #790F13, Gold #E8C589, Warm Sand #F6F2EA). Zero external CDN fetches.
 */

const MAROON: [number, number, number, number] = [0.4745, 0.0588, 0.0745, 1];
const GOLD: [number, number, number, number] = [0.9098, 0.7725, 0.5373, 1];
const SAND: [number, number, number, number] = [0.9647, 0.949, 0.9176, 1];
const ROSE_TINT: [number, number, number, number] = [0.9922, 0.949, 0.949, 1];
const WHITE: [number, number, number, number] = [1, 1, 1, 1];

const STATIC_ANCHOR = { a: 0, k: [0, 0, 0], ix: 1 };
const STATIC_SCALE = { a: 0, k: [100, 100, 100], ix: 6 };
const STATIC_ROT = { a: 0, k: 0, ix: 10 };
const FULL_OPACITY = { a: 0, k: 100, ix: 11 };

function baseTransform() {
  return {
    ty: 'tr',
    p: { a: 0, k: [0, 0], ix: 2 },
    a: { a: 0, k: [0, 0], ix: 1 },
    s: { a: 0, k: [100, 100], ix: 3 },
    r: { a: 0, k: 0, ix: 6 },
    o: { a: 0, k: 100, ix: 7 },
    sk: { a: 0, k: 0, ix: 4 },
    sa: { a: 0, k: 0, ix: 5 },
    nm: 'Transform',
  };
}

function bouncePos(from: [number, number], to: [number, number], midT = 45, endT = 90) {
  return {
    a: 1,
    k: [
      {
        i: { x: 0.42, y: 1 },
        o: { x: 0.58, y: 0 },
        t: 0,
        s: [from[0], from[1], 0],
        to: [0, 0, 0],
        ti: [0, 0, 0],
      },
      {
        i: { x: 0.42, y: 1 },
        o: { x: 0.58, y: 0 },
        t: midT,
        s: [to[0], to[1], 0],
        to: [0, 0, 0],
        ti: [0, 0, 0],
      },
      { t: endT, s: [from[0], from[1], 0] },
    ],
    ix: 2,
  };
}

function pulseScale(minPct: number, maxPct: number, midT = 45, endT = 90) {
  return {
    a: 1,
    k: [
      {
        i: { x: [0.42, 0.42, 0.42], y: [1, 1, 1] },
        o: { x: [0.58, 0.58, 0.58], y: [0, 0, 0] },
        t: 0,
        s: [minPct, minPct, 100],
      },
      {
        i: { x: [0.42, 0.42, 0.42], y: [1, 1, 1] },
        o: { x: [0.58, 0.58, 0.58], y: [0, 0, 0] },
        t: midT,
        s: [maxPct, maxPct, 100],
      },
      { t: endT, s: [minPct, minPct, 100] },
    ],
    ix: 6,
  };
}

function pulseOpacity(high: number, low: number, midT = 45, endT = 90) {
  return {
    a: 1,
    k: [
      { i: { x: [0.42], y: [1] }, o: { x: [0.58], y: [0] }, t: 0, s: [high] },
      { i: { x: [0.42], y: [1] }, o: { x: [0.58], y: [0] }, t: midT, s: [low] },
      { t: endT, s: [high] },
    ],
    ix: 11,
  };
}

/** Gentle pulsing aura + floating house + orbiting magnifying glass for empty/search states. */
export const LOTTIE_SEARCH_KOST = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 90,
  w: 160,
  h: 160,
  nm: 'CariKostKita-Search',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'Magnifier',
      sr: 1,
      ks: {
        o: FULL_OPACITY,
        r: STATIC_ROT,
        p: bouncePos([96, 92], [106, 78]),
        a: STATIC_ANCHOR,
        s: STATIC_SCALE,
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          nm: 'LensGroup',
          it: [
            { ty: 'el', d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [34, 34] }, nm: 'Lens' },
            { ty: 'fl', c: { a: 0, k: ROSE_TINT }, o: { a: 0, k: 92 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, w: { a: 0, k: 5 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'HandleGroup',
          it: [
            {
              ty: 'sh',
              d: 1,
              ks: {
                a: 0,
                k: { i: [[0, 0], [0, 0]], o: [[0, 0], [0, 0]], v: [[12, 12], [25, 25]], c: false },
              },
              nm: 'HandlePath',
            },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 6 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
      bm: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'House',
      sr: 1,
      ks: {
        o: FULL_OPACITY,
        r: STATIC_ROT,
        p: bouncePos([76, 82], [76, 76]),
        a: STATIC_ANCHOR,
        s: STATIC_SCALE,
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          nm: 'HouseBody',
          it: [
            { ty: 'rc', d: 1, p: { a: 0, k: [0, 12] }, s: { a: 0, k: [46, 36] }, r: { a: 0, k: 6 }, nm: 'Body' },
            { ty: 'fl', c: { a: 0, k: WHITE }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 4.5 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'HouseRoof',
          it: [
            {
              ty: 'sh',
              d: 1,
              ks: {
                a: 0,
                k: {
                  i: [[0, 0], [0, 0], [0, 0]],
                  o: [[0, 0], [0, 0], [0, 0]],
                  v: [[-30, -4], [0, -28], [30, -4]],
                  c: true,
                },
              },
              nm: 'RoofPath',
            },
            { ty: 'fl', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 4 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'HouseDoor',
          it: [
            { ty: 'rc', d: 1, p: { a: 0, k: [-6, 19] }, s: { a: 0, k: [12, 20] }, r: { a: 0, k: 3 }, nm: 'Door' },
            { ty: 'fl', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            baseTransform(),
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
      bm: 0,
    },
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: 'SoftAura',
      sr: 1,
      ks: {
        o: FULL_OPACITY,
        r: STATIC_ROT,
        p: { a: 0, k: [80, 80, 0], ix: 2 },
        a: STATIC_ANCHOR,
        s: pulseScale(94, 104),
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          nm: 'Circle',
          it: [
            { ty: 'el', d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [118, 118] }, nm: 'Aura' },
            { ty: 'fl', c: { a: 0, k: SAND }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, w: { a: 0, k: 2 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
      bm: 0,
    },
  ],
};

/** Bouncing verified badge & glowing gold halo above house roof for Cara Kerja guide. */
export const LOTTIE_GUIDE_KOST = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 90,
  w: 160,
  h: 160,
  nm: 'CariKostKita-Guide',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'GoldPin',
      sr: 1,
      ks: {
        o: FULL_OPACITY,
        r: STATIC_ROT,
        p: bouncePos([112, 50], [112, 40]),
        a: STATIC_ANCHOR,
        s: STATIC_SCALE,
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          nm: 'PinCircle',
          it: [
            { ty: 'el', d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [30, 30] }, nm: 'Circle' },
            { ty: 'fl', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: WHITE }, o: { a: 0, k: 100 }, w: { a: 0, k: 3 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'CheckStroke',
          it: [
            {
              ty: 'sh',
              d: 1,
              ks: {
                a: 0,
                k: {
                  i: [[0, 0], [0, 0], [0, 0]],
                  o: [[0, 0], [0, 0], [0, 0]],
                  v: [[-6, 0], [-1, 5], [7, -4]],
                  c: false,
                },
              },
              nm: 'Check',
            },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 3.5 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
      bm: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'HouseCard',
      sr: 1,
      ks: {
        o: FULL_OPACITY,
        r: STATIC_ROT,
        p: { a: 0, k: [78, 86, 0], ix: 2 },
        a: STATIC_ANCHOR,
        s: STATIC_SCALE,
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          nm: 'Walls',
          it: [
            { ty: 'rc', d: 1, p: { a: 0, k: [0, 12] }, s: { a: 0, k: [52, 40] }, r: { a: 0, k: 7 }, nm: 'WallsRect' },
            { ty: 'fl', c: { a: 0, k: WHITE }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 4.5 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'Roof',
          it: [
            {
              ty: 'sh',
              d: 1,
              ks: {
                a: 0,
                k: {
                  i: [[0, 0], [0, 0], [0, 0]],
                  o: [[0, 0], [0, 0], [0, 0]],
                  v: [[-34, -6], [0, -32], [34, -6]],
                  c: true,
                },
              },
              nm: 'RoofPath',
            },
            { ty: 'fl', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 4 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'Window',
          it: [
            { ty: 'rc', d: 1, p: { a: 0, k: [11, 12] }, s: { a: 0, k: [13, 13] }, r: { a: 0, k: 3 }, nm: 'Win' },
            { ty: 'fl', c: { a: 0, k: ROSE_TINT }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 2 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'Door',
          it: [
            { ty: 'rc', d: 1, p: { a: 0, k: [-9, 20] }, s: { a: 0, k: [14, 22] }, r: { a: 0, k: 3 }, nm: 'Door' },
            { ty: 'fl', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            baseTransform(),
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
      bm: 0,
    },
    {
      ddd: 0,
      ind: 3,
      ty: 4,
      nm: 'Halo',
      sr: 1,
      ks: {
        o: FULL_OPACITY,
        r: STATIC_ROT,
        p: { a: 0, k: [80, 82, 0], ix: 2 },
        a: STATIC_ANCHOR,
        s: pulseScale(95, 103),
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          nm: 'HaloCircle',
          it: [
            { ty: 'el', d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [124, 124] }, nm: 'Ring' },
            { ty: 'fl', c: { a: 0, k: ROSE_TINT }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, w: { a: 0, k: 2 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
      bm: 0,
    },
  ],
};

/** Gentle pulsing wifi-slash & radar ring for Offline page. */
export const LOTTIE_OFFLINE_SIGNAL = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 90,
  w: 160,
  h: 160,
  nm: 'CariKostKita-Offline',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'WifiSlash',
      sr: 1,
      ks: {
        o: FULL_OPACITY,
        r: STATIC_ROT,
        p: { a: 0, k: [80, 82, 0], ix: 2 },
        a: STATIC_ANCHOR,
        s: STATIC_SCALE,
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          nm: 'ArcOuter',
          it: [
            {
              ty: 'sh',
              d: 1,
              ks: {
                a: 0,
                k: {
                  i: [[0, 0], [-14, 0], [0, 0]],
                  o: [[0, 0], [14, 0], [0, 0]],
                  v: [[-30, -6], [0, -24], [30, -6]],
                  c: false,
                },
              },
              nm: 'OuterArc',
            },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 5 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'ArcInner',
          it: [
            {
              ty: 'sh',
              d: 1,
              ks: {
                a: 0,
                k: {
                  i: [[0, 0], [-8, 0], [0, 0]],
                  o: [[0, 0], [8, 0], [0, 0]],
                  v: [[-18, 6], [0, -4], [18, 6]],
                  c: false,
                },
              },
              nm: 'InnerArc',
            },
            { ty: 'st', c: { a: 0, k: MAROON }, o: { a: 0, k: 100 }, w: { a: 0, k: 5 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'Dot',
          it: [
            { ty: 'el', d: 1, p: { a: 0, k: [0, 22] }, s: { a: 0, k: [12, 12] }, nm: 'Dot' },
            { ty: 'fl', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            baseTransform(),
          ],
        },
        {
          ty: 'gr',
          nm: 'Slash',
          it: [
            {
              ty: 'sh',
              d: 1,
              ks: {
                a: 0,
                k: { i: [[0, 0], [0, 0]], o: [[0, 0], [0, 0]], v: [[-26, -24], [26, 26]], c: false },
              },
              nm: 'SlashPath',
            },
            { ty: 'st', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, w: { a: 0, k: 5.5 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
      bm: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'SignalPulse',
      sr: 1,
      ks: {
        o: pulseOpacity(100, 45),
        r: STATIC_ROT,
        p: { a: 0, k: [80, 80, 0], ix: 2 },
        a: STATIC_ANCHOR,
        s: pulseScale(88, 106),
      },
      ao: 0,
      shapes: [
        {
          ty: 'gr',
          nm: 'Ring',
          it: [
            { ty: 'el', d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [116, 116] }, nm: 'Ring' },
            { ty: 'fl', c: { a: 0, k: ROSE_TINT }, o: { a: 0, k: 100 }, r: 1, nm: 'Fill' },
            { ty: 'st', c: { a: 0, k: GOLD }, o: { a: 0, k: 100 }, w: { a: 0, k: 2 }, lc: 2, lj: 2, nm: 'Stroke' },
            baseTransform(),
          ],
        },
      ],
      ip: 0,
      op: 90,
      st: 0,
      bm: 0,
    },
  ],
};
