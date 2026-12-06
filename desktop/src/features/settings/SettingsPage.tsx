import { useEffect } from 'react';

import { ErrorNote } from '@/components/ErrorNote';
import { Panel } from '@/components/Panel';
import { ApiKeyForm } from '@/features/settings/ApiKeyForm';
import { ImportForm } from '@/features/settings/ImportForm';
import { PlayerForm } from '@/features/settings/PlayerForm';
import { RecorderForm } from '@/features/settings/RecorderForm';
import { useSettings } from '@/stores/useSettings';

export function SettingsPage() {
  const { view, error, load, save, setApiKey, importBrowser } = useSettings();
  useEffect(() => {
    load();
  }, [load]);

  if (!view) return <ErrorNote message={error} />;
  return (
    <>
      <h2 className="text-[clamp(26px,3.4vw,38px)]">Settings</h2>
      <div className="mt-4 grid items-start gap-5 min-[860px]:grid-cols-2">
        <div className="grid gap-5">
          <Panel>
            <h3 className="mb-3 text-xl">You and your clips</h3>
            <PlayerForm key={`${view.playerName}|${view.outplayedDir}|${view.ffmpeg}`} view={view} onSave={save} />
          </Panel>
          <Panel>
            <h3 className="mb-3 text-xl">Recording</h3>
            <RecorderForm key={JSON.stringify([view.clipSource, view.recorder])} source={view.clipSource} recorder={view.recorder} onSave={save} />
          </Panel>
        </div>
        <div className="grid gap-5">
          <Panel>
            <h3 className="mb-3 text-xl">AI coach</h3>
            <ApiKeyForm hasKey={view.hasApiKey} onSet={setApiKey} />
          </Panel>
          <Panel>
            <h3 className="mb-3 text-xl">Import from the browser app</h3>
            <ImportForm onImport={importBrowser} />
          </Panel>
        </div>
      </div>
    </>
  );
}
