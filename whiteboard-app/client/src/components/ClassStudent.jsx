import { paintStrokes, paintStrokeSegment, decodeStrokes } from '../utils/paintBoard';
import { createBoardDelta } from '../utils/boardDelta.mjs';
import React, { useEffect, useLayoutEffect, useState, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pen, Eraser, Trash2, Lock, Shapes, Triangle, Square, Circle, Diamond } from 'lucide-react';
import { say } from '../utils/say';
import styles from './ClassStudent.module.css';
import { drawShape, shapeContainsPoint } from '../utils/drawing';
import { createRoomSocket, isRoomReady, watchRoomConnection } from '../utils/roomConnection';
import ConnectionNotice from './ConnectionNotice';
import { pngFromWire } from '../utils/pngWire';
import { createBoardSnapshots } from '../utils/boardSnapshots.mjs';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || window.location.origin;
const PEN_COLORS = ['#111827', '#ef4444', '#f97316', '#eab308', '#22c55e', '#0ea5e9', '#2563eb', '#7c3aed', '#ec4899'];
const SHAPE_OPTIONS = [
    { id: 'triangle', label: ['三角形', 'Triangle'], icon: Triangle },
    { id: 'square', label: ['正方形', 'Square'], icon: Square },
    { id: 'circle', label: ['圓形', 'Circle'], icon: Circle },
    { id: 'parallelogram', label: ['平行四邊形', 'Parallelogram'], glyph: '▱' },
    { id: 'diamond', label: ['菱形', 'Diamond'], icon: Diamond },
];

