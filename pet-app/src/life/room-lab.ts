// Development only: one room by itself. ?theme=&floor=&hour=&pet=&size=&snow=&turn=&zoom=&edit=
import { ROOM_SIZES } from '../../lib/room-rules.mjs';
import { Controls } from './controls';
import { Room } from './room';
import { Stage } from './stage';
const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d;
const { catalog, placements } = await (await fetch('/pet/dev-catalog.json')).json(), theme = get('theme', 'sunny-oak');
const host = document.querySelector<HTMLElement>('#host')!, stage = new Stage(host), quiet = () => {}; let controls: Controls;
const room = new Room(stage, { catalog, size: ROOM_SIZES[+get('size', '0')], wall: theme, floor: get('floor', theme), placements: placements[theme] ?? [], pet: { speciesId: get('pet', 'sunny-golden-retriever'), stage: 1, equippedWearables: [] }, hour: () => +get('hour', '11'), snow: +get('snow', '0') },
  { sound: quiet, music: quiet, use: k => console.log('use', k), hint: t => console.log('hint', t), changed: quiet, selected: quiet, refused: w => console.log('refused', w), full: () => console.log('full') });
await room.load(quiet); room.turn = +get('turn', '0'); room.zoom = +get('zoom', '1'); if (get('edit', '')) room.setEditing(true);
stage.show(room); await stage.warm(room); controls = new Controls(stage.renderer.domElement, host, { tap: p => room.tap(p), zoom: k => room.zoomBy(k), act: () => room.act(), turn: b => room.rotate(b), press: p => room.press(p), drag: p => room.drag(p), drop: () => room.drop() }); room.steer = () => controls.read(); stage.start();
Object.assign(window, { room, stage, __done: true });
