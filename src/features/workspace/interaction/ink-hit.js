/*
 * ========================================================
 * ONE PLACE THAT WALKS A SET OF RELEVANT INK POINTS
 * ========================================================
 *
 * A hit test and a box selection both ask the same question in two forms:
 *
 *   CLICK   is the pointer ON any of the ink?   - a POINT
 *   BOX     does the rectangle CROSS any of it? - a RECTANGLE
 *
 * Both answers come from ONE list of points - the points a feature is DRAWN
 * through - so the two can never disagree about where a feature is. The list is
 * the SELECTION BOX's own (`selectionBounds`), which is measured from the ink the
 * canvas paints, so a feature that can be boxed is a feature that can be
 * clicked, and a click lands exactly where the frame is drawn.
 *
 * WHY A LIST OF POINTS AND NOT A BOX. A selection box is the rectangle ROUND the
 * ink, and its interior is mostly empty for anything that is not a filled shape:
 * the middle of a beam's frame is not the beam, the middle of a moment's square
 * is not the arc, and the diagonal of a sloping line's box is nowhere near the
 * line. So the ink is walked as a SET - every point, and every SEGMENT between
 * consecutive points - and the click tests the distance to the nearest of them
 * while the box tests whether any of them falls inside it.
 *
 * CONSECUTIVE POINTS ARE TREATED AS JOINED, which is right for every producer
 * here: an outline's points are in order, a span's are its two ends, and a pair
 * of independent extremes (a box's minimum and maximum corner) spans the same
 * rectangle the box does. Nothing is invented - the points are the ones the
 * selection frame is drawn round.
 *
 * THE TOLERANCE IS NEVER APPLIED TO GEOMETRY. A click is "within a few screen
 * pixels of the ink", which is an aim allowance; nothing here widens a line,
 * grows a symbol or moves a point. The tolerance is passed in drawing units by
 * the caller, already divided by the zoom, so a thin line is as easy to hit at
 * 25% as at 400%.
 */

/*
 * THE DISTANCE FROM A POINT TO AN OPEN POLYLINE - the click test's measure.
 *
 * The nearest point on any segment, and the nearer end of a one-point list, so
 * a marker with a single ink point still answers with a real distance.
 */
export function distanceToInk(point, points) {
  if (
    !point ||
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    !Array.isArray(points) ||
    !points.length
  ) {
    return Infinity;
  }

  const valid = points.filter(
    (entry) => entry && Number.isFinite(entry.x) && Number.isFinite(entry.y),
  );

  if (!valid.length) {
    return Infinity;
  }

  if (valid.length === 1) {
    return Math.hypot(point.x - valid[0].x, point.y - valid[0].y);
  }

  let nearest = Infinity;

  for (let index = 1; index < valid.length; index += 1) {
    nearest = Math.min(
      nearest,
      distanceToSegment(point, valid[index - 1], valid[index]),
    );

    if (nearest === 0) {
      return 0;
    }
  }

  return nearest;
}

/*
 * WHETHER THE INK MEETS A SELECTION RECTANGLE.
 *
 * True when any ink point is inside the rectangle, or when any segment between
 * consecutive ink points crosses one of its edges - so a rectangle drawn over
 * the MIDDLE of a long line takes it even though both its ends are outside, and
 * a rectangle entirely within a closed outline takes it through the closing
 * edge. That is "any part of the visible geometry intersects the rectangle".
 */
export function inkIntersectsBox(points, box) {
  if (
    !Array.isArray(points) ||
    !points.length ||
    !box ||
    !Number.isFinite(box.minX) ||
    !Number.isFinite(box.maxX) ||
    !Number.isFinite(box.minY) ||
    !Number.isFinite(box.maxY)
  ) {
    return false;
  }

  const valid = points.filter(
    (entry) => entry && Number.isFinite(entry.x) && Number.isFinite(entry.y),
  );

  if (!valid.length) {
    return false;
  }

  const inside = (entry) =>
    entry.x >= box.minX &&
    entry.x <= box.maxX &&
    entry.y >= box.minY &&
    entry.y <= box.maxY;

  if (valid.some(inside)) {
    return true;
  }

  if (valid.length < 2) {
    return false;
  }

  const edges = [
    [
      { x: box.minX, y: box.maxY },
      { x: box.maxX, y: box.maxY },
    ],
    [
      { x: box.maxX, y: box.maxY },
      { x: box.maxX, y: box.minY },
    ],
    [
      { x: box.maxX, y: box.minY },
      { x: box.minX, y: box.minY },
    ],
    [
      { x: box.minX, y: box.minY },
      { x: box.minX, y: box.maxY },
    ],
  ];

  for (let index = 1; index < valid.length; index += 1) {
    const from = valid[index - 1];
    const to = valid[index];

    if (edges.some(([start, end]) => segmentsCross(from, to, start, end))) {
      return true;
    }
  }

  return false;
}

/* The distance from a point to a straight segment. */
export function distanceToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;

  const lengthSquared = dx * dx + dy * dy;

  if (!(lengthSquared > 1e-18)) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }

  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared,
    ),
  );

  return Math.hypot(point.x - (start.x + dx * t), point.y - (start.y + dy * t));
}

/* Whether two straight segments share any point - including touching ends. */
function segmentsCross(a, b, c, d) {
  const cross = (origin, first, second) =>
    (first.x - origin.x) * (second.y - origin.y) -
    (first.y - origin.y) * (second.x - origin.x);

  const sign = (value) => (Math.abs(value) < 1e-12 ? 0 : value > 0 ? 1 : -1);

  const onSegment = (origin, point, end) =>
    point.x >= Math.min(origin.x, end.x) - 1e-9 &&
    point.x <= Math.max(origin.x, end.x) + 1e-9 &&
    point.y >= Math.min(origin.y, end.y) - 1e-9 &&
    point.y <= Math.max(origin.y, end.y) + 1e-9;

  const first = sign(cross(a, b, c));
  const second = sign(cross(a, b, d));
  const third = sign(cross(c, d, a));
  const fourth = sign(cross(c, d, b));

  if (
    first !== 0 &&
    second !== 0 &&
    first !== second &&
    third !== 0 &&
    fourth !== 0 &&
    third !== fourth
  ) {
    return true;
  }

  if (first === 0 && onSegment(a, c, b)) return true;
  if (second === 0 && onSegment(a, d, b)) return true;
  if (third === 0 && onSegment(c, a, d)) return true;
  if (fourth === 0 && onSegment(c, b, d)) return true;

  return false;
}

export default {
  distanceToInk,
  inkIntersectsBox,
  distanceToSegment,
};
