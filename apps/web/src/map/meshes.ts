import type { AircraftClass } from '@flight-tracker/shared';

/**
 * Procedural, flat-shaded low-poly aircraft. Parts are authored with the nose along +y and the
 * right wing along +x (metres), then remapped so the nose points along +x as deck.gl's
 * yaw/pitch/roll convention expects.
 */
type V3 = [number, number, number];

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

class Builder {
  positions: number[] = [];
  normals: number[] = [];

  tri(a: V3, b: V3, c: V3, inside: V3): void {
    let n = cross(sub(b, a), sub(c, a));
    const len = Math.hypot(n[0], n[1], n[2]);
    if (len < 1e-9) return;
    n = [n[0] / len, n[1] / len, n[2] / len];
    const centroid: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    if (dot(n, sub(centroid, inside)) < 0) {
      [b, c] = [c, b];
      n = [-n[0], -n[1], -n[2]];
    }
    for (const p of [a, b, c]) {
      this.positions.push(...p);
      this.normals.push(...n);
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, inside: V3): void {
    this.tri(a, b, c, inside);
    this.tri(a, c, d, inside);
  }

  /** Lofted tube along y through stations [y, radius]. */
  tube(stations: Array<[number, number]>, cx = 0, cz = 0, sides = 8, squash = 1): this {
    const ring = (y: number, r: number): V3[] =>
      Array.from({ length: sides }, (_, i) => {
        const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
        return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r * squash] as V3;
      });
    for (let s = 0; s < stations.length - 1; s++) {
      const [y0, r0] = stations[s]!;
      const [y1, r1] = stations[s + 1]!;
      const a = ring(y0, r0);
      const b = ring(y1, r1);
      const inside: V3 = [cx, (y0 + y1) / 2, cz];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.quad(a[i]!, a[j]!, b[j]!, b[i]!, inside);
      }
    }
    const cap = (idx: number, toward: number) => {
      const [y, r] = stations[idx]!;
      if (r <= 0.01) return;
      const pts = ring(y, r);
      const c: V3 = [cx, y, cz];
      const inside: V3 = [cx, y + toward * 0.01, cz];
      for (let i = 0; i < sides; i++) this.tri(c, pts[i]!, pts[(i + 1) % sides]!, inside);
    };
    cap(0, 1);
    cap(stations.length - 1, -1);
    return this;
  }

  /** Extrudes a convex mid-surface polygon by `thickness` along `axis`. */
  plate(points: V3[], thickness: number, axis: V3 = [0, 0, 1], mirrorX = false): this {
    const build = (pts: V3[]) => {
      const h: V3 = [(axis[0] * thickness) / 2, (axis[1] * thickness) / 2, (axis[2] * thickness) / 2];
      const top = pts.map((p) => [p[0] + h[0], p[1] + h[1], p[2] + h[2]] as V3);
      const bot = pts.map((p) => [p[0] - h[0], p[1] - h[1], p[2] - h[2]] as V3);
      const inside = pts.reduce<V3>(
        (acc, p) => [acc[0] + p[0] / pts.length, acc[1] + p[1] / pts.length, acc[2] + p[2] / pts.length],
        [0, 0, 0],
      );
      for (let i = 1; i < pts.length - 1; i++) {
        this.tri(top[0]!, top[i]!, top[i + 1]!, inside);
        this.tri(bot[0]!, bot[i]!, bot[i + 1]!, inside);
      }
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length;
        this.quad(top[i]!, top[j]!, bot[j]!, bot[i]!, inside);
      }
    };
    build(points);
    if (mirrorX) build(points.map((p) => [-p[0], p[1], p[2]] as V3));
    return this;
  }

  box(c: V3, s: V3): this {
    const [x, y, z] = c;
    const [hx, hy, hz] = [s[0] / 2, s[1] / 2, s[2] / 2];
    const p = (i: number, j: number, k: number): V3 => [x + i * hx, y + j * hy, z + k * hz];
    const faces: Array<[V3, V3, V3, V3]> = [
      [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)],
      [p(-1, -1, -1), p(1, -1, -1), p(1, 1, -1), p(-1, 1, -1)],
      [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)],
      [p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)],
      [p(-1, -1, -1), p(-1, 1, -1), p(-1, 1, 1), p(-1, -1, 1)],
      [p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1)],
    ];
    for (const f of faces) this.quad(f[0], f[1], f[2], f[3], c);
    return this;
  }

  /** Thin disc (propeller / rotor blur) in the plane perpendicular to `axis`. */
  disc(c: V3, r: number, axis: 'x' | 'y' | 'z', thickness = 0.05, segs = 14): this {
    const pts: V3[] = Array.from({ length: segs }, (_, i) => {
      const a = (i / segs) * Math.PI * 2;
      const u = Math.cos(a) * r;
      const v = Math.sin(a) * r;
      if (axis === 'y') return [c[0] + u, c[1], c[2] + v];
      if (axis === 'x') return [c[0], c[1] + u, c[2] + v];
      return [c[0] + u, c[1] + v, c[2]];
    });
    const ax: V3 = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
    return this.plate(pts, thickness, ax);
  }

  sphere(c: V3, r: number, lat = 7, lon = 12, stretch = 1): this {
    const pt = (i: number, j: number): V3 => {
      const th = (i / lat) * Math.PI;
      const ph = (j / lon) * Math.PI * 2;
      return [
        c[0] + r * Math.sin(th) * Math.cos(ph),
        c[1] + r * Math.sin(th) * Math.sin(ph),
        c[2] + r * stretch * Math.cos(th),
      ];
    };
    for (let i = 0; i < lat; i++)
      for (let j = 0; j < lon; j++) this.quad(pt(i, j), pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), c);
    return this;
  }
}

