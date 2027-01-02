import { createBoardTimeline } from '../utils/boardTimeline.mjs';
import { paintStrokes, paintStrokeSegment } from '../utils/paintBoard';
import { pngFromWire } from '../utils/pngWire';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { say } from '../utils/say';
import styles from './Teacher.module.css';
import { renderShapeLayer } from '../utils/drawing';
import { fitBoard, readSurface, surfaceOfStrokes } from '../utils/boardSurface';
import { createRoomSocket, isRoomReady, watchRoomConnection } from '../utils/roomConnection';
import ConnectionNotice from './ConnectionNotice';
import AudienceButton from './AudienceButton';
import ResumedNotice from './ResumedNotice';
import { initialRoomAudience, saveRoomAudience } from '../utils/roomAudience';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || window.location.origin;
const STUDENTS_PER_PAGE = 12;
const OFFSCREEN_WIDTH = 800;
const OFFSCREEN_HEIGHT = 600;

export default function Teacher() {
    const [searchParams] = useSearchParams();
    const roomId = searchParams.get('room');

    const socketRef = useRef(null);

    // students: [{ socketId, name }]
    const [students, setStudents] = useState([]);
    const [requestedPage, setPage] = useState(0);
    const page = Math.min(requestedPage, Math.max(0, Math.ceil(students.length / STUDENTS_PER_PAGE) - 1));
    const [zoomedStudent, setZoomedStudent] = useState(null); // socketId or null
    const [showLargeQR, setShowLargeQR] = useState(false);
    const [locked, setLocked] = useState(false);
    const [resumedFor, setResumedFor] = useState(null); // who may join a board that was still open when a new lesson began
    const [connectionStatus, setConnectionStatus] = useState('connecting');

    // Teacher drawing state
    const [teacherActiveTool, setTeacherActiveTool] = useState('pen');
    const isTeacherDrawing = useRef(false);
    const teacherLastPos = useRef({ normX: 0, normY: 0 });
    const teacherGestureRef = useRef(null);

    // Special offscreen canvas for the Teacher Board
    const teacherOffscreenRef = useRef(null);

    // Map<socketId, { canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D }>
    const offscreenCanvasesRef = useRef(new Map());
    // Map<socketId, { drawing: boolean }> — track per-student drawing state for beginPath
    const drawStateRef = useRef(new Map());

    // Refs for visible grid canvases
    const gridCanvasRefs = useRef(new Map());
    // Ref for zoomed canvas
    const zoomCanvasRef = useRef(null);
    const requestPaintRef = useRef(() => {});
    const markChanged = useCallback((id) => {
        const board = id === 'teacher' ? teacherOffscreenRef.current : offscreenCanvasesRef.current.get(id);
        if (board) board.revision = (board.revision || 0) + 1;
        requestPaintRef.current();
    }, []);

    useEffect(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 1200;
        canvas.height = 900;
        const ctx = canvas.getContext('2d');
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        teacherOffscreenRef.current = { canvas, ctx };
    }, []);

    const getOrCreateOffscreen = useCallback((studentId) => {
        if (!offscreenCanvasesRef.current.has(studentId)) {
            const canvas = document.createElement('canvas');
            canvas.width = OFFSCREEN_WIDTH;
            canvas.height = OFFSCREEN_HEIGHT;
            const ctx = canvas.getContext('2d');
            const shapeCanvas = document.createElement('canvas');
            shapeCanvas.width = OFFSCREEN_WIDTH;
            shapeCanvas.height = OFFSCREEN_HEIGHT;
            const shapeCtx = shapeCanvas.getContext('2d');
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            shapeCtx.lineCap = 'round';
            shapeCtx.lineJoin = 'round';
            // White background
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT);
            offscreenCanvasesRef.current.set(studentId, { canvas, ctx, shapeCanvas, shapeCtx, shapes: [], timeline: createBoardTimeline() });
        }
        return offscreenCanvasesRef.current.get(studentId);
    }, []);

    // Socket setup
    useEffect(() => {
        if (!roomId) return;

        const socket = createRoomSocket(SERVER_URL);
        socketRef.current = socket;
        const stopWatchingConnection = watchRoomConnection(socket, {
            onChange: setConnectionStatus,
            join: () => socket.emit('join-room', { roomId, name: 'Teacher', isTeacher: true,
                ...initialRoomAudience(roomId) }),
        });
        socket.on('disconnect', () => {
            if (teacherGestureRef.current?.studentId !== 'teacher') {
                isTeacherDrawing.current = false;
                teacherGestureRef.current = null;
            }
        });
        socket.on('teacher-connection', state => {
            if (typeof state.locked === 'boolean') setLocked(state.locked);
        });
        socketRef.current.on('lock-board', () => setLocked(true));
        socketRef.current.on('unlock-board', () => setLocked(false));

        socketRef.current.on('room-audience', data => {
            saveRoomAudience(roomId, data.audienceRules);
            setResumedFor(data.resumed ? data.audienceLabel : null);
        });

        const setSurface = (studentId, value) => {
            const surface = readSurface(value), offscreen = surface && getOrCreateOffscreen(studentId);
            if (!surface || (offscreen.surface?.width === surface.width && offscreen.surface?.height === surface.height)) return;
            offscreen.surface = surface;
            renderShapeLayer(offscreen.shapeCtx, offscreen.shapeCanvas, offscreen.shapes, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT, surface);
            markChanged(studentId);
        };
        socketRef.current.on('board-surface', data => { if (data?.studentId) setSurface(data.studentId, data); });

        socketRef.current.on('student-list', (list) => {
            for (const student of list) if (student.surface) setSurface(student.socketId, student.surface);
            setStudents(list);
            // Clean up offscreen canvases for students who left
            const activeIds = new Set(list.map(s => s.socketId));
            for (const id of offscreenCanvasesRef.current.keys()) {
                if (!activeIds.has(id)) {
                    offscreenCanvasesRef.current.delete(id);
                    drawStateRef.current.delete(id);
                }
            }
        });

        const draw = (data, replaying = false) => {
            const { studentId, id, x, y, state, shape, startX, startY, endX, endY, color, size, isEraser } = data;
            if (!studentId) return;

            const offscreen = getOrCreateOffscreen(studentId);
            if (!replaying && !offscreen.timeline.record(data)) return;
            markChanged(studentId);
            if (offscreen.pendingDraws && !data.liveOrder) {
                offscreen.pendingDraws.push(data);
                return;
            }
            // A pupil's page from before boards had a size tells it with every stroke.
            if (!offscreen.surface && data.origin !== 'teacher') setSurface(studentId, data);
            const { ctx, shapeCanvas, shapeCtx, shapes } = offscreen;

            if (state === 'shape' && shape) {
                const shapeObject = { id, shape, startX, startY, endX, endY, color: color || '#000000', size: size || 1.5 };
                const existingIndex = shapes.findIndex((item) => item.id === id);
                if (existingIndex >= 0) shapes[existingIndex] = shapeObject;
                else shapes.push(shapeObject);
                renderShapeLayer(shapeCtx, shapeCanvas, shapes, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT, offscreen.surface);
                return;
            }

            if (state === 'shape-move' && id) {
                const shapeObject = shapes.find((item) => item.id === id);
                if (shapeObject) {
                    Object.assign(shapeObject, { startX, startY, endX, endY });
                    renderShapeLayer(shapeCtx, shapeCanvas, shapes, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT, offscreen.surface);
                }
                return;
            }


            if (state === 'start' || state === 'move' || state === 'end') {
                let positions=drawStateRef.current.get(studentId);
                if(!positions){positions=new Map();drawStateRef.current.set(studentId,positions);}
                const key=data.strokeId||(data.origin||'student')+':legacy';
                const point={x,y},previous=state==='start'?point:(positions.get(key)||point);
                paintStrokeSegment(ctx,previous,point,{color,size:isEraser?size*2:size,isEraser,
                    surfaceWidth:data.surfaceWidth||800,surfaceHeight:data.surfaceHeight||600},OFFSCREEN_WIDTH,OFFSCREEN_HEIGHT);
                positions.set(key,point);
            }
        };
        socketRef.current.on('draw', draw);

        socketRef.current.on('student-board-snapshot', ({ studentId, imageData, baseImageData, strokes, shapes, liveOrder, boardGeneration }) => {
            if (!studentId) return;
            const offscreen = getOrCreateOffscreen(studentId);
            offscreen.boardGeneration=boardGeneration;
            const version = (offscreen.snapshotVersion || 0) + 1;
            offscreen.snapshotVersion = version;
            const vector = Array.isArray(strokes);
            const source = pngFromWire(vector ? baseImageData : imageData);
            if (!vector && (typeof source !== 'string' || !source.startsWith('data:image/png;base64,'))) return;
            offscreen.pendingDraws = [];
            const replay = () => {
                const pending = offscreen.pendingDraws || [];
                offscreen.pendingDraws = null;
                for (const event of pending) draw(event,true);
                markChanged(studentId);
            };
            const apply = image => {
                if (offscreenCanvasesRef.current.get(studentId) !== offscreen || offscreen.snapshotVersion !== version) return;
                const newer=liveOrder?offscreen.timeline.confirm(liveOrder):[];
                if(newer===null){offscreen.pendingDraws=null;return;}
                offscreen.ctx.globalCompositeOperation = 'source-over';
                offscreen.ctx.clearRect(0, 0, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT);
                if (image) offscreen.ctx.drawImage(image, 0, 0, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT);
                if (vector) paintStrokes(offscreen.ctx, strokes, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT);
                offscreen.surface ||= surfaceOfStrokes(strokes);
                offscreen.shapes = Array.isArray(shapes) ? shapes.map(shape => ({ ...shape })) : [];
                renderShapeLayer(offscreen.shapeCtx, offscreen.shapeCanvas, offscreen.shapes, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT, offscreen.surface);
                const positions=new Map();
                for(const stroke of strokes||[]){const n=stroke.pointData?stroke.pointData.length/2:stroke.points?.length;
                    if(n)positions.set(stroke.id||'student:legacy',stroke.pointData?{x:stroke.pointData[(n-1)*2],y:stroke.pointData[(n-1)*2+1]}:stroke.points[n-1]);}
                drawStateRef.current.set(studentId,positions);
                if(liveOrder){offscreen.pendingDraws=null;for(const event of newer)draw(event,true);markChanged(studentId);}
                else replay();
            };
            if (!source) { apply(null); return; }
            const image = new Image();
            image.onload = () => apply(image);
            image.onerror = () => {
                if (offscreenCanvasesRef.current.get(studentId) === offscreen && offscreen.snapshotVersion === version) replay();
            };
            image.src = source;
        });

        socketRef.current.on('student-clear', ({ studentId }) => {
            if (offscreenCanvasesRef.current.has(studentId)) {
                markChanged(studentId);
                const offscreen = offscreenCanvasesRef.current.get(studentId);
                offscreen.snapshotVersion = (offscreen.snapshotVersion || 0) + 1; offscreen.pendingDraws = null;
                offscreen.timeline.clear();drawStateRef.current.delete(studentId);
                const { ctx, shapeCanvas, shapeCtx, shapes } = offscreen;
                ctx.globalCompositeOperation = 'source-over';
                ctx.clearRect(0, 0, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT);
                shapes.length = 0;
                renderShapeLayer(shapeCtx, shapeCanvas, shapes, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT, offscreen.surface);
            }
        });

        socketRef.current.on('student-clear', ({studentId}) => {
            if(teacherGestureRef.current?.studentId===studentId){isTeacherDrawing.current=false;teacherGestureRef.current=null;}
            const offscreen=offscreenCanvasesRef.current.get(studentId);
            if(!offscreen)return;
            offscreen.snapshotVersion=(offscreen.snapshotVersion||0)+1;offscreen.pendingDraws=null;
            offscreen.timeline.clear();drawStateRef.current.delete(studentId);
            offscreen.ctx.clearRect(0,0,OFFSCREEN_WIDTH,OFFSCREEN_HEIGHT);
            offscreen.shapes=[];renderShapeLayer(offscreen.shapeCtx,offscreen.shapeCanvas,offscreen.shapes,OFFSCREEN_WIDTH,OFFSCREEN_HEIGHT);
            markChanged(studentId);
        });

        socketRef.current.on('clear-board', (state = {}) => {
            isTeacherDrawing.current=false;teacherGestureRef.current=null;
            // Clear all offscreen canvases
            for (const [studentId, offscreen] of offscreenCanvasesRef.current) {
                if(state.boardGeneration)offscreen.boardGeneration=state.boardGeneration;
                markChanged(studentId);
                offscreen.snapshotVersion = (offscreen.snapshotVersion || 0) + 1; offscreen.pendingDraws = null;
                offscreen.timeline.clear();drawStateRef.current.delete(studentId);
                const { ctx, shapeCanvas, shapeCtx, shapes } = offscreen;
                ctx.globalCompositeOperation = 'source-over';
                ctx.clearRect(0, 0, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT);
                shapes.length = 0;
                renderShapeLayer(shapeCtx, shapeCanvas, shapes, OFFSCREEN_WIDTH, OFFSCREEN_HEIGHT, offscreen.surface);
            }
        });

        return () => {
            stopWatchingConnection();
            if (socketRef.current === socket) socketRef.current = null;
        };
    }, [roomId, getOrCreateOffscreen, markChanged]);

    // Idle boards schedule no animation frames. A changed board, layout,
    // background or newly visible page requests one coalesced paint.
    useEffect(() => {
        let frame = null, cache = new WeakMap();
        const paint = (canvas, board) => {
            if (!canvas || !board) return;
            if (cache.has(canvas) && cache.get(canvas) === board.revision) return;
            const rect = canvas.getBoundingClientRect();
            if (!rect.width || !rect.height || rect.bottom < 0 || rect.top > innerHeight) return;
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const width = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
            if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, width, height);
            ctx.imageSmoothingQuality = 'high'; // thin lines stay whole on small tiles
            const area = fitBoard(board.surface, width, height), place = [area.x, area.y, area.width, area.height];
            if (area.width < width || area.height < height) { ctx.fillStyle = '#ece3d2'; ctx.fillRect(0, 0, width, height); }
            ctx.fillStyle = '#fff'; ctx.fillRect(...place);
            ctx.drawImage(board.canvas, ...place);
            if (board.shapeCanvas) ctx.drawImage(board.shapeCanvas, ...place);
            cache.set(canvas, board.revision);
        };
        const render = () => {
            frame = null;
            for (const [id, canvas] of gridCanvasRefs.current) paint(canvas, offscreenCanvasesRef.current.get(id));
            paint(zoomCanvasRef.current, zoomedStudent === 'teacher' ? teacherOffscreenRef.current : offscreenCanvasesRef.current.get(zoomedStudent));
        };
        const request = (layout = false) => {
            if (layout === true) cache = new WeakMap();
            if (frame === null && !document.hidden) frame = requestAnimationFrame(render);
        };
        const layout = () => request(true);
        requestPaintRef.current = request;
        const resize = new ResizeObserver(layout);
        for (const canvas of gridCanvasRefs.current.values()) resize.observe(canvas);
        if (zoomCanvasRef.current) resize.observe(zoomCanvasRef.current);
        window.addEventListener('resize', layout);
        window.addEventListener('scroll', layout, true);
        document.addEventListener('visibilitychange', layout);
        request();
        return () => {
            if (frame !== null) cancelAnimationFrame(frame);
            resize.disconnect(); requestPaintRef.current = () => {};
            window.removeEventListener('resize', layout);
            window.removeEventListener('scroll', layout, true);
            document.removeEventListener('visibilitychange', layout);
        };
    }, [zoomedStudent, page, students]);

    // Pagination
    const totalPages = Math.max(1, Math.ceil(students.length / STUDENTS_PER_PAGE));
    const visibleStudents = students.slice(page * STUDENTS_PER_PAGE, (page + 1) * STUDENTS_PER_PAGE);

    const clearAllBoards = () => {
        if (isRoomReady(socketRef.current)) {
            socketRef.current.emit('clear-board');
        }
    };

    const toggleLock = () => {
        if (isRoomReady(socketRef.current)) {
            if (locked) {
                socketRef.current.emit('unlock-board');
            } else {
                socketRef.current.emit('lock-board');
            }
        }
    };

    const emitTeacherDraw = useCallback((studentId,state,normX,normY) => {
        if (studentId === 'teacher' || !isRoomReady(socketRef.current)) return;
        const offscreen=offscreenCanvasesRef.current.get(studentId),gesture=teacherGestureRef.current;
        const data={studentId,x:normX,y:normY,state,color:'#ef4444',size:gesture?.isEraser?10:3,isEraser:!!gesture?.isEraser,
            strokeId:gesture?.id,eventId:crypto.randomUUID(),origin:'teacher',surfaceWidth:800,surfaceHeight:600,boardGeneration:offscreen?.boardGeneration};
        offscreen?.timeline.record(data);socketRef.current.emit('teacher-draw',data);
    }, []);
    const getZoomNormCoords = (e) => {
        const canvas = zoomCanvasRef.current;
        const rect = canvas.getBoundingClientRect();
        
        const cssX = e.clientX - rect.left;
        const cssY = e.clientY - rect.top;
        
        const offscreen = zoomedStudent === 'teacher' 
            ? teacherOffscreenRef.current 
            : offscreenCanvasesRef.current.get(zoomedStudent);
            
        if (!offscreen) return null;
        
        const area = fitBoard(offscreen.surface, rect.width, rect.height);
        const normX = Math.min(1, Math.max(0, (cssX - area.x) / area.width));
        const normY = Math.min(1, Math.max(0, (cssY - area.y) / area.height));
        
        return { normX, normY, offscreen };
    };

    const handleZoomPointerDown = (e) => {
        if (!zoomedStudent || (zoomedStudent !== 'teacher' && !isRoomReady(socketRef.current))) return;
        if (e.cancelable) e.preventDefault();
        
        const coords = getZoomNormCoords(e);
        if (!coords) return;
        
        teacherGestureRef.current={id:crypto.randomUUID(),studentId:zoomedStudent,isEraser:teacherActiveTool==='eraser'};
        isTeacherDrawing.current = true;
        teacherLastPos.current = { normX: coords.normX, normY: coords.normY };
        
        const { offscreen, normX, normY } = coords;
        const ctx = offscreen.ctx;
        const pxX = normX * offscreen.canvas.width;
        const pxY = normY * offscreen.canvas.height;
        
        ctx.beginPath();
        if (teacherGestureRef.current?.isEraser) {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.lineWidth = 20;
        } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.moveTo(pxX, pxY);
        ctx.lineTo(pxX, pxY);
        ctx.stroke();
        
        markChanged(zoomedStudent);
        emitTeacherDraw(zoomedStudent, 'start', normX, normY);
    };

    const handleZoomPointerMove = (e) => {
        if (!isTeacherDrawing.current || !zoomedStudent) return;
        if (e.cancelable) e.preventDefault();
        
        const coords = getZoomNormCoords(e);
        if (!coords) return;
        const { offscreen, normX, normY } = coords;
        
        const ctx = offscreen.ctx;
        const startX = teacherLastPos.current.normX * offscreen.canvas.width;
        const startY = teacherLastPos.current.normY * offscreen.canvas.height;
        const endX = normX * offscreen.canvas.width;
        const endY = normY * offscreen.canvas.height;
        
        ctx.beginPath();
        if (teacherGestureRef.current?.isEraser) {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.lineWidth = 20;
        } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        
        teacherLastPos.current = { normX, normY };
        markChanged(zoomedStudent);
        emitTeacherDraw(zoomedStudent, 'move', normX, normY);
    };

    const handleZoomPointerUp = (e) => {
        if (!isTeacherDrawing.current || !zoomedStudent) return;
        if (e.cancelable) e.preventDefault();
        
        if(e.type!=='pointercancel')handleZoomPointerMove(e);
        isTeacherDrawing.current = false;
        
        const coords = getZoomNormCoords(e);
        if (coords) {
            markChanged(zoomedStudent);
            emitTeacherDraw(zoomedStudent, 'end', coords.normX, coords.normY);
        }
    };

    const joinUrl = `${window.location.origin}/student?room=${roomId}`;

    const zoomedStudentName = zoomedStudent === 'teacher' 
        ? say('老師白板', 'Teacher Board')
        : (zoomedStudent ? (students.find(s => s.socketId === zoomedStudent)?.name || say('未知學生', 'Unknown Student')) : '');

    return (
        <div className={styles.container}>
            <ConnectionNotice status={connectionStatus} />
            {/* Header */}
            <header className={styles.header}>
                <div className={styles.headerLeft}>
                    <h1>{say('互動白板', 'Interactive Whiteboard')}</h1>
                    <div className={styles.roomBadge}>{say('房間', 'Room')} {roomId}</div>
                </div>

                <div className={styles.headerCenter}>
                    <span className={styles.studentCount}>
                        {say(`已連線 ${students.length} 人`, `${students.length} Student${students.length !== 1 ? 's' : ''} Connected`)}
                    </span>
                </div>

                <div className={styles.headerRight}>
                    <AudienceButton roomId={roomId} serverUrl={SERVER_URL} />
                    <button
                        className={styles.teachingBtn}
                        onClick={() => setZoomedStudent('teacher')}
                    >
                        {say('老師示範', 'Teaching')}
                    </button>

                    <button
                        className={locked ? styles.unlockBtn : styles.lockBtn}
                        onClick={toggleLock}
                        disabled={connectionStatus !== 'connected'}
                    >
                        {locked ? say('解鎖', 'Unlock') : say('鎖定', 'Lock')}
                    </button>

                    <button className={styles.clearBtn} onClick={clearAllBoards} disabled={connectionStatus !== 'connected'}>
                        {say('清除全部', 'Clear All')}
                    </button>

                    <div
                        className={styles.qrContainer}
                        onClick={() => setShowLargeQR(true)}
                        title={say('按下放大', 'Click to enlarge')}
                    >
                        <div className={styles.qrLabel}>{say('掃描加入', 'Scan to Join')}</div>
                        <QRCodeSVG value={joinUrl} size={64} />
                    </div>
                </div>
            </header>
            <ResumedNotice audience={resumedFor} roomId={roomId} serverUrl={SERVER_URL} onClose={() => setResumedFor(null)} />

            {/* Main Grid Area */}
            <main className={styles.gridArea}>
                {students.length === 0 ? (
                    <div className={styles.emptyState}>
                        <img className={styles.emptyIcon} src="/shared/art/whiteboard.webp?v=20261226" alt="" />
                        <h2>{say('等待學生加入…', 'Waiting for students…')}</h2>
                        <p>{say('請學生掃描二維碼或輸入房間號碼。', 'Share the room code or QR code for students to join.')}</p>
                    </div>
                ) : (
                    <div className={styles.grid}>
                        {visibleStudents.map((student) => (
                            <div
                                key={student.socketId}
                                className={styles.studentTile}
                                onClick={() => setZoomedStudent(student.socketId)}
                            >
                                <div className={styles.tileHeader}>
                                    <span className={styles.dot}></span>
                                    <span className={styles.tileName}>{student.name}</span>
                                </div>
                                <div className={styles.tileCanvas}>
                                    <canvas
                                        ref={(el) => {
                                            if (el) {
                                                gridCanvasRefs.current.set(student.socketId, el);
                                                // Ensure offscreen exists
                                                getOrCreateOffscreen(student.socketId);
                                            } else {
                                                gridCanvasRefs.current.delete(student.socketId);
                                            }
                                        }}
                                        className={styles.miniCanvas}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </main>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className={styles.pagination}>
                    <button
                        className={styles.pageBtn}
                        disabled={page === 0}
                        onClick={() => setPage(p => p - 1)}
                    >
                        {say('上一頁', 'Previous')}
                    </button>
                    <span className={styles.pageIndicator}>
                        {say(`第 ${page + 1} 頁，共 ${totalPages} 頁`, `Page ${page + 1} of ${totalPages}`)}
                    </span>
                    <button
                        className={styles.pageBtn}
                        disabled={page >= totalPages - 1}
                        onClick={() => setPage(p => p + 1)}
                    >
                        {say('下一頁', 'Next')}
                    </button>
                </div>
            )}

            {/* Zoom Modal */}
            {zoomedStudent && (
                <div className={styles.zoomOverlay} onClick={() => setZoomedStudent(null)}>
                    <div className={styles.zoomContent} onClick={e => e.stopPropagation()}>
                        <div className={styles.zoomHeader}>
                            <h2 className={styles.zoomTitle}>{zoomedStudentName}</h2>
                            <div className={styles.zoomToolbar}>
                                <button 
                                    className={`${styles.zoomToolBtn} ${teacherActiveTool === 'pen' ? styles.zoomToolActive : ''}`}
                                    onClick={() => setTeacherActiveTool('pen')}
                                >{say('筆', 'Pen')}</button>
                                <button 
                                    className={`${styles.zoomToolBtn} ${teacherActiveTool === 'eraser' ? styles.zoomToolActive : ''}`}
                                    onClick={() => setTeacherActiveTool('eraser')}
                                >{say('橡皮擦', 'Eraser')}</button>
                                {zoomedStudent === 'teacher' && (
                                    <button 
                                        className={styles.zoomToolBtn}
                                        onClick={() => {
                                            const offscreen = teacherOffscreenRef.current;
                                            if (offscreen) {
                                                const { ctx, canvas } = offscreen;
                                                ctx.clearRect(0, 0, canvas.width, canvas.height);
                                                ctx.fillStyle = '#ffffff';
                                                ctx.fillRect(0, 0, canvas.width, canvas.height);
                                                markChanged('teacher');
                                            }
                                        }}
                                    >{say('清除', 'Clear')}</button>
                                )}
                            </div>
                            <button className={styles.closeZoomBtn} onClick={() => setZoomedStudent(null)}>×</button>
                        </div>
                        <div className={styles.zoomCanvasWrapper}>
                            <canvas 
                                ref={zoomCanvasRef} 
                                className={styles.zoomCanvas} 
                                onPointerDown={handleZoomPointerDown}
                                onPointerMove={handleZoomPointerMove}
                                onPointerUp={handleZoomPointerUp}
                                onPointerCancel={handleZoomPointerUp}
                                onPointerLeave={handleZoomPointerUp}
                                style={{ touchAction: 'none' }}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Large QR Code Overlay */}
            {showLargeQR && (
                <div className={styles.qrModalOverlay} onClick={() => setShowLargeQR(false)}>
                    <div className={styles.qrModalContent} onClick={e => e.stopPropagation()}>
                        <button className={styles.closeQRBtn} onClick={() => setShowLargeQR(false)}>×</button>
                        <h2 className={styles.qrModalTitle}>{say('掃描加入白板', 'Scan to Join Board')}</h2>
                        <div className={styles.largeQRCodeWrapper}>
                            <QRCodeSVG value={joinUrl} size={300} />
                        </div>
                        <div className={styles.qrModalRoomCode}>
                            {say('房間號碼：', 'Room Code: ')}<strong>{roomId}</strong>
                        </div>
                        <p className={styles.qrModalInstructions}>
                            {say('用裝置鏡頭對準二維碼即可加入', 'Point your device camera here to join')}
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}
