import { say } from '../utils/say';
import styles from './ConnectionNotice.module.css';

const MESSAGES = {
    connecting: say('正在連接課堂…', 'Connecting to the class…'),
    reconnecting: say('網絡暫時中斷，正在重新連線；請保留此頁面。', 'The connection was lost. Reconnecting; please keep this page open.'),
    'teacher-reconnecting': say('老師暫時斷線，正在重新連線；課堂和筆跡已保留。', 'Your teacher is reconnecting. The class and your writing are kept.'),
    unavailable: say('未能連接課堂，請確認登入狀態及課堂是否仍然開放。', 'The class could not be reached. Check that you are signed in and that it is still open.'),
};

export default function ConnectionNotice({ status }) {
    const message = MESSAGES[status];
    if (!message) return null;
    return <div className={styles.notice} role="status" aria-live="polite">
        {status !== 'unavailable' && <span className="buio-spinner" aria-hidden="true" />}{message}
    </div>;
}
