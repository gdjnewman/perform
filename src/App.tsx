import { Component, useEffect, useState, type ReactNode } from 'react';
import { ConfirmHost, Toasts, go, useRoute } from './components/ui';
import { IChart, IDumbbell, IHome, IMobility, IUser } from './components/Icons';
import { SettingsCtx, useSettingsLive } from './lib/hooks';
import { configureAlerts } from './lib/alerts';
import { Home } from './screens/Home';
import { Training } from './screens/Training';
import { MobilityTab, MobilitySessionScreen } from './screens/Mobility';
import { Progress } from './screens/Progress';
import { Profile } from './screens/Profile';
import { WorkoutScreen } from './screens/Workout';
import { AmrapScreen } from './screens/Amrap';
import { History, WorkoutDetail, AmrapDetail, CardioDetail, MobilityDetail } from './screens/History';
import { Zone2 } from './screens/Zone2';
import { Library, ExerciseEdit } from './screens/Library';
import { TemplateEdit, AmrapEdit, RoutineEdit, ScheduleEdit } from './screens/Editors';
import { KneeDashboard } from './screens/Knee';
import { BodyScreen } from './screens/Body';
import { BlockReport } from './screens/BlockReport';
import { Onboarding } from './screens/Onboarding';
import { Achievements } from './screens/Achievements';

const TABS = [
  { id: 'home', label: 'Home', icon: IHome },
  { id: 'training', label: 'Training', icon: IDumbbell },
  { id: 'mobility', label: 'Mobility', icon: IMobility },
  { id: 'progress', label: 'Progress', icon: IChart },
  { id: 'profile', label: 'Profile', icon: IUser },
];
const TAB_OF: Record<string, string> = {
  history: 'training', zone2: 'training', library: 'training', template: 'training', 'amrap-edit': 'training', schedule: 'training',
  routine: 'mobility', knee: 'progress', body: 'progress', report: 'progress', achievements: 'progress',
};
const FULL = new Set(['workout', 'amrap', 'mob']);

export function App({ updateSW }: { updateSW?: (reload?: boolean) => Promise<void> }) {
  const settings = useSettingsLive();
  const route = useRoute();
  const [needRefresh, setNeedRefresh] = useState(false);

  // Before setup is finished there is nothing to interrupt, so apply updates straight away.
  useEffect(() => {
    if (needRefresh && settings && !settings.onboarded) void updateSW?.(true);
  }, [needRefresh, settings, updateSW]);
  useEffect(() => {
    const f = () => setNeedRefresh(true);
    window.addEventListener('perform:update', f);
    return () => window.removeEventListener('perform:update', f);
  }, []);
  useEffect(() => {
    if (!settings) return;
    document.documentElement.dataset.theme = settings.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', settings.theme === 'dark' ? '#0a0a0a' : '#f3f4ef');
    configureAlerts({ sound: settings.sound, vibration: settings.vibration });
  }, [settings]);

  if (!settings) return <div className="app" />;
  if (!settings.onboarded) return <SettingsCtx.Provider value={settings}><Onboarding /><Toasts /><ConfirmHost /></SettingsCtx.Provider>;

  const [r0, r1, r2] = route;
  const full = FULL.has(r0);
  let screen: ReactNode;
  switch (r0) {
    case 'training': screen = <Training />; break;
    case 'mobility': screen = <MobilityTab />; break;
    case 'progress': screen = <Progress />; break;
    case 'profile': screen = <Profile />; break;
    case 'workout': screen = <WorkoutScreen id={r1} />; break;
    case 'amrap': screen = <AmrapScreen id={r1} />; break;
    case 'mob': screen = <MobilitySessionScreen id={r1} />; break;
    case 'history':
      screen = r1 === 'w' ? <WorkoutDetail id={r2} /> : r1 === 'a' ? <AmrapDetail id={r2} /> : r1 === 'c' ? <CardioDetail id={r2} /> : r1 === 'm' ? <MobilityDetail id={r2} /> : <History />;
      break;
    case 'zone2': screen = <Zone2 />; break;
    case 'library': screen = r1 ? <ExerciseEdit id={r1} /> : <Library />; break;
    case 'template': screen = <TemplateEdit id={r1} />; break;
    case 'amrap-edit': screen = <AmrapEdit id={r1} />; break;
    case 'routine': screen = <RoutineEdit id={r1} />; break;
    case 'schedule': screen = <ScheduleEdit />; break;
    case 'knee': screen = <KneeDashboard />; break;
    case 'body': screen = <BodyScreen />; break;
    case 'report': screen = <BlockReport id={r1} />; break;
    case 'achievements': screen = <Achievements />; break;
    default: screen = <Home />;
  }
  const activeTab = TAB_OF[r0] ?? r0;

  return (
    <SettingsCtx.Provider value={settings}>
      <main className={`app ${full ? 'full' : ''}`} key={route.join('/')}>
        {needRefresh && (
          <div className="card accentc row between mb8">
            <div className="small">
              <b>Update ready.</b> Your data is kept.
            </div>
            <button className="btn sm primary" onClick={() => updateSW?.(true)}>
              Reload
            </button>
          </div>
        )}
        <ErrorBoundary key={route.join('/')}>{screen}</ErrorBoundary>
      </main>
      {!full && (
        <nav className="nav" aria-label="Main">
          <div className="nav-inner">
            {TABS.map((t) => (
              <button key={t.id} className={activeTab === t.id ? 'on' : ''} onClick={() => go(t.id)} aria-current={activeTab === t.id ? 'page' : undefined}>
                <t.icon size={24} />
                {t.label}
              </button>
            ))}
          </div>
        </nav>
      )}
      <Toasts />
      <ConfirmHost />
    </SettingsCtx.Provider>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card alert mt16">
        <div className="h3">Something went wrong on this screen</div>
        <p className="small">Your saved data is safe in local storage. Go back home or reload.</p>
        <p className="xs muted wrap">{this.state.error.message}</p>
        <div className="row">
          <button className="btn" onClick={() => go('home')}>Home</button>
          <button className="btn primary" onClick={() => location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}
