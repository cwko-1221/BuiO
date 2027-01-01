/** In the phone app. It turns the phone by itself when a fight opens; the website asks the pupil to turn it first. */
export const inApp = () => document.documentElement.hasAttribute('data-app-ui');
export const upright = () => window.innerHeight > window.innerWidth;
/** The app calls them pupils in English, in every module; the website keeps its own word. */
export const pupils = (en: string) => inApp() ? en.replace(/\bstudent/g, 'pupil').replace(/\bStudent/g, 'Pupil').replace(/\bSTUDENT/g, 'PUPIL') : en;
