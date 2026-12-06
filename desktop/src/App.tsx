import type { ReactNode } from 'react';

import { AppNav, type Tab } from '@/components/AppNav';
import { Toaster } from '@/components/ui/sonner';
import { AskPage } from '@/features/ask/AskPage';
import { ClipsPage } from '@/features/clips/ClipsPage';
import { CoachPage } from '@/features/coach/CoachPage';
import { MatchesPage } from '@/features/matches/MatchesPage';
import { PlanPage } from '@/features/plan/PlanPage';
import { ProgressPage } from '@/features/progress/ProgressPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { TrainPage } from '@/features/train/TrainPage';
import { useNav, type TabId } from '@/stores/useNav';

const TABS = [
  { id: 'coach', label: 'Coach' },
  { id: 'ask', label: 'Ask coach' },
  { id: 'train', label: 'Train' },
  { id: 'plan', label: 'Plan' },
  { id: 'progress', label: 'Progress' },
  { id: 'matches', label: 'Matches' },
  { id: 'clips', label: 'Clips' },
  { id: 'settings', label: 'Settings' },
] as const satisfies readonly Tab<TabId>[];

const PAGES: Record<TabId, () => ReactNode> = {
  coach: () => <CoachPage />,
  ask: () => <AskPage />,
  train: () => <TrainPage />,
  plan: () => <PlanPage />,
  progress: () => <ProgressPage />,
  matches: () => <MatchesPage />,
  clips: () => <ClipsPage />,
  settings: () => <SettingsPage />,
};

export default function App() {
  const { tab, go } = useNav();
  const Page = PAGES[tab];
  return (
    <>
      <AppNav tabs={TABS} current={tab} onSelect={go} />
      <main className="mx-auto max-w-[1240px] px-[max(4vw,16px)] pt-[clamp(18px,3vw,36px)] pb-16">
        <Page />
      </main>
      <Toaster />
    </>
  );
}
