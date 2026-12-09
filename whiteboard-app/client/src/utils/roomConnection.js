import { io } from 'socket.io-client';

const ENGINE_OPEN_MS = 4500;
const NAMESPACE_OPEN_MS = 5000;
const ROOM_JOIN_MS = 12000;
const FOREGROUND_PROBE_MS = 3500;
const MISSING_PING_MS = 12000;
const HEARTBEAT_CHECK_MS = 2000;
const joinedSockets = new WeakSet();

export const isRoomReady = socket => !!socket?.connected && joinedSockets.has(socket);

export function createRoomSocket(serverUrl) {
    return io(serverUrl, {
        autoConnect: false, forceNew: true, reconnection: false, timeout: ENGINE_OPEN_MS, withCredentials: true,
        transports: ['websocket'],
        auth: { transportRevision: 1 },
    });
}

export function watchRoomConnection(socket, { onChange, join, beforeSuspend }) {
    const manager = socket.io;
    let nextTransport = 'websocket';
    let phase = 'idle';
    let generation = 0, failures = 0, lastPing = 0;
    let deadline, retry, probeInFlight = false, probeSupported = false;
    let pageAway = false, stopped = false, rejected = false;

    const clearDeadline = () => { clearTimeout(deadline); deadline = undefined; };
    const clearRetry = () => { clearTimeout(retry); retry = undefined; };
    const canConnect = () => !stopped && !rejected && !pageAway
        && document.visibilityState !== 'hidden' && navigator.onLine !== false;
    const setDeadline = ms => {
        clearDeadline();
        deadline = setTimeout(recover, ms);
    };
    const reportVisibility = () => {
        if (socket.connected) socket.emit('transport:visibility', document.visibilityState === 'hidden' ? 'hidden' : 'visible');
    };

    function attempt() {
        clearRetry();
        if (!canConnect() || phase !== 'idle') return;
        phase = 'opening';
        generation++;
        // The built-in transport fallback only reacts to an Engine.IO error.
        // An open WebSocket with no Engine.IO OPEN needs a fresh Manager attempt.
        manager.opts.transports = [nextTransport];
        nextTransport = nextTransport === 'websocket' ? 'polling' : 'websocket';
        socket.connect();
    }

    function stopTransport() {
        generation++;
        probeInFlight = false;
        joinedSockets.delete(socket);
        clearDeadline();
        phase = 'resetting';
        socket.disconnect();
        phase = 'idle';
    }

    function recover() {
        if (stopped || phase === 'idle' || phase === 'resetting') return;
        stopTransport();
        if (rejected) return;
        onChange('reconnecting');
        if (!canConnect() || retry !== undefined) return;
        const delay = failures ? Math.min(5000, 300 * 2 ** Math.min(failures - 1, 4)) : 0;
        failures++;
        retry = setTimeout(attempt, delay ? delay + Math.random() * 200 : 0);
    }

    const engineOpened = () => setDeadline(NAMESPACE_OPEN_MS);
    const ping = () => { lastPing = Date.now(); };
    const connected = () => {
        phase = 'joining';
        probeSupported = false;
        ping();
        setDeadline(ROOM_JOIN_MS);
        reportVisibility();
        join();
    };
    const disconnected = reason => {
        if (reason === 'io server disconnect') rejected = true;
        if (phase === 'joined') nextTransport = 'websocket';
        recover();
        if (rejected) onChange('unavailable');
    };
    const connectError = () => {
        // Namespace middleware rejection deactivates the Socket. Network
        // failures leave it active and can be retried on the other transport.
        if (!socket.active) rejected = true;
        recover();
        if (rejected) onChange('unavailable');
    };
    const roomRejected = () => {
        rejected = true;
        stopTransport();
        onChange('unavailable');
    };
    const teacherConnection = ({ connected, reconnecting, transportProbe }) => {
        clearDeadline();
        phase = 'joined';
        failures = 0;
        probeSupported = transportProbe === true;
        joinedSockets.add(socket);
        onChange(!connected && reconnecting ? 'teacher-reconnecting' : 'connected');
    };

    function validateForeground() {
        if (!canConnect()) return;
        reportVisibility();
        if (phase === 'idle') return attempt();
        if (phase !== 'joined' || !socket.connected) return;
        if (Date.now() - lastPing > MISSING_PING_MS) return recover();
        if (!probeSupported || probeInFlight) return;
        const version = generation;
        probeInFlight = true;
        socket.timeout(FOREGROUND_PROBE_MS).emit('room:probe', (error, result) => {
            if (version !== generation) return;
            probeInFlight = false;
            if (canConnect() && (error || !result?.ok)) recover();
        });
    }
    const onVisibility = () => {
        if (document.visibilityState === 'hidden') reportVisibility();
        else validateForeground();
    };
    const onPageHide = () => {
        pageAway = true;
        beforeSuspend?.();
        clearRetry();
        stopTransport();
    };
    const onPageShow = event => {
        if (stopped || rejected || (!event.persisted && !pageAway)) return;
        pageAway = false;
        nextTransport = 'websocket';
        onChange('reconnecting');
        validateForeground();
    };
    const onOffline = () => {
        clearRetry();
        if (rejected) return;
        stopTransport();
        onChange('reconnecting');
    };
    // Reuse Engine.IO's normal PING stream. No extra polling or heartbeat
    // packets are sent by this foreground watchdog.
    const watchdog = setInterval(() => {
        if (canConnect() && phase === 'joined' && Date.now() - lastPing > MISSING_PING_MS) recover();
    }, HEARTBEAT_CHECK_MS);

    onChange('connecting');
    manager.on('open', engineOpened);
    manager.on('ping', ping);
    socket.on('connect', connected);
    socket.on('disconnect', disconnected);
    socket.on('connect_error', connectError);
    socket.on('error', roomRejected);
    socket.on('teacher-connection', teacherConnection);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', validateForeground);
    // Consumers attach canvas and room listeners synchronously in this effect.
    queueMicrotask(attempt);

    return () => {
        stopped = true;
        clearInterval(watchdog);
        clearRetry();
        manager.off('open', engineOpened);
        manager.off('ping', ping);
        socket.off('connect', connected);
        socket.off('disconnect', disconnected);
        socket.off('connect_error', connectError);
        socket.off('error', roomRejected);
        socket.off('teacher-connection', teacherConnection);
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('pageshow', onPageShow);
        window.removeEventListener('offline', onOffline);
        window.removeEventListener('online', validateForeground);
        stopTransport();
    };
}
