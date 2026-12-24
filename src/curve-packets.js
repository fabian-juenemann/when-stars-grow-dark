// The light curves of the study travel in small packets. A visit to one star asks for about forty of them, not for all.
// Nearly all Gaia numbers are multiples of 128, so a power of two would put them into one packet. A prime spreads them.
export const CURVE_PACKETS = 61;
/** The packet that holds a star, -1 for a place without a Gaia number. */
export const packetOf = id => /^\d{6,}$/.test(id) ? Number(String(id).slice(-6)) % CURVE_PACKETS : -1;
export const packetFile = n => `curves/${String(n).padStart(2, '0')}.json`;
/** Every packet of the whole table, for the build. */
export function curvePackets(stars) {
  const packets = Array.from({ length: CURVE_PACKETS }, () => ({ stars: {} }));
  for (const [id, curve] of Object.entries(stars)) {
    const packet = packets[packetOf(id)];
    if (!packet) throw Error('No packet for ' + id);
    packet.stars[id] = curve;
  }
  return packets;
}
