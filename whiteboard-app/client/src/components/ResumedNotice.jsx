import { say } from '../utils/say';
import styles from './ResumedNotice.module.css';

/** The teacher began a lesson while the last board was still open: say who may join it now, and offer an empty one. */
export default function ResumedNotice({ audience, roomId, serverUrl, onClose }) {
    if (!audience) return null;
    const startAfresh = async () => {
        if (!window.confirm(say('要改用全新白板嗎？所有學生會離開，上次的筆跡不會保留。', 'Use a new board? Every pupil leaves and the writing on the last board is not kept.'))) return;
        try {
            const response = await fetch(`${serverUrl}/api/whiteboard/sessions/end`, {
                method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ roomId }),
            });
            if (!response.ok) throw new Error('end');
            window.location.reload();
        } catch { alert(say('未能開啟新白板，請再試一次。', 'A new board could not be opened. Please try again.')); }
    };
    return <div className={styles.resumed} role="status">
        <p>{say(`上次的白板未結束，已繼續使用，並改為讓「${audience}」加入。`, 'Your last board was still open, so it continues here. Only the classes you just chose can join.')}</p>
        <div>
            <button type="button" onClick={startAfresh}>{say('改用全新白板', 'Use a new board')}</button>
            <button type="button" onClick={onClose}>{say('知道了', 'OK')}</button>
        </div>
    </div>;
}
