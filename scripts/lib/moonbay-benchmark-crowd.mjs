// These pupils only exist in the frame benchmark's throwaway class.
// Use the real coast socket path, outfit validation and distance limits.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { catalog } = require('../../pet-app/lib/catalog.js');
const { io } = require('../../whiteboard-app/client/node_modules/socket.io-client');
const outfits = [
  [1,4,5,9,11], [2,4,6,10,12], [1,4,7,9,12], [2,4,8,10,11],
  [13,4,15,17,18,19], [14,4,16,17,18,20],
].map(set => set.map(n => 'gear-' + String(n).padStart(2, '0')));
const students = catalog.wearablePetIds.map((speciesId, i) => ({ speciesId, studentId: 'C' + i }));

export function addClassmates(db) {
  const now = new Date().toISOString();
  for (const [i, { speciesId, studentId }] of students.entries()) {
    const petId = 'pet-' + studentId;
    db.users.push({ ...db.users[0], studentid: studentId, name: '同學' + (i+1) });
    db.petLifeStates.push({ ...db.petLifeStates[0], studentId });
    db.petInstances.push({ ...db.petInstances[0], studentId, petId, speciesId, createdAt: now, updatedAt: now });
    (db.petProfiles ??= []).push({ studentId, activePetId: petId, starterEggClaimed: true, eggPity: 0, stardust: 0 });
    (db.petWallets ??= []).push({ studentId, balance: 0 });
    (db.petRoomLayouts ??= []).push({ studentId, themeId: 'sunny-oak', visibility: 'private', placements: [], updatedAt: now });
    for (const item of catalog.wearables) (db.petInventory ??= []).push({ studentId, itemId: item.id, quantity: 1 });
  }
}

export async function movingClassmates(page, baseURL, errors) {
  const me = await page.evaluate(() => window.__moonbay3dPosition());
  const sockets = [];
  let timer;
  function leave() {
    clearInterval(timer);
    for (const socket of sockets) socket.disconnect();
  }
  try {
    const cookies = await Promise.all(students.map(async ({studentId}, i) => {
      const response = await fetch(baseURL + '/api/auth/login', {
        method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({studentId,password:'fixture'}),
      });
      assert.ok(response.ok, 'Classmate login failed');
      const cookie = response.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
      const dressed = await fetch(baseURL + '/api/pet/pets/pet-' + studentId + '/outfit', {
        method:'PUT', headers:{'content-type':'application/json',cookie},
        body:JSON.stringify({wearableIds:outfits[i % outfits.length]}),
      });
      assert.ok(dressed.ok, 'Classmate outfit failed');
      return cookie;
    }));
    // Cross the nearest-neighbour cut-off repeatedly without leaving the square.
    const location = (i, t) => [
      me.x + (i % 5 - 2) * 1.55 + .38 * Math.sin(t+i), me.y,
      me.z - 2.2 - Math.floor(i/5) * 1.9 + .35 * Math.cos(t+i),
    ];
    const update = t => sockets.forEach((socket,i) => socket.emit('coast:position',location(i,t)));
    cookies.forEach((cookie,i) => {
      const socket = io(baseURL + '/pet-coast', {forceNew:true,transports:['websocket'],extraHeaders:{cookie}});
      socket.on('connect', () => socket.emit('coast:position',location(i,0)));
      socket.on('connect_error', e => errors.push('socket: ' + e.message));
      sockets.push(socket);
    });
    timer = setInterval(() => update(0),1000);
    await page.waitForFunction(() => window.__moonbay3dClassmates().length >= 5, null, {timeout:60000});
    await page.waitForTimeout(5000);
    clearInterval(timer);
    const start = Date.now();
    timer = setInterval(() => update((Date.now()-start)/310),95);
    await page.waitForTimeout(6000);
    assert.ok(sockets.every(socket => socket.connected), 'Missing classmates');
    return leave;
  } catch(error) {
    leave();
    throw error;
  }
}