export interface MeshData {
  attributes: {
    positions: { value: Float32Array; size: 3 };
    normals: { value: Float32Array; size: 3 };
    texCoords: { value: Float32Array; size: 2 };
  };
}

/** Converts to deck.gl axes (nose +x, left +y) and scales so the model's length is 1 unit. */
function finish(b: Builder, opts: { length?: number; center?: [number, number] } = {}): MeshData {
  const n = b.positions.length / 3;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = b.positions[i * 3 + 1]!;
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const length = opts.length ?? maxY - minY;
  const [cx, cy] = opts.center ?? [0, (minY + maxY) / 2];
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const x = b.positions[i * 3]! - cx;
    const y = b.positions[i * 3 + 1]! - cy;
    const z = b.positions[i * 3 + 2]!;
    pos[i * 3] = y / length;
    pos[i * 3 + 1] = -x / length;
    pos[i * 3 + 2] = z / length;
    nrm[i * 3] = b.normals[i * 3 + 1]!;
    nrm[i * 3 + 1] = -b.normals[i * 3]!;
    nrm[i * 3 + 2] = b.normals[i * 3 + 2]!;
  }
  return {
    attributes: {
      positions: { value: pos, size: 3 },
      normals: { value: nrm, size: 3 },
      texCoords: { value: new Float32Array(n * 2), size: 2 },
    },
  };
}

function jet(): MeshData {
  return finish(
    new Builder()
      .tube([
        [-19, 0.3],
        [-17, 1],
        [-12, 1.9],
        [12, 2],
        [16, 1.7],
        [18.5, 1],
        [20, 0.15],
      ])
      .plate(
        [
          [1.9, 4, -0.8],
          [17, -6, 0.6],
          [17, -8.2, 0.6],
          [1.9, -4, -0.8],
        ],
        0.5,
        [0, 0, 1],
        true,
      )
      .tube(
        [
          [-1.2, 0.85],
          [-0.5, 1.15],
          [4, 1.15],
          [4.8, 0.8],
        ],
        7,
        -1.9,
      )
      .tube(
        [
          [-1.2, 0.85],
          [-0.5, 1.15],
          [4, 1.15],
          [4.8, 0.8],
        ],
        -7,
        -1.9,
      )
      .plate(
        [
          [0.6, -13.5, 0.6],
          [6.5, -17.5, 0.9],
          [6.5, -19, 0.9],
          [0.6, -17.5, 0.6],
        ],
        0.35,
        [0, 0, 1],
        true,
      )
      .plate(
        [
          [0, -12.5, 1.6],
          [0, -17.5, 7.5],
          [0, -19.6, 7.5],
          [0, -19, 1.2],
        ],
        0.4,
        [1, 0, 0],
      ),
  );
}

