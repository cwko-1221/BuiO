// The portal hands over the classes that a teacher has just chosen under `chosenKey`. The server's
// answer goes to `settledKey`, so that a choice is known from what an earlier board had.
const chosenKey = roomId => `whiteboard-audience:${roomId}`;
const settledKey = roomId => `whiteboard-audience-settled:${roomId}`;

function read(key) {
    try {
        const rules = JSON.parse(sessionStorage.getItem(key));
        return Array.isArray(rules) ? rules : null;
    } catch { return null; }
}

/** What to join with: `audienceChosen` asks the server to apply the rules to a board that is still open too. */
export function initialRoomAudience(roomId) {
    const chosen = read(chosenKey(roomId));
    return { audienceRules: chosen || read(settledKey(roomId)) || [], audienceChosen: !!chosen };
}

export function saveRoomAudience(roomId, rules) {
    try {
        sessionStorage.setItem(settledKey(roomId), JSON.stringify(rules));
        sessionStorage.removeItem(chosenKey(roomId));
    } catch { /* The server remains the source of truth when storage is unavailable. */ }
}
