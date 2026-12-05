import '../../shared/loading.css';
import '../../shared/loading.js';
import '../../shared/i18n.js';
import '../../shared/i18n/pet.js';
import './styles/main.css';
import './styles/access.css';
import { api } from './api';
import { PetAccessGate } from './PetAccessGate';
import type { StudentApp } from './main';

const app = document.querySelector<HTMLDivElement>('#app')!;

async function boot() {
  try {
    const identity = await api.identity();
    if (identity.role === 'teacher') {
      const { TeacherApp } = await import('./main');
      await new TeacherApp(identity).start();
      return;
    }
    let student: StudentApp | undefined;
    let locked = true;
    const access = new PetAccessGate(app, identity.language || 'zh-HK', async () => {
      const { StudentApp } = await import('./main');
      if (!student) {
        student = new StudentApp(identity);
        student.setAccessLocked(locked);
      }
      await student.start();
    }, value => {
      locked = value;
      student?.setAccessLocked(value);
    });
    await access.init();
  } catch (error) {
    (window as any).BuiLoading.recover(error, undefined, app);
  }
}

void boot();
