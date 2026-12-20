'use strict';
/**
 * What a class shares to ride in: two hot-air balloons, two robots, three cars and four snowmobiles (src/coast3d/rides/fleet.ts has the
 * same names). One pupil at a time has each. Left standing for REST_MS, or held without moving for as long, it goes
 * back to where it belongs.
 */
const RIDES = ['balloon-town', 'balloon-sky', 'robot-red', 'robot-blue', 'car-blue', 'car-stripe', 'car-race',
  'sled-red', 'sled-blue', 'sled-green', 'sled-gold'];
const asked = Number(process.env.BUIO_RIDE_REST_MS);
const REST_MS = process.env.NODE_ENV !== 'production' && asked > 0 ? asked : 5 * 60 * 1000;

class Rides {
  constructor() {
    /** Only what is not standing empty at home: id -> { rider, at: [x, y, z, heading] | null, since }. */
    this.out = new Map();
  }

  row(id) {
    const ride = this.out.get(id);
    return { id, rider: ride?.rider?.id ?? null, name: ride?.rider?.name ?? null, at: ride?.at ?? null };
  }

  rows() { return [...this.out.keys()].map(id => this.row(id)); }

  of(player) {
    for (const [id, ride] of this.out) if (ride.rider === player) return id;
    return null;
  }

  /** One pupil, one ride; a ride somebody is in is refused, with that pupil's name. */
  take(id, player, at, now = Date.now()) {
    if (!RIDES.includes(id)) return { ok: false };
    const ride = this.out.get(id);
    if (ride?.rider && ride.rider !== player) return { ok: false, by: ride.rider.name };
    const before = this.of(player);
    if (before && before !== id) this.leave(player, null, now);
    this.out.set(id, { rider: player, at: at ?? ride?.at ?? null, since: now });
    return { ok: true, left: before && before !== id ? before : null };
  }

  /** The rider has moved: the ride stands wherever its rider last was. */
  move(player, at, now = Date.now()) {
    const id = this.of(player);
    if (!id) return false;
    const ride = this.out.get(id);
    ride.at = at;
    ride.since = now;
    return true;
  }

  leave(player, at, now = Date.now()) {
    const id = this.of(player);
    if (!id) return null;
    const ride = this.out.get(id);
    if (at) ride.at = at;
    // Whoever vanishes out of a robot in mid-air does not leave it hanging there: it goes home.
    else if (ride.at?.[4] === 1) ride.at = null;
    ride.rider = null;
    ride.since = now;
    if (!ride.at) this.out.delete(id);
    return id;
  }

  /** Those whose time is up go home. Returns [id, the pupil who was still sitting in it, if any]. */
  rest(now = Date.now()) {
    const home = [];
    for (const [id, ride] of this.out) if (now - ride.since >= REST_MS) {
      home.push([id, ride.rider]);
      this.out.delete(id);
    }
    return home;
  }
}

module.exports = { Rides, RIDES, REST_MS };