function turboprop(): MeshData {
  return finish(
    new Builder()
      .tube([
        [-13, 0.25],
        [-11, 0.8],
        [-6, 1.35],
        [8, 1.4],
        [11, 1],
        [13, 0.2],
      ])
      .plate(
        [
          [1.3, 3.2, 1.2],
          [14, 2.6, 1.4],
          [14, 0.8, 1.4],
          [1.3, 0, 1.2],
        ],
        0.35,
        [0, 0, 1],
        true,
      )
      .tube(
        [
          [-1.5, 0.4],
          [0.5, 0.75],
          [5.5, 0.75],
          [6.5, 0.35],
        ],
        4.8,
        0.8,
      )
      .tube(
        [
          [-1.5, 0.4],
          [0.5, 0.75],
          [5.5, 0.75],
          [6.5, 0.35],
        ],
        -4.8,
        0.8,
      )
      .disc([4.8, 6.6, 0.8], 2, 'y')
      .disc([-4.8, 6.6, 0.8], 2, 'y')
      .plate(
        [
          [0.3, -10.5, 4.6],
          [3.8, -11.5, 4.6],
          [3.8, -12.8, 4.6],
          [0.3, -12.6, 4.6],
        ],
        0.25,
        [0, 0, 1],
        true,
      )
      .plate(
        [
          [0, -8.5, 1.1],
          [0, -11.2, 4.8],
          [0, -12.8, 4.8],
          [0, -12.8, 1],
        ],
        0.3,
        [1, 0, 0],
      ),
  );
}

function light(): MeshData {
  return finish(
    new Builder()
      .tube([
        [-4.5, 0.15],
        [-3.5, 0.35],
        [0, 0.6],
        [2.6, 0.65],
        [3.6, 0.45],
        [4, 0.2],
      ])
      .plate(
        [
          [0.6, 1.4, 0.8],
          [5.5, 1.3, 0.85],
          [5.5, 0, 0.85],
          [0.6, -0.1, 0.8],
        ],
        0.15,
        [0, 0, 1],
        true,
      )
      .plate(
        [
          [0.15, -3.4, 0.2],
          [1.8, -3.6, 0.2],
          [1.8, -4.3, 0.2],
          [0.15, -4.4, 0.2],
        ],
        0.1,
        [0, 0, 1],
        true,
      )
      .plate(
        [
          [0, -3.2, 0.4],
          [0, -4.1, 1.5],
          [0, -4.6, 1.5],
          [0, -4.5, 0.3],
        ],
        0.12,
        [1, 0, 0],
      )
      .disc([0, 4.05, 0], 1, 'y', 0.03),
  );
}

function glider(): MeshData {
  return finish(
    new Builder()
      .tube([
        [-4, 0.12],
        [-3, 0.22],
        [1, 0.45],
        [2.6, 0.35],
        [3.4, 0.08],
      ])
      .plate(
        [
          [0.4, 0.9, 0.3],
          [9, 0.5, 0.6],
          [9, 0, 0.6],
          [0.4, -0.2, 0.3],
        ],
        0.1,
        [0, 0, 1],
        true,
      )
      .plate(
        [
          [0, -2.9, 1.3],
          [1.3, -3.1, 1.3],
          [1.3, -3.6, 1.3],
          [0, -3.7, 1.3],
        ],
        0.06,
        [0, 0, 1],
        true,
      )
      .plate(
        [
          [0, -2.8, 0.2],
          [0, -3.4, 1.35],
          [0, -3.8, 1.35],
          [0, -3.9, 0.1],
        ],
        0.08,
        [1, 0, 0],
      ),
  );
}

function fighter(): MeshData {
  return finish(
    new Builder()
      .tube([
        [-8, 0.5],
        [-6, 0.9],
        [3, 0.9],
        [6, 0.55],
        [8.5, 0.05],
      ])
      .plate(
        [
          [0.6, 2.5, 0],
          [5.5, -5, 0],
          [5.5, -6, 0],
          [0.6, -6.5, 0],
        ],
        0.2,
        [0, 0, 1],
        true,
      )
      .plate(
        [
          [0.6, -6, 0],
          [3.2, -7.5, 0],
          [3.2, -8, 0],
          [0.6, -8, 0],
        ],
        0.15,
        [0, 0, 1],
        true,
      )
      .plate(
        [
          [1.2, -3.5, 0.6],
          [1.6, -6.2, 3],
          [1.6, -7, 3],
          [1.2, -7.2, 0.6],
        ],
        0.15,
        [1, 0, 0],
        true,
      ),
  );
}

