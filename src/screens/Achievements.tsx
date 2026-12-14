import { useAmraps, useBlocks, useBody, useCardio, useMobility, useWorkouts } from '../lib/hooks';
import { achievements } from '../lib/stats';
import { TopBar, go } from '../components/ui';
import { ITrophy } from '../components/Icons';

export function Achievements() {
  const badges = achievements({
    workouts: useWorkouts() ?? [],
    amraps: useAmraps(),
    mobility: useMobility(),
    cardio: useCardio(),
    body: useBody(),
    blocksCompleted: useBlocks().filter((b) => b.endedAt).length,
  });
  return (
    <div className="fade-in">
      <TopBar title="Achievements" onBack={() => go('progress')} />
      <div className="grid3">
        {badges.map((b) => (
          <div key={b.id} className={`badge ${b.earned ? '' : 'off'}`}>
            <div className="medal"><ITrophy size={22} /></div>
            <div className="small" style={{ fontWeight: 700 }}>{b.title}</div>
            <div className="xs muted">{b.desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
