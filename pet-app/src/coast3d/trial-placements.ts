export interface TrialPlacement {
  source: string;
  area: string;
  x: number;
  z: number;
  yaw: number;
  metres: number;
  measure?: 'width';
  ground?: 'deck';
  above?: string;
  collider?: 'box' | 'round';
  wander?: {
    radius: number;
    speed?: number;
    pause?: readonly [minSec: number, maxSec: number];
  };
}

// These imported models are staged in the internal island preview in metres.
// Positive model Z faces towards its viewing side.
export const TRIAL_MODELS = {
  'wooden-bell': {source:'play_done/wooden bell 3d model.glb',area:'garden',x:46.5,z:93.0,yaw:-.45,metres:1.65,collider:'box'},
  'wooden-signpost': {source:'play_done/wooden signpost 3d model.glb',area:'market',x:62,z:55,yaw:.55,metres:1.32,collider:'box'},
  'arcade-machine': {source:'play_done/arcade machine 3d model.glb',area:'market',x:83.1,z:52.0,yaw:-.52,metres:1.7,collider:'box'},
  'stone-platform': {source:'play_done/circular stone platform 3d model.glb',area:'market',x:72.6,z:49.1,yaw:.13,metres:3.7,measure:'width',collider:'round'},
  'stone-fountain': {source:'play_done/ornate stone fountain 3d model.glb',area:'garden',x:37.5,z:88.0,yaw:.14,metres:3.35,measure:'width',collider:'round'},
  'traditional-drum': {source:'play_done/traditional drum 3d model.glb',area:'market',x:72.6,z:49.1,yaw:.15,metres:1.65,measure:'width',above:'stone-platform',collider:'round'},
  'dock-otter': {source:'npc_done/otter character 3d model.glb',area:'marina',x:225.4,z:95.8,yaw:.69,metres:1.14,ground:'deck',collider:'round',wander:{radius:3.4,speed:.56,pause:[2.2,4.6]}},
  'rabbit-mailman': {source:'npc_done/rabbit mailman 3d model.glb',area:'village',x:139.4,z:149.1,yaw:1.15,metres:1.23,collider:'round',wander:{radius:5.2,speed:.74,pause:[2.0,4.2]}},
  'squirrel-scout': {source:'npc_done/squirrel scout 3d model.glb',area:'market',x:64.1,z:48.8,yaw:.36,metres:1.12,collider:'round',wander:{radius:4.5,speed:.70,pause:[2.0,4.2]}},
  'bear-explorer': {source:'npc_done/bear explorer 3d model.glb',area:'square',x:133.8,z:105.0,yaw:-.60,metres:1.4,collider:'round',wander:{radius:3.2,speed:.66,pause:[2.4,4.8]}},
  'garden-deer': {source:'npc_done/cute deer 3d model.glb',area:'garden',x:40.8,z:89.6,yaw:.52,metres:1.23,collider:'round',wander:{radius:4.2,speed:.68,pause:[2.2,4.6]}},
  'hedgehog-scout': {source:'npc_done/hedgehog scout 3d model.glb',area:'observatory',x:178.2,z:37.6,yaw:-.95,metres:1.12,collider:'round',wander:{radius:2.4,speed:.60,pause:[2.4,4.8]}},
  'corgi-baker': {source:'npc_done/corgi-baker.glb',area:'square',x:127.5,z:74.5,yaw:-2.45,metres:1.14,collider:'round',wander:{radius:4.6,speed:.62,pause:[2.0,4.4]}},
  'fox-painter': {source:'npc_done/fox-painter.glb',area:'square',x:104.6,z:97.4,yaw:.95,metres:1.22,collider:'round',wander:{radius:2.8,speed:.64,pause:[2.2,4.6]}},
  'cat-grocer': {source:'npc_done/cat-grocer.glb',area:'market',x:55.2,z:51.8,yaw:.75,metres:1.18,collider:'round',wander:{radius:4.2,speed:.64,pause:[2.0,4.4]}},
  'raccoon-tinker': {source:'npc_done/raccoon-tinker.glb',area:'market',x:84.5,z:46.8,yaw:-1.15,metres:1.18,collider:'round',wander:{radius:4.0,speed:.66,pause:[2.0,4.2]}},
  'alpaca-florist': {source:'npc_done/alpaca-florist.glb',area:'garden',x:45.4,z:100.8,yaw:-.55,metres:1.28,collider:'round',wander:{radius:4.0,speed:.60,pause:[2.4,4.8]}},
  'frog-gardener': {source:'npc_done/frog-gardener.glb',area:'garden',x:33.2,z:102.2,yaw:.62,metres:1.06,collider:'round',wander:{radius:3.8,speed:.66,pause:[1.8,4.0]}},
  'owl-astronomer': {source:'npc_done/owl-astronomer.glb',area:'observatory',x:172.4,z:41.6,yaw:.75,metres:1.24,collider:'round',wander:{radius:2.2,speed:.54,pause:[2.6,5.2]}},
  'pelican-captain': {source:'npc_done/pelican-captain.glb',area:'marina',x:208.4,z:84.2,yaw:2.15,metres:1.24,ground:'deck',collider:'round',wander:{radius:1.9,speed:.58,pause:[2.4,4.8]}},
  'redpanda-teahouse': {source:'npc_done/redpanda-teahouse.glb',area:'village',x:153.8,z:146.8,yaw:-.28,metres:1.18,collider:'round',wander:{radius:4.5,speed:.64,pause:[2.2,4.6]}},
  'capybara-traveler': {source:'npc_done/capybara-traveler.glb',area:'village',x:191.5,z:149.2,yaw:-1.25,metres:1.24,collider:'round',wander:{radius:4.2,speed:.52,pause:[2.8,5.6]}},
  'penguin-keeper': {source:'npc_done/penguin-keeper.glb',area:'harbour',x:151.6,z:236.4,yaw:-.5,metres:1.3,collider:'round',wander:{radius:2.6,speed:.46,pause:[3.2,6.4]}},
  'swallow-aeronaut': {source:'npc_done/swallow-aeronaut.glb',area:'sky',x:118.6,z:103,yaw:0.85,metres:1.24,collider:'round',wander:{radius:2.25,speed:0.43,pause:[1.8,3.8]}},
  'lion-sunwarden': {source:'npc_done/lion-sunwarden.glb',area:'sky',x:123,z:41.8,yaw:-0.6,metres:1.39,collider:'round',wander:{radius:2.1,speed:0.46,pause:[1.8,3.8]}},
  'chinchilla-orchardist': {source:'npc_done/chinchilla-orchardist.glb',area:'sky',x:74.8,z:45,yaw:0.42,metres:1.19,collider:'round',wander:{radius:2.2,speed:0.39,pause:[1.8,3.8]}},
  'turtle-mechanic': {source:'npc_done/turtle-mechanic.glb',area:'sea',x:-96,z:162,yaw:0.6,metres:1.28,collider:'round',wander:{radius:2.35,speed:0.42,pause:[1.8,3.8]}},
  'axolotl-curator': {source:'npc_done/axolotl-curator.glb',area:'sea',x:-92.4,z:102.4,yaw:-0.5,metres:1.18,collider:'round',wander:{radius:2.25,speed:0.39,pause:[1.8,3.8]}},
  'clownfish-reefkeeper': {source:'npc_done/clownfish-reefkeeper.glb',area:'sea',x:-51,z:89,yaw:0.8,metres:1.16,collider:'round',wander:{radius:2.3,speed:0.44,pause:[1.8,3.8]}},
  'seal-sailmaker': {source:'npc_done/seal-sailmaker.glb',area:'harbour',x:147.5,z:257,yaw:-2.7,metres:1.21,collider:'round',wander:{radius:2.5,speed:0.46,pause:[1.8,3.8]}},
  'beaver-lanternmaker': {source:'npc_done/beaver-lanternmaker.glb',area:'harbour',x:144.4,z:225,yaw:0.82,metres:1.19,collider:'round',wander:{radius:2.4,speed:0.44,pause:[1.8,3.8]}},
  'fennec-cartographer': {source:'npc_done/fennec-cartographer.glb',area:'observatory',x:183.2,z:42.3,yaw:-0.76,metres:1.23,collider:'round',wander:{radius:2.2,speed:0.46,pause:[1.8,3.8]}},
  'puffin-tidewatcher': {source:'npc_done/puffin-tidewatcher.glb',area:'marina',x:226.7,z:102.9,yaw:-2.7,metres:1.18,ground:'deck',collider:'round',wander:{radius:2.3,speed:0.34,pause:[1.8,3.8]}},
} as const satisfies Record<string,TrialPlacement>;

export const residentRealm = (area?:string):'sky'|'sea'|null => area==='sky'||area==='sea'?area:null;

export type TrialModelId=keyof typeof TRIAL_MODELS;