const HELI_LENGTH = 15;
const HELI_CENTER: [number, number] = [0, 1.6];

function heli(): MeshData {
  return finish(
    new Builder()
      .tube(
        [
          [-1.5, 0.3],
          [-0.8, 1.2],
          [1.5, 1.5],
          [3.5, 1.3],
          [4.6, 0.7],
          [5, 0.1],
        ],
        0,
        0.4,
      )
      .tube(
        [
          [-9, 0.18],
          [-1, 0.45],
        ],
        0,
        0.7,
        6,
      )
      .plate(
        [
          [0, -8, 0.6],
          [0, -9, 2.2],
          [0, -9.6, 2.2],
          [0, -9.4, 0.4],
        ],
        0.12,
        [1, 0, 0],
      )
      .disc([0.35, -9.2, 1.5], 0.9, 'x', 0.03)
      .box([1.1, 1.5, -1.3], [0.12, 5.5, 0.12])
      .box([-1.1, 1.5, -1.3], [0.12, 5.5, 0.12])
      .box([0, 1.6, 2.1], [0.25, 0.25, 0.6]),
    { length: HELI_LENGTH, center: HELI_CENTER },
  );
}

/** Two-blade main rotor, authored in the helicopter's frame so it shares its scale and hub. */
function rotor(): MeshData {
  return finish(
    new Builder()
      .box([0, 1.6, 2.45], [0.45, 11, 0.06])
      .box([0, 1.6, 2.45], [11, 0.45, 0.06])
      .disc([0, 1.6, 2.45], 5.6, 'z', 0.01, 24),
    { length: HELI_LENGTH, center: HELI_CENTER },
  );
}

function balloon(): MeshData {
  return finish(new Builder().sphere([0, 0, 3.6], 3, 7, 12, 1.15).box([0, 0, -0.5], [1, 1, 0.8]), {
    length: 6,
  });
}

function drone(): MeshData {
  const b = new Builder().box([0, 0, 0], [0.4, 0.4, 0.15]);
  for (const [sx, sy] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ] as const) {
    const t = 0.05;
    b.plate(
      [
        [sx * 0.1 - sy * t, sy * 0.1 + sx * t, 0],
        [sx * 0.6 - sy * t, sy * 0.6 + sx * t, 0],
        [sx * 0.6 + sy * t, sy * 0.6 - sx * t, 0],
        [sx * 0.1 + sy * t, sy * 0.1 - sx * t, 0],
      ],
      0.05,
    );
    b.disc([sx * 0.62, sy * 0.62, 0.08], 0.38, 'z', 0.02);
  }
  return finish(b);
}

function ground(): MeshData {
  return finish(new Builder().box([0, 0, 0.75], [1.9, 4.6, 1.5]).box([0, -0.4, 1.7], [1.7, 2.4, 0.5]));
}

export type MeshKind =
  'jet' | 'turboprop' | 'light' | 'glider' | 'fighter' | 'heli' | 'balloon' | 'drone' | 'ground';

export const MESH_FOR_CLASS: Record<AircraftClass, MeshKind> = {
  widebody: 'jet',
  narrowbody: 'jet',
  regional: 'jet',
  bizjet: 'jet',
  turboprop: 'turboprop',
  light: 'light',
  glider: 'glider',
  fighter: 'fighter',
  helicopter: 'heli',
  balloon: 'balloon',
  drone: 'drone',
  ground: 'ground',
  unknown: 'jet',
};

/** Typical real-world length per class (metres). */
export const REAL_LENGTH_M: Record<AircraftClass, number> = {
  widebody: 65,
  narrowbody: 39,
  regional: 30,
  bizjet: 20,
  turboprop: 26,
  light: 8.5,
  glider: 8,
  fighter: 17,
  helicopter: 15,
  balloon: 20,
  drone: 1.5,
  ground: 6,
  unknown: 30,
};

let meshes: (Record<MeshKind, MeshData> & { rotor: MeshData }) | undefined;

export function getMeshes(): Record<MeshKind, MeshData> & { rotor: MeshData } {
  meshes ??= {
    jet: jet(),
    turboprop: turboprop(),
    light: light(),
    glider: glider(),
    fighter: fighter(),
    heli: heli(),
    rotor: rotor(),
    balloon: balloon(),
    drone: drone(),
    ground: ground(),
  };
  return meshes;
}
