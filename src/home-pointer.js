// Places the pointer back to the Milky Way on its bearing, inside the free part of the page. All lengths
// are CSS pixels. The boxes already include half the pointer and a gap, so only its middle is compared.
export function placeHomePointer({ cx, cy, side, top, bottom, tag, cards = [] }, target, out = {}) {
  const dx = target.x - cx, dy = target.y - cy;
  // Travel inwards on the projected bearing, leaving an untouched point
  // exactly where the camera placed it. The ribbon only blocks its own span.
  let f = Math.max(0, Math.min(1, side / Math.max(1, Math.abs(dx)),
    dy < 0 ? (top - cy) / dy : dy > 0 ? (bottom - cy) / dy : 1));
  const x = cx + dx * f;
  if (x > tag.left && x < tag.right && cy + dy * f < tag.bottom) {
    const alongSide = dx ? ((dx > 0 ? tag.left : tag.right) - cx) / dx : 0;
    f = Math.max(0, alongSide, dy < 0 ? (tag.bottom - cy) / dy : 0);
  }
  const settle = () => {
    out.x = cx + dx * f;
    const roof = out.x > tag.left && out.x < tag.right ? Math.max(top, tag.bottom) : top;
    out.y = Math.min(bottom, Math.max(roof, cy + dy * f));
    return roof;
  };
  let roof = settle();
  for (const card of cards) {
    if (out.x <= card.left || out.x >= card.right || out.y <= card.top || out.y >= card.bottom) continue;
    // The last side that the bearing crosses on its way out from the middle is where it enters the card.
    const enter = Math.max(
      cx <= card.left ? (card.left - cx) / dx : cx >= card.right ? (card.right - cx) / dx : 0,
      cy <= card.top ? (card.top - cy) / dy : cy >= card.bottom ? (card.bottom - cy) / dy : 0);
    if (enter > 0 && enter < f) { f = enter; roof = settle(); }
    // A card over the middle of a phone, or a point that the bars had moved off its bearing, leaves the row above. A card
    // that hangs from the top leaves the row below.
    if (out.x > card.left && out.x < card.right && out.y > card.top && out.y < card.bottom) {
      out.y = card.top < roof && card.bottom <= bottom ? card.bottom : Math.max(roof, card.top);
    }
  }
  out.edge = !target.onScreen || f < 1;
  return out;
}
