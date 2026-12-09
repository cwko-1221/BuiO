// Version 1 describes field names only. Every frame is independently decodable
// even when the volatile transport drops or reorders earlier frames.
const fields = (
  'matchId frameSeq phase startAt reconnectUntil state events version seed rng fighterId stageId difficulty mode opponentId ' +
  'tick nextId zone spawned total spawnAt status retries cleared actors projectiles fields hazards pickups lesson bossAdds ' +
  'lastMask freeze comboHits comboUntil bestCombo kills kind team boss facing maxHp guard action actionTick actionDuration ' +
  'combo queued bufferUntil hitIds cooldowns stop invuln stun knock hitChain lastHit lastThink aiMask nextAttack guardCombo ' +
  'guardDirection lastTap moveTick skill human animation duration damage owner target type abilityMotion starMarkOwner ' +
  'starMarkUntil enemyAttack catTarget catMotion catQueueUntil'
).split(' ');
const tokens = fields.map((_, index) => '~' + index.toString(36));
const encoded = new Map(fields.map((field, index) => [field, tokens[index]]));
const decoded = new Map(tokens.map((token, index) => [token, fields[index]]));

function transform(value, keyFor) {
  if (Array.isArray(value)) return value.map(item => transform(item, keyFor));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [keyFor(key), transform(item, keyFor)]));
}

export function encodeDuelFrame(frame) {
  return transform(frame, key => encoded.get(key) ?? (key.startsWith('~') ? '~' + key : key));
}

export function decodeDuelFrame(frame) {
  return transform(frame, key => decoded.get(key) ?? (key.startsWith('~~') ? key.slice(1) : key));
}
