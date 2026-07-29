import type { Quaternion, Vec3 } from "./types";

export const IDENTITY_QUATERNION: Quaternion = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  w: 1,
});

export function normalizeQuaternion(q: Quaternion): Quaternion {
  const length = Math.hypot(q.x, q.y, q.z, q.w);
  if (length < Number.EPSILON) return IDENTITY_QUATERNION;
  return {
    x: q.x / length,
    y: q.y / length,
    z: q.z / length,
    w: q.w / length,
  };
}

/** Hamilton product. The returned rotation applies `b`, then `a`. */
export function multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion {
  return normalizeQuaternion({
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  });
}

export function quaternionFromAxisAngle(axis: Vec3, angle: number): Quaternion {
  const length = Math.hypot(axis[0], axis[1], axis[2]);
  if (length < Number.EPSILON || Math.abs(angle) < Number.EPSILON) {
    return IDENTITY_QUATERNION;
  }
  const half = angle / 2;
  const scale = Math.sin(half) / length;
  return normalizeQuaternion({
    x: axis[0] * scale,
    y: axis[1] * scale,
    z: axis[2] * scale,
    w: Math.cos(half),
  });
}

export function rotateVector(vector: Vec3, q: Quaternion): Vec3 {
  const normalized = normalizeQuaternion(q);
  const { x: qx, y: qy, z: qz, w: qw } = normalized;
  const [x, y, z] = vector;

  const ix = qw * x + qy * z - qz * y;
  const iy = qw * y + qz * x - qx * z;
  const iz = qw * z + qx * y - qy * x;
  const iw = -qx * x - qy * y - qz * z;

  return [
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ];
}

export function quaternionFromEuler(x: number, y: number, z: number): Quaternion {
  const qx = quaternionFromAxisAngle([1, 0, 0], x);
  const qy = quaternionFromAxisAngle([0, 1, 0], y);
  const qz = quaternionFromAxisAngle([0, 0, 1], z);
  return multiplyQuaternions(qz, multiplyQuaternions(qy, qx));
}

export const DEFAULT_CANONICAL_ORIENTATION: Quaternion = Object.freeze(
  quaternionFromEuler(-Math.PI / 12, Math.PI / 9, 0),
);
