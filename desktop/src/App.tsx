import type { ReactNode } from 'react';

import { AppNav, type Tab } from '@/components/AppNav';
import { Placeholder } from '@/components/Placeholder';
import { Toaster } from '@/components/ui/sonner';
import { useLocalStorage } from '@/hooks/useLocalStorage';

const TABS = [
  { id: 'coach', label: 'Coach' },
  { id: 'train', label: 'Train' },
  { id: 'plan', label: 'Plan' },
  { id: 'progress', label: 'Progress' },
  { id: 'clips', label: 'Clips' },
  { id: 'settings', label: 'Settings' },
] as const satisfies readonly Tab<string>[];

type TabId = (typeof TABS)[number]['id'];

const PAGES: Record<TabId, () => ReactNode> = {
  coach: () => <Placeholder title="Coach" />,
  train: () => <Placeholder title="Train" />,
  plan: () => <Placeholder title="Plan" />,
  progress: () => <Placeholder title="Progress" />,
  clips: () => <Placeholder title="Clips" />,
  settings: () => <Placeholder title="Settings" />,
};

export default function App() {
  const [saved, setTab] = useLocalStorage<string>('aimcoach.tab', 'coach');
  const tab: TabId = saved in PAGES ? (saved as TabId) : 'coach';
  const Page = PAGES[tab];
  return (
    <>
      <AppNav tabs={TABS} current={tab} onSelect={setTab} />
      <main className="mx-auto max-w-[1240px] px-[max(4vw,16px)] pt-[clamp(18px,3vw,36px)] pb-16">
        <Page />
      </main>
      <Toaster />
    </>
  );
}