function appendStrokePoint(stroke, x, y) {
    if (!stroke || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const previous = stroke.points[stroke.points.length - 1];
    if (previous && previous.x === x && previous.y === y) return;
    stroke.points.push({ x, y });
}

function orderedStroke(history, reference) {
    let stroke=reference.current;
    if (stroke && history.at(-1)!==stroke) {
        stroke={...stroke,points:[{...stroke.points.at(-1)}]}; history.push(stroke); reference.current=stroke;
    }
    return stroke;
}

export default function ClassStudent() {
    const [searchParams] = useSearchParams();
    const roomId = searchParams.get('room');
    const urlName = searchParams.get('name') || '';

    const [name, setName] = useState(urlName);
    const [joined, setJoined] = useState(!!urlName);
    const [error, setError] = useState('');
    const [locked, setLocked] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState('connecting');
    const [buzzerState, setBuzzerState] = useState(null);
    const [buzzerNow, setBuzzerNow] = useState(Date.now);
    const [buzzerClockOffset, setBuzzerClockOffset] = useState(0);
    const [buzzerPending, setBuzzerPending] = useState(false);
    const [buzzerNotice, setBuzzerNotice] = useState('');
    const buzzerSubmitted = buzzerPending || !!buzzerState?.submitted;
    const buzzerLocked = buzzerPending || !!buzzerState?.locked;

    const [activeTool, setActiveTool] = useState('pen'); // 'pen' | 'shape' | 'eraser'
    const [penColor, setPenColor] = useState(PEN_COLORS[0]);
    const [showColorPicker, setShowColorPicker] = useState(false);
    const [selectedShape, setSelectedShape] = useState('triangle');
    const [showShapePicker, setShowShapePicker] = useState(false);
    const isDrawing = useRef(false);
    const activePointerId = useRef(null);
    const activeToolRef = useRef(activeTool);
    const penColorRef = useRef(penColor);
    const selectedShapeRef = useRef(selectedShape);
    const shapeStartRef = useRef(null);
    const shapeDragRef = useRef(null);
    const shapeObjectsRef = useRef([]);
    const drawingHistoryRef = useRef([]);
    const activeStudentStrokeRef = useRef(null);
    const activeTeacherStrokeRef = useRef(null);
    const teacherOrderRef = useRef(0);
    const teacherEpochRef = useRef(null);
    const baseDrawingImageDataRef = useRef(null);
    const baseDrawingImageRef = useRef(null);
    const selectedShapeIdRef = useRef(null);
    const studentLastPos = useRef({ x: 0, y: 0 });
    const teacherLastPos = useRef({ x: 0, y: 0 });
    const latestTeacherSync = useRef(0);

    const bgCanvasRef = useRef(null);   // Background image layer (bottom)
    const shapeCanvasRef = useRef(null); // Vector shape layer
    const canvasRef = useRef(null);      // Drawing layer (top, transparent)
    const contextRef = useRef(null);
    const shapeContextRef = useRef(null);
    const renderShapesRef = useRef(() => {});
    const redrawDrawingLayerRef = useRef(() => {});
    const socketRef = useRef(null);
    const joinedRef = useRef(false);
    const bgImageRef = useRef(null);     // stored HTMLImageElement
    const buzzerRoundIdRef = useRef(null);
    const pendingBoardSnapshotRef = useRef(null);
    const boardRestoreVersionRef = useRef(0);
    const boardRestoringRef = useRef(false);
    const snapshotsRef = useRef(null);
    const [delta] = useState(createBoardDelta);
    const deltaRef = useRef(delta);

    useEffect(() => { activeToolRef.current = activeTool; }, [activeTool]);
    useEffect(() => { penColorRef.current = penColor; }, [penColor]);
    useEffect(() => { selectedShapeRef.current = selectedShape; }, [selectedShape]);
    useEffect(() => { joinedRef.current = joined; }, [joined]);

    useEffect(() => {
        if (!buzzerState?.active) return undefined;
        const timer = window.setInterval(() => setBuzzerNow(Date.now()), 200);
        return () => window.clearInterval(timer);
    }, [buzzerState?.active, buzzerState?.roundId]);

    // Draw background image onto the BACKGROUND canvas (separate from drawing layer)
    const drawBackground = useCallback(() => {
        const bgCanvas = bgCanvasRef.current;
        if (!bgCanvas || !bgImageRef.current) return;

        const rect = bgCanvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;

        bgCanvas.width = Math.round(rect.width * dpr);
        bgCanvas.height = Math.round(rect.height * dpr);

        const bgCtx = bgCanvas.getContext('2d');
        bgCtx.scale(dpr, dpr);
        bgCtx.drawImage(bgImageRef.current, 0, 0, rect.width, rect.height);
    }, []);

    // Load and display a background image from base64 data
    const loadAndDrawImage = useCallback((imageData) => {
        if (!imageData) return;
        const img = new Image();
        img.onload = () => {
            bgImageRef.current = img;
            drawBackground();
        };
        img.src = imageData;
    }, [drawBackground]);

    const redrawDrawingLayer = useCallback(() => {
        const canvas = canvasRef.current;
        const ctx = contextRef.current;
        if (!canvas || !ctx) return;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const dpr = window.devicePixelRatio || 1;

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        if (baseDrawingImageRef.current instanceof HTMLCanvasElement || (baseDrawingImageRef.current?.complete && baseDrawingImageRef.current.naturalWidth > 0)) {
            ctx.drawImage(baseDrawingImageRef.current, 0, 0, rect.width, rect.height);
        }

        paintStrokes(ctx, drawingHistoryRef.current, rect.width, rect.height);
        ctx.restore();
    }, []);
    useLayoutEffect(() => { redrawDrawingLayerRef.current = redrawDrawingLayer; }, [redrawDrawingLayer]);

    const restoreBoardSnapshot = useCallback((snapshot) => {
        const canvas = canvasRef.current;
        const ctx = contextRef.current;
        if (!canvas || !ctx) {
            pendingBoardSnapshotRef.current = snapshot;
            return;
        }

        const restoreVersion = ++boardRestoreVersionRef.current;
        boardRestoringRef.current = true;
        shapeObjectsRef.current = Array.isArray(snapshot?.shapes)
            ? snapshot.shapes.map((shape) => ({ ...shape }))
            : [];
        selectedShapeIdRef.current = null;
        renderShapesRef.current();

        snapshot = { ...snapshot, imageData: pngFromWire(snapshot?.imageData), baseImageData: pngFromWire(snapshot?.baseImageData) };
        const isPng = (value) => typeof value === 'string' && value.startsWith('data:image/png;base64,');
        const hasStrokeState = Array.isArray(snapshot?.strokes)
            && (snapshot.baseImageData === null || isPng(snapshot.baseImageData));
        if (hasStrokeState) {
            baseDrawingImageDataRef.current = isPng(snapshot.baseImageData) ? snapshot.baseImageData : null;
            baseDrawingImageRef.current = null;
            drawingHistoryRef.current = decodeStrokes(snapshot.strokes);
        } else {
            baseDrawingImageDataRef.current = isPng(snapshot?.imageData) ? snapshot.imageData : null;
            baseDrawingImageRef.current = null;
            drawingHistoryRef.current = [];
        }
        activeStudentStrokeRef.current = null;
        activeTeacherStrokeRef.current = null;

        if (!baseDrawingImageDataRef.current) {
            redrawDrawingLayerRef.current();
            boardRestoringRef.current = false;
            return;
        }
        const image = new Image();
        image.onload = () => {
            if (restoreVersion !== boardRestoreVersionRef.current) return;
            const currentCanvas = canvasRef.current;
            const currentContext = contextRef.current;
            if (!currentCanvas || !currentContext) {
                boardRestoringRef.current = false;
                return;
            }
            baseDrawingImageRef.current = image;
            redrawDrawingLayerRef.current();
            boardRestoringRef.current = false;
        };
        image.onerror = () => {
            if (restoreVersion === boardRestoreVersionRef.current) boardRestoringRef.current = false;
        };
        image.src = baseDrawingImageDataRef.current;
    }, []);

    const buildBoardSnapshot = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas || !socketRef.current || !joinedRef.current) return;
        try {
            const strokes = drawingHistoryRef.current;
            const pointCount = strokes.reduce((n, stroke) => n + stroke.points.length, 0);
            if ((strokes.length > 400 || pointCount > 10000) && !activeStudentStrokeRef.current && !activeTeacherStrokeRef.current) {
                // Rare compaction bounds editable history. Ordinary checkpoints
                // do not encode a PNG or clone the whole drawing.
                const copy = document.createElement('canvas');
                copy.width = canvas.width; copy.height = canvas.height;
                copy.getContext('2d').drawImage(canvas, 0, 0);
                baseDrawingImageDataRef.current = copy.toDataURL('image/png');
                baseDrawingImageRef.current = copy;
                drawingHistoryRef.current = [];
                deltaRef.current.reset();
            }
            return { ...deltaRef.current.build({ strokes: drawingHistoryRef.current,
                baseImageData: baseDrawingImageDataRef.current, shapes: shapeObjectsRef.current }), teacherOrder: teacherOrderRef.current, teacherEpoch: teacherEpochRef.current };
        } catch (error) {
            console.warn('[WB] Could not save student board snapshot:', error);
        }
    }, []);

    const publishBoardSnapshot = useCallback(() => snapshotsRef.current?.changed(), []);

    // Initialize Socket and Canvas
    useEffect(() => {
        if (!joined || !roomId) return;

        const socket = createRoomSocket(SERVER_URL);
        socketRef.current = socket;
        let joinedGeneration = null;
        const snapshots = createBoardSnapshots({
            build: buildBoardSnapshot,
            onResult: (packet, result) => deltaRef.current.result(packet, result),
            // Socket.IO's timeout also removes its internal acknowledgement
            // callback if the connection loses a response.
            send: (snapshot, ack) => socket.timeout(5000).emit('student-board-snapshot', snapshot,
                (error, result) => ack(error ? null : result)),
        });
        snapshotsRef.current = snapshots;
        const stopWatchingConnection = watchRoomConnection(socket, {
            onChange: setConnectionStatus,
            join: () => {
                deltaRef.current.reset();
                socket.emit('join-room', { roomId, name, isTeacher: false });
            },
            beforeSuspend: () => snapshots.flush(),
        });
        // The teacher's view keeps the proportions of this board.
        const tellSurface = () => {
            const rect = canvasRef.current?.getBoundingClientRect();
            if (rect?.width && rect.height && isRoomReady(socket)) socket.emit('board-surface', { width: Math.round(rect.width), height: Math.round(rect.height) });
        };
        socket.on('disconnect', () => {
            snapshots.disconnected();
            setBuzzerPending(false);
        });
        // The socket connects before room membership is restored. Send the
        // latest local board only after the server confirms the room join.
        socket.on('teacher-connection', state => {
            if (typeof state.locked === 'boolean') setLocked(state.locked);
            if (typeof state.boardGeneration === 'string') {
                if (joinedGeneration && joinedGeneration !== state.boardGeneration) clearFromTeacher(state);
                joinedGeneration = state.boardGeneration;
                deltaRef.current.generation(joinedGeneration);
            }
            snapshots.connected();
            tellSurface();
        });
        const flush = () => snapshots.flush();
        const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
        document.addEventListener('visibilitychange', onVisibility);

        socket.on('error', (msg) => {
            setError(msg);
            setJoined(false);
        });

        socket.on('student-board-snapshot', (snapshot) => {
            if (snapshot.boardGeneration) {
                if (joinedGeneration && joinedGeneration !== snapshot.boardGeneration) clearFromTeacher(snapshot);
                joinedGeneration = snapshot.boardGeneration;
                deltaRef.current.generation(joinedGeneration);
            }
            if (deltaRef.current.isOlder(snapshot)) { snapshots.changed(); return; }
            // A stale saved checkpoint must not erase edits made while offline
            // or while the previous checkpoint's acknowledgement was lost.
            if (!snapshots.pending()) { teacherOrderRef.current=snapshot.liveOrder?.teacher || 0; teacherEpochRef.current=snapshot.liveOrder?.epoch || null; restoreBoardSnapshot(snapshot); }
        });

        socket.on('buzzer-player-state', (state) => {
            if (state.serverNow) setBuzzerClockOffset(state.serverNow - Date.now());
            if (buzzerRoundIdRef.current !== state.roundId) {
                buzzerRoundIdRef.current = state.roundId;
                setBuzzerPending(false);
                setBuzzerNotice('');
            }
            setBuzzerState(state);
            setBuzzerPending(false);
        });

        socket.on('buzzer-error', (message) => {
            setBuzzerNotice(String(message || say('搶答操作未能完成。', 'The buzz could not be completed.')));
            setBuzzerPending(false);
        });

        // Receive background image from server
        socket.on('room-image', (imageData) => {
            loadAndDrawImage(imageData);
        });

        // Handle teacher clearing ALL boards — only clear the drawing layer
        function clearFromTeacher(state = {}) {
            isDrawing.current=false; activePointerId.current=null; teacherOrderRef.current=0;
            latestTeacherSync.current += 1;
            if (state.boardGeneration) joinedGeneration = state.boardGeneration;
            deltaRef.current.generation(state.boardGeneration);
            snapshots.reset();
            deltaRef.current.reset();
            boardRestoreVersionRef.current += 1;
            boardRestoringRef.current = false;
            pendingBoardSnapshotRef.current = null;
            baseDrawingImageDataRef.current = null;
            baseDrawingImageRef.current = null;
            drawingHistoryRef.current = [];
            activeStudentStrokeRef.current = null;
            activeTeacherStrokeRef.current = null;
            const ctx = contextRef.current;
            const canvas = canvasRef.current;
            if (ctx && canvas) {
                const rect = canvas.getBoundingClientRect();
                ctx.globalCompositeOperation = 'source-over';
                ctx.clearRect(0, 0, rect.width, rect.height);
                // Background canvas is untouched — image stays visible
            }
            shapeObjectsRef.current = [];
            selectedShapeIdRef.current = null;
            const shapeCanvas = shapeCanvasRef.current;
            const shapeCtx = shapeContextRef.current;
            if (shapeCanvas && shapeCtx) {
                shapeCtx.save();
                shapeCtx.setTransform(1, 0, 0, 1, 0, 0);
                shapeCtx.clearRect(0, 0, shapeCanvas.width, shapeCanvas.height);
                shapeCtx.restore();
            }
        }
        socket.on('clear-board', clearFromTeacher);

        // Handle teacher locking boards
        socket.on('lock-board', () => {
            setLocked(true);
        });

        // Handle teacher unlocking boards
        socket.on('unlock-board', () => {
            setLocked(false);
        });

        // Handle teacher drawing on this student's board
        socket.on('teacher-draw', data => {
            const ctx=contextRef.current, canvas=canvasRef.current;
            if(!ctx||!canvas||!['start','move','end'].includes(data.state))return;
            const point={x:data.x,y:data.y},rect=canvas.getBoundingClientRect();
            if(data.state==='start'||!activeTeacherStrokeRef.current){
                const stroke={id:data.strokeId||crypto.randomUUID(),color:data.color||'#ef4444',size:data.isEraser?data.size*2:data.size,
                    isEraser:!!data.isEraser,surfaceWidth:data.surfaceWidth||800,surfaceHeight:data.surfaceHeight||600,points:[point]};
                drawingHistoryRef.current.push(stroke); activeTeacherStrokeRef.current=stroke;
            }
            const stroke=orderedStroke(drawingHistoryRef.current,activeTeacherStrokeRef),from=stroke.points.at(-1);
            paintStrokeSegment(ctx,from,point,stroke,rect.width,rect.height);
            appendStrokePoint(stroke,point.x,point.y);
            if(data.liveOrder?.epoch!==teacherEpochRef.current){teacherOrderRef.current=0;teacherEpochRef.current=data.liveOrder?.epoch;}
            teacherOrderRef.current=Math.max(teacherOrderRef.current,data.liveOrder?.order||0);
            if(data.state==='end'){activeTeacherStrokeRef.current=null;snapshots.changed();snapshots.settled();}
        });

        // Reconcile the complete stroke layer after every teacher gesture. This
        // removes any residue caused by rapid erasing, event batching or the
        // teacher and student canvases having different aspect ratios.
        socket.on('teacher-board-sync', ({ imageData, boardGeneration }) => {
            if (boardGeneration) joinedGeneration = boardGeneration;
            deltaRef.current.generation(boardGeneration);
            if (typeof imageData !== 'string' || !imageData.startsWith('data:image/png;base64,')) return;
            snapshots.reset();
            deltaRef.current.reset();

            const syncToken = latestTeacherSync.current + 1;
            latestTeacherSync.current = syncToken;
            const image = new Image();

            image.onload = () => {
                if (syncToken !== latestTeacherSync.current) return;

                const ctx = contextRef.current;
                const canvas = canvasRef.current;
                if (!ctx || !canvas) return;

                boardRestoreVersionRef.current += 1;
                boardRestoringRef.current = false;
                baseDrawingImageDataRef.current = imageData;
                baseDrawingImageRef.current = image;
                drawingHistoryRef.current = [];
                activeStudentStrokeRef.current = null;
                activeTeacherStrokeRef.current = null;
                shapeObjectsRef.current = [];
                selectedShapeIdRef.current = null;
                renderShapesRef.current();
                redrawDrawingLayerRef.current();
            };

            image.src = imageData;
        });

        // Setup DRAWING Canvas (transparent — strokes only)
        const canvas = canvasRef.current;
        let handleResize;
        let resizeObserver;
        if (canvas) {
            handleResize = () => {
                const rect = canvas.getBoundingClientRect();
                if (!rect.width || !rect.height) return;
                const dpr = window.devicePixelRatio || 1;
                const nextWidth = Math.round(rect.width * dpr);
                const nextHeight = Math.round(rect.height * dpr);
                const shapeCanvas = shapeCanvasRef.current;
                const dimensionsChanged = canvas.width !== nextWidth || canvas.height !== nextHeight
                    || (shapeCanvas && (shapeCanvas.width !== nextWidth || shapeCanvas.height !== nextHeight));
                if (!dimensionsChanged) return;

                canvas.width = nextWidth;
                canvas.height = nextHeight;
                tellSurface();

            const ctx = canvas.getContext('2d');
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';

                contextRef.current = ctx;

                if (shapeCanvas) {
                    shapeCanvas.width = nextWidth;
                    shapeCanvas.height = nextHeight;
                    const shapeCtx = shapeCanvas.getContext('2d');
                    shapeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
                    shapeCtx.lineCap = 'round';
                    shapeCtx.lineJoin = 'round';
                    shapeContextRef.current = shapeCtx;
                    renderShapesRef.current();
                }

                // Replay normalized pen strokes at the new resolution so every
                // resize stays crisp instead of repeatedly scaling a bitmap.
                redrawDrawingLayerRef.current();
                const latestStudentPoint = activeStudentStrokeRef.current?.points.at(-1);
                if (latestStudentPoint) {
                    studentLastPos.current = {
                        x: latestStudentPoint.x * rect.width,
                        y: latestStudentPoint.y * rect.height,
                    };
                }
                const latestTeacherPoint = activeTeacherStrokeRef.current?.points.at(-1);
                if (latestTeacherPoint) {
                    teacherLastPos.current = {
                        x: latestTeacherPoint.x * rect.width,
                        y: latestTeacherPoint.y * rect.height,
                    };
                }

                // Also resize the background canvas
                drawBackground();
                if (pendingBoardSnapshotRef.current) {
                    const snapshot = pendingBoardSnapshotRef.current;
                    pendingBoardSnapshotRef.current = null;
                    restoreBoardSnapshot(snapshot);
                }
            };

            handleResize();
            if (typeof ResizeObserver !== 'undefined') {
                resizeObserver = new ResizeObserver(handleResize);
                resizeObserver.observe(canvas);
            }
            window.addEventListener('resize', handleResize);
        }

        return () => {
            stopWatchingConnection();
            document.removeEventListener('visibilitychange', onVisibility);
            snapshots.close();
            if (snapshotsRef.current === snapshots) snapshotsRef.current = null;
            if (resizeObserver) resizeObserver.disconnect();
            if (handleResize) {
                window.removeEventListener('resize', handleResize);
            }
            if (socketRef.current === socket) socketRef.current = null;
        };
    }, [joined, roomId, name, drawBackground, loadAndDrawImage, restoreBoardSnapshot, buildBoardSnapshot]);

    const getCoordinates = useCallback((e) => {
        if (!canvasRef.current) return { x: 0, y: 0 };
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        // Use viewport coordinates against the canvas's current rect. offsetX/Y
        // are target-relative and can drift when the canvas is resized/reflowed.
        const pointer = e.touches?.[0] || e;
        const x = (Number.isFinite(pointer.clientX) ? pointer.clientX : rect.left) - rect.left;
        const y = (Number.isFinite(pointer.clientY) ? pointer.clientY : rect.top) - rect.top;

        return {
            x: x / rect.width,
            y: y / rect.height,
            rawX: x,
            rawY: y
        };
    }, []);

    const emitDrawEvent = useCallback((state, point) => {
        const stroke = activeStudentStrokeRef.current;
        if (isRoomReady(socketRef.current) && joinedRef.current) {
            socketRef.current.emit('draw', {
                strokeId:stroke?.id,boardGeneration:deltaRef.current.generationId,
                surfaceWidth:stroke?.surfaceWidth,surfaceHeight:stroke?.surfaceHeight,
                x: point.x,
                y: point.y,
                state,
                color: stroke?.color || penColorRef.current,
                size: stroke ? (stroke.isEraser ? stroke.size/2 : stroke.size) : 3,
                isEraser: !!stroke?.isEraser
            });
        }
        publishBoardSnapshot();
        if(state==='end')snapshotsRef.current?.settled();
    }, [publishBoardSnapshot]);

    const renderShapes = useCallback((preview = null) => {
        const canvas = shapeCanvasRef.current;
        const ctx = shapeContextRef.current;
        if (!canvas || !ctx) return;

        const rect = canvas.getBoundingClientRect();
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.restore();

        shapeObjectsRef.current.forEach((item) => {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = item.color;
            ctx.lineWidth = item.size * 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            drawShape(
                ctx,
                item.shape,
                item.startX * rect.width,
                item.startY * rect.height,
                item.endX * rect.width,
                item.endY * rect.height
            );
            ctx.restore();
        });

        const selected = shapeObjectsRef.current.find((item) => item.id === selectedShapeIdRef.current);
        if (selected) {
            ctx.save();
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            drawShape(
                ctx,
                selected.shape,
                selected.startX * rect.width,
                selected.startY * rect.height,
                selected.endX * rect.width,
                selected.endY * rect.height
            );
            ctx.restore();
        }

        if (preview) {
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = penColorRef.current;
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            drawShape(ctx, selectedShapeRef.current, preview.startX, preview.startY, preview.endX, preview.endY);
            ctx.restore();
        }
    }, []);
    useLayoutEffect(() => { renderShapesRef.current = renderShapes; }, [renderShapes]);

    const findShapeAtPoint = useCallback((point) => {
        const canvas = shapeCanvasRef.current;
        if (!canvas) return null;

        const rect = canvas.getBoundingClientRect();
        for (let index = shapeObjectsRef.current.length - 1; index >= 0; index -= 1) {
            const item = shapeObjectsRef.current[index];
            if (shapeContainsPoint(
                item.shape,
                item.startX * rect.width,
                item.startY * rect.height,
                item.endX * rect.width,
                item.endY * rect.height,
                point.rawX,
                point.rawY
            )) {
                return item;
            }
        }
        return null;
    }, []);

    const updateDraggedShape = useCallback((point) => {
        const drag = shapeDragRef.current;
        const canvas = shapeCanvasRef.current;
        if (!drag || !canvas) return null;

        const rect = canvas.getBoundingClientRect();
        const deltaX = (point.rawX - drag.pointerStart.rawX) / rect.width;
        const deltaY = (point.rawY - drag.pointerStart.rawY) / rect.height;
        const item = shapeObjectsRef.current.find((shapeObject) => shapeObject.id === drag.id);
        if (!item) return null;

        item.startX = drag.original.startX + deltaX;
        item.startY = drag.original.startY + deltaY;
        item.endX = drag.original.endX + deltaX;
        item.endY = drag.original.endY + deltaY;
        return item;
    }, []);

    const drawShapePreview = useCallback((start, end) => {
        renderShapes({
            startX: start.rawX,
            startY: start.rawY,
            endX: end.rawX,
            endY: end.rawY,
        });
    }, [renderShapes]);

    const emitShapeEvent = useCallback((shapeObject) => {
        if (!socketRef.current || !joinedRef.current) return;

        if (isRoomReady(socketRef.current)) socketRef.current.emit('draw', {
            boardGeneration:deltaRef.current.generationId,
            state: 'shape',
            ...shapeObject,
            isEraser: false
        });
        publishBoardSnapshot();
    }, [publishBoardSnapshot]);

    const emitShapeMoveEvent = useCallback((shapeObject) => {
        if (!socketRef.current || !joinedRef.current) return;

        if (isRoomReady(socketRef.current)) socketRef.current.emit('draw', {
            boardGeneration:deltaRef.current.generationId,
            state: 'shape-move',
            ...shapeObject,
            isEraser: false
        });
        publishBoardSnapshot();
    }, [publishBoardSnapshot]);

    useEffect(() => {
        if (!buzzerLocked) return;

        if (isDrawing.current && !boardRestoringRef.current) {
            if (shapeDragRef.current) {
                const movedShape = shapeObjectsRef.current.find((shape) => shape.id === shapeDragRef.current.id);
                if (movedShape) emitShapeMoveEvent(movedShape);
            } else if (!shapeStartRef.current && canvasRef.current) {
                const rect = canvasRef.current.getBoundingClientRect();
                if (rect.width && rect.height) {
                    emitDrawEvent('end', {
                        x: studentLastPos.current.x / rect.width,
                        y: studentLastPos.current.y / rect.height,
                        rawX: studentLastPos.current.x,
                        rawY: studentLastPos.current.y,
                    });
                }
            }
        }

        isDrawing.current = false;
        activePointerId.current = null;
        activeStudentStrokeRef.current = null;
        shapeStartRef.current = null;
        shapeDragRef.current = null;
        renderShapesRef.current();
    }, [buzzerLocked, emitDrawEvent, emitShapeMoveEvent]);

    // Native event listeners for iPad pen reliability
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const handlePointerDown = (e) => {
            if (e.cancelable) e.preventDefault();

            const isPen = e.pointerType === 'pen' || e.pointerType === 'stylus';

            if (isDrawing.current && activePointerId.current !== null && e.pointerId !== activePointerId.current) {
                if (!isPen) return;
                isDrawing.current = false;
                activePointerId.current = null;
            }

            activePointerId.current = e.pointerId;
            isDrawing.current = true;

            // Block drawing when locked
            if (locked || buzzerLocked || boardRestoringRef.current) {
                isDrawing.current = false;
                return;
            }

            const coords = getCoordinates(e);

            if (activeToolRef.current === 'shape') {
                const existingShape = findShapeAtPoint(coords);
                if (existingShape) {
                    selectedShapeIdRef.current = existingShape.id;
                    shapeDragRef.current = {
                        id: existingShape.id,
                        pointerStart: { rawX: coords.rawX, rawY: coords.rawY },
                        original: { ...existingShape },
                    };
                    renderShapes();
                    return;
                }

                selectedShapeIdRef.current = null;
                shapeStartRef.current = coords;
                drawShapePreview(coords, coords);
                return;
            }

            studentLastPos.current = { x: coords.rawX, y: coords.rawY };
            
            const rect=canvas.getBoundingClientRect(),isEraser=activeToolRef.current==='eraser';
            const stroke={id:crypto.randomUUID(),color:penColorRef.current,size:isEraser?20:3,isEraser,
                surfaceWidth:rect.width,surfaceHeight:rect.height,points:[{x:coords.x,y:coords.y}]};
            drawingHistoryRef.current.push(stroke);activeStudentStrokeRef.current=stroke;
            if(contextRef.current)paintStrokeSegment(contextRef.current,coords,coords,stroke,rect.width,rect.height);
            try{canvas.setPointerCapture(e.pointerId);}catch{ /* Synthetic tests and cancelled OS pointers have no capture target. */ }

            emitDrawEvent('start', coords);
        };

        const handlePointerMove = (e) => {
            if (!isDrawing.current) return;
            if (e.pointerId !== undefined && activePointerId.current !== null && e.pointerId !== activePointerId.current) return;

            if (e.cancelable) e.preventDefault();

            const coords = getCoordinates(e);

            if (shapeDragRef.current) {
                updateDraggedShape(coords);
                renderShapes();
                return;
            }

            if (shapeStartRef.current) {
                drawShapePreview(shapeStartRef.current, coords);
                return;
            }

            const stroke=orderedStroke(drawingHistoryRef.current,activeStudentStrokeRef),rect=canvas.getBoundingClientRect();
            if(!stroke)return;
            if(contextRef.current)paintStrokeSegment(contextRef.current,stroke.points.at(-1),coords,stroke,rect.width,rect.height);
            appendStrokePoint(stroke,coords.x,coords.y);
            studentLastPos.current={x:coords.rawX,y:coords.rawY};

            emitDrawEvent('move', coords);
        };

        const handlePointerUp = (e) => {
            if (!isDrawing.current) return;
            if (e.pointerId !== undefined && activePointerId.current !== null && e.pointerId !== activePointerId.current) return;

            if (e.cancelable) e.preventDefault();

            const coords = getCoordinates(e);

            if (shapeDragRef.current) {
                const movedShape = updateDraggedShape(coords);
                if (movedShape) emitShapeMoveEvent(movedShape);
                shapeDragRef.current = null;
                isDrawing.current = false;
                activePointerId.current = null;
                renderShapes();
                return;
            }

            if (shapeStartRef.current) {
                const start = shapeStartRef.current;
                drawShapePreview(start, coords);
                const rect = canvas.getBoundingClientRect();
                const shapeObject = {
                    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                    shape: selectedShapeRef.current,
                    startX: start.rawX / rect.width,
                    startY: start.rawY / rect.height,
                    endX: coords.rawX / rect.width,
                    endY: coords.rawY / rect.height,
                    color: penColorRef.current,
                    size: 1.5,
                };
                shapeObjectsRef.current.push(shapeObject);
                selectedShapeIdRef.current = shapeObject.id;
                shapeStartRef.current = null;
                isDrawing.current = false;
                activePointerId.current = null;
                renderShapes();
                emitShapeEvent(shapeObject);
                return;
            }

            isDrawing.current = false;
            activePointerId.current = null;

            const rect=canvas.getBoundingClientRect(),stroke=orderedStroke(drawingHistoryRef.current,activeStudentStrokeRef);
            const end=(e.type==='pointercancel'||e.type==='lostpointercapture')&&stroke ? stroke.points.at(-1) : coords;
            if(stroke){if(contextRef.current)paintStrokeSegment(contextRef.current,stroke.points.at(-1),end,stroke,rect.width,rect.height);appendStrokePoint(stroke,end.x,end.y);}
            emitDrawEvent('end',end);
            activeStudentStrokeRef.current=null;
            try{if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);}catch{ /* Already cancelled. */ }
        };

        const handleTouchStart = (e) => {
            if (e.touches.length === 1 && e.cancelable) {
                e.preventDefault();
            }
        };

        canvas.addEventListener('pointerdown', handlePointerDown, { passive: false });
        canvas.addEventListener('pointermove', handlePointerMove, { passive: false });
        canvas.addEventListener('pointerup', handlePointerUp, { passive: false });
        canvas.addEventListener('pointerleave', handlePointerUp, { passive: false });
        canvas.addEventListener('pointercancel', handlePointerUp, { passive: false });
        canvas.addEventListener('lostpointercapture', handlePointerUp);
        canvas.addEventListener('touchstart', handleTouchStart, { passive: false });

        return () => {
            canvas.removeEventListener('pointerdown', handlePointerDown);
            canvas.removeEventListener('pointermove', handlePointerMove);
            canvas.removeEventListener('pointerup', handlePointerUp);
            canvas.removeEventListener('pointerleave', handlePointerUp);
            canvas.removeEventListener('pointercancel', handlePointerUp);
            canvas.removeEventListener('lostpointercapture', handlePointerUp);
            canvas.removeEventListener('touchstart', handleTouchStart);
        };
        }, [joined, locked, buzzerLocked, getCoordinates, emitDrawEvent, drawShapePreview, emitShapeEvent, emitShapeMoveEvent, findShapeAtPoint, renderShapes, updateDraggedShape]);


    const [clearProgress, setClearProgress] = useState(0);

    const clearCanvas = () => {
        isDrawing.current=false;activePointerId.current=null;
        snapshotsRef.current?.reset();
        latestTeacherSync.current += 1;
        deltaRef.current.reset();
        const ctx = contextRef.current;
        const canvas = canvasRef.current;
        if (ctx && canvas) {
            const rect = canvas.getBoundingClientRect();
            ctx.globalCompositeOperation = 'source-over';
            ctx.clearRect(0, 0, rect.width, rect.height);
            // Only clear strokes — background canvas stays intact
        }
        baseDrawingImageDataRef.current = null;
        baseDrawingImageRef.current = null;
        drawingHistoryRef.current = [];
        activeStudentStrokeRef.current = null;
        activeTeacherStrokeRef.current = null;
        shapeObjectsRef.current = [];
        selectedShapeIdRef.current = null;
        const shapeCanvas = shapeCanvasRef.current;
        const shapeCtx = shapeContextRef.current;
        if (shapeCanvas && shapeCtx) {
            shapeCtx.save();
            shapeCtx.setTransform(1, 0, 0, 1, 0, 0);
            shapeCtx.clearRect(0, 0, shapeCanvas.width, shapeCanvas.height);
            shapeCtx.restore();
        }
        if (socketRef.current) {
            if (isRoomReady(socketRef.current)) socketRef.current.emit('student-clear');
            publishBoardSnapshot();
        }
        setClearProgress(0); // Reset slider
    };

    const handleClearSliderChange = (e) => {
        const val = parseInt(e.target.value);
        setClearProgress(val);
        if (val >= 100) {
            clearCanvas();
        }
    };

    const handleClearSliderRelease = () => {
        if (clearProgress < 100) {
            setClearProgress(0);
        }
    };

    const buzzerSecondsLeft = buzzerState?.active
        ? Math.max(0, Math.ceil((buzzerState.endsAt - (buzzerNow + buzzerClockOffset)) / 1000))
        : 0;

    const pressBuzzer = () => {
        if (!isRoomReady(socketRef.current) || !buzzerState?.active || buzzerPending || buzzerState.submitted || buzzerSecondsLeft <= 0) return;
        isDrawing.current = false;
        activePointerId.current = null;
        shapeStartRef.current = null;
        shapeDragRef.current = null;
        setBuzzerPending(true);
        setBuzzerNotice('');
        snapshotsRef.current?.flush();
        socketRef.current?.emit('buzzer-press');
    };

    if (!roomId) {
        return <div style={{ padding: '2rem', textAlign: 'center' }}>{say('沒有房間號碼。請掃描老師的二維碼，或由白板首頁輸入。', 'No room code. Please scan the QR code or enter it on the whiteboard home page.')}</div>;
    }

    if (!joined) {
        return (
            <div className={styles.joinContainer}>
                <div className={styles.joinCard}>
                    <div className={styles.roomBadgeWrapper}>
                        <span className={styles.roomBadge}>{say('房間', 'Room')} {roomId}</span>
                    </div>
                    <h2 className={styles.modalTitle}>{say('加入白板', 'Join the Board')}</h2>
                    <p className={styles.modalDesc}>
                        {say('輸入姓名便可開始書寫。', 'Enter your name to start writing.')}
                    </p>

                    <form onSubmit={(e) => {
                        e.preventDefault();
                        if (name.trim()) setJoined(true);
                    }}>
                        <input
                            type="text"
                            className={styles.inputField}
                            placeholder={say('你的姓名', 'Your full name')}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            disabled={!!error}
                            autoFocus
                        />
                        {error && <p style={{ color: '#ef4444', marginBottom: '1rem', fontSize: '0.875rem' }}>{error}</p>}
                        <button
                            type="submit"
                            className={styles.joinBtn}
                            disabled={!name.trim() || !!error}
                        >
                            {say('開始書寫', 'Start Writing')}
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.container}>
            <ConnectionNotice status={connectionStatus} />
            {buzzerState?.roundId && (
                <div className={styles.buzzerRow} aria-live="polite">
                    <div className={styles.buzzerStatus}>
                        <strong>{buzzerState.active ? say('限時搶答', 'Timed buzz') : say('搶答結果', 'Buzz results')}</strong>
                        <span>
                            {buzzerState.active
                                ? buzzerSubmitted ? say(`已提交 · 倒數 ${buzzerSecondsLeft} 秒`, `Sent · ${buzzerSecondsLeft} s left`) : say(`倒數 ${buzzerSecondsLeft} 秒`, `${buzzerSecondsLeft} s left`)
                                : buzzerState.verdict === 'correct'
                                    ? say(`答對了！獲得 ${buzzerState.coins} 金幣`, `Correct! You earned ${buzzerState.coins} coins`)
                                    : buzzerState.verdict === 'wrong'
                                        ? say('答案錯誤，未獲金幣', 'Not correct. No coins this time.')
                                        : buzzerLocked
                                            ? buzzerSubmitted ? say('已提交，等待老師關閉結果', 'Sent. Waiting for your teacher to close the results.') : say('時間到，畫面已鎖定，等待老師關閉結果', 'Time is up and the board is locked. Waiting for your teacher to close the results.')
                                            : buzzerState.dismissed ? say('結果已關閉，畫面已解鎖', 'The results are closed and the board is unlocked.') : say('等待搶答結果', 'Waiting for the results')}
                        </span>
                        {buzzerNotice && <small>{buzzerNotice}</small>}
                    </div>
                    {buzzerState.active && (
                        <button
                            type="button"
                            className={styles.buzzerPressBtn}
                            onClick={pressBuzzer}
                            disabled={buzzerSubmitted || buzzerSecondsLeft <= 0}
                        >
                            {buzzerPending ? say('提交中…', 'Sending…') : buzzerSubmitted ? say('已提交', 'Sent') : say('搶答', 'Buzz')}
                        </button>
                    )}
                </div>
            )}
            {/* Toolbar - hidden when locked */}
            {!locked && (
            <div className={`${styles.toolbar} ${buzzerLocked ? styles.toolbarLocked : ''}`} aria-disabled={buzzerLocked}>
                <button
                    className={`${styles.toolBtn} ${activeTool === 'pen' ? styles.active : ''}`}
                    style={{ color: activeTool === 'pen' ? penColor : undefined }}
                    onClick={() => {
                        setActiveTool('pen');
                        setShowShapePicker(false);
                        setShowColorPicker((visible) => !visible);
                    }}
                    title={say('筆', 'Pen')}
                    aria-label={say('筆及顏色', 'Pen and pen colors')}
                    aria-expanded={showColorPicker}
                >
                    <Pen size={20} color={penColor} />
                </button>
                {showColorPicker && (
                    <div className={styles.colorPicker} role="group" aria-label={say('筆的顏色', 'Pen colors')}>
                        {PEN_COLORS.map((color) => (
                            <button
                                key={color}
                                type="button"
                                className={`${styles.colorSwatch} ${penColor === color ? styles.selectedColor : ''}`}
                                style={{ backgroundColor: color }}
                                onClick={() => {
                                    setPenColor(color);
                                    setActiveTool('pen');
                                    setShowColorPicker(false);
                                }}
                                aria-label={say(`選用 ${color} 筆`, `Choose ${color} pen`)}
                                aria-pressed={penColor === color}
                            />
                        ))}
                    </div>
                )}
                <button
                    className={`${styles.toolBtn} ${activeTool === 'shape' ? styles.active : ''}`}
                    onClick={() => {
                        setActiveTool('shape');
                        setShowColorPicker(false);
                        setShowShapePicker((visible) => !visible);
                    }}
                    title={say('圖形', 'Shapes')}
                    aria-label={say('圖形', 'Shapes')}
                    aria-expanded={showShapePicker}
                >
                    <Shapes size={20} />
                </button>
                {showShapePicker && (
                    <div className={styles.shapePicker} role="group" aria-label={say('圖形', 'Shapes')}>
                        {SHAPE_OPTIONS.map(({ id, label, icon: ShapeIcon, glyph }) => (
                            <button
                                key={id}
                                type="button"
                                className={`${styles.shapeSwatch} ${selectedShape === id ? styles.selectedShape : ''}`}
                                onClick={() => {
                                    setSelectedShape(id);
                                    setActiveTool('shape');
                                    setShowShapePicker(false);
                                }}
                                title={say(...label)}
                                aria-label={say(...label)}
                                aria-pressed={selectedShape === id}
                            >
                                {ShapeIcon ? <ShapeIcon size={20} /> : <span className={styles.shapeGlyph}>{glyph}</span>}
                            </button>
                        ))}
                    </div>
                )}
                <button
                    className={`${styles.toolBtn} ${activeTool === 'eraser' ? styles.active : ''}`}
                    onClick={() => {
                        setActiveTool('eraser');
                        setShowColorPicker(false);
                        setShowShapePicker(false);
                    }}
                    title={say('橡皮擦', 'Eraser')} aria-label={say('橡皮擦', 'Eraser')}
                >
                    <Eraser size={20} />
                </button>

                <div className={styles.divider}></div>

                {/* Slide to Clear */}
                <div className={styles.sliderContainer} title={say('滑動清除全部', 'Slide to Clear All')}>
                    <div className={styles.sliderTrack}>
                        <div 
                            className={styles.sliderFill} 
                            style={{ width: `${clearProgress}%`, opacity: clearProgress / 100 }}
                        ></div>
                        <input
                            type="range"
                            min="0"
                            max="100"
                            value={clearProgress}
                            onChange={handleClearSliderChange}
                            onMouseUp={handleClearSliderRelease}
                            onTouchEnd={handleClearSliderRelease}
                            className={styles.clearSlider}
                        />
                        <div className={styles.sliderLabel} style={{ opacity: 1 - (clearProgress / 50) }}>
                             {say('滑動清除', 'Slide to Clear')}
                        </div>
                    </div>
                    <div className={styles.sliderIcon}>
                        <Trash2 size={16} color={clearProgress > 90 ? "#ef4444" : "#9ca3af"} />
                    </div>
                </div>
            </div>
            )}

            <div className={styles.boardArea}>
                {/* Background image canvas (bottom layer) */}
                <canvas
                    ref={bgCanvasRef}
                    className={styles.bgCanvas}
                />
                {/* Vector shape layer */}
                <canvas
                    ref={shapeCanvasRef}
                    className={styles.shapeCanvas}
                />
                {/* Drawing canvas (top layer, transparent) */}
                <canvas
                    ref={canvasRef}
                    className={styles.canvas}
                    style={locked || buzzerLocked ? { pointerEvents: 'none' } : {}}
                />
                {buzzerLocked && (
                    <div className={styles.buzzerBoardLock} aria-live="polite">
                        <Lock size={28} aria-hidden="true" />
                        <strong>{buzzerSubmitted ? say('已提交', 'Sent') : say('搶答時間結束', 'Time is up')}</strong>
                    </div>
                )}
            </div>

            {/* Lock Overlay */}
            {locked && (
                <div className={styles.lockOverlay}>
                    <div className={styles.lockContent}>
                        <Lock size={64} strokeWidth={1.5} />
                        <p>{say('老師已鎖定白板', 'Board locked by teacher')}</p>
                    </div>
                </div>
            )}
        </div>
    );
}
