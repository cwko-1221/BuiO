import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { say } from '../utils/say';
import styles from './Home.module.css';

const newRoomId = () => Math.random().toString(36).substring(2, 8).toUpperCase();

export default function Home() {
    const navigate = useNavigate();
    const [joinCode, setJoinCode] = useState('');
    // Teachers open a board and pupils join one, so each sees one main button. Not known: show both.
    const [role, setRole] = useState(null);

    useEffect(() => {
        let gone = false;
        fetch('/api/auth/me', { credentials: 'include' }).then(res => res.json())
            .then(data => { if (!gone) setRole(data.user?.role || data.student?.role || ''); })
            .catch(() => { if (!gone) setRole(''); });
        return () => { gone = true; };
    }, []);

    const SERVER_URL = import.meta.env.VITE_SERVER_URL || window.location.origin;

    const joinRoom = async (e) => {
        e.preventDefault();
        if (!joinCode.trim()) return;
        const code = joinCode.trim().toUpperCase();
        try {
            const res = await fetch(`${SERVER_URL}/api/room-type/${code}`);
            const data = await res.json();
            if (data.type === 'class') {
                navigate(`/class-student?room=${code}`);
            } else {
                navigate(`/student?room=${code}`);
            }
        } catch {
            // Fallback to regular student if server is unreachable
            navigate(`/student?room=${code}`);
        }
    };

    return (
        <div className={styles.page}>
            <header className={styles.bar}>
                <a className={styles.back} href="/">{say('返回平台', 'Back to platform')}</a>
                <strong>{say('互動白板', 'Interactive Whiteboard')}</strong>
            </header>
            <main className={styles.card} aria-busy={role === null}>
                <img className={styles.picture} src="/shared/art/whiteboard.webp?v=20261226" alt="" />
                <div className={styles.words}>
                    {role !== null && role !== 'student' && (
                        <section>
                            <h1>{say('開啟一塊白板', 'Open a whiteboard')}</h1>
                            <p>{say('學生掃描二維碼或輸入房間號碼便可加入。', 'Pupils scan the QR code or type the room code to join.')}</p>
                            <button type="button" className={styles.primary} onClick={() => navigate(`/teacher?room=${newRoomId()}`)}>
                                {say('開啟白板', 'Open whiteboard')}
                            </button>
                            <button type="button" className={styles.second} onClick={() => navigate(`/class-teacher?room=${newRoomId()}`)}>
                                {say('用工作紙開課（可上載圖片及搶答）', 'Start with a worksheet (picture and buzzer)')}
                            </button>
                        </section>
                    )}
                    {role !== null && role !== 'teacher' && (
                        <section>
                            <h1>{say('加入老師的白板', 'Join your teacher’s board')}</h1>
                            <p>{say('輸入老師顯示的房間號碼。', 'Type the room code your teacher is showing.')}</p>
                            <form onSubmit={joinRoom} className={styles.form}>
                                <input type="text" aria-label={say('房間號碼', 'Room code')} placeholder="A1B2C3" autoCapitalize="characters" autoComplete="off"
                                    value={joinCode} onChange={(e) => setJoinCode(e.target.value)} />
                                <button type="submit" className={role === 'student' ? styles.primary : styles.second} disabled={!joinCode.trim()}>
                                    {say('加入', 'Join')}
                                </button>
                            </form>
                        </section>
                    )}
                </div>
            </main>
        </div>
    );
}
