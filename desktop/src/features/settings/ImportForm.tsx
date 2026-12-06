// Bring over tests and Aim Lab runs from the old browser app (its exported JSON).
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export function ImportForm({ onImport }: { onImport: (json: string) => Promise<string> }) {
  const [json, setJson] = useState('');
  const [message, setMessage] = useState('');
  const readFile = async (file: File | undefined) => file && setJson(await file.text());
  return (
    <div className="grid gap-3">
      <div className="grid gap-1">
        <Label htmlFor="import-json">Browser app data</Label>
        <textarea
          id="import-json" value={json} onChange={(e) => setJson(e.target.value)} rows={4} spellCheck={false}
          placeholder="Paste the JSON, or choose the exported file below."
          className="rounded-lg border bg-transparent p-2.5 font-mono text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <input type="file" accept=".json,application/json" aria-label="Exported file" className="text-sm"
          onChange={(e) => readFile(e.target.files?.[0])} />
      </div>
      <div className="flex items-center gap-2.5">
        <Button size="lg" variant="outline" disabled={!json.trim()} onClick={async () => setMessage(await onImport(json))}>
          Import (replaces tests and logs)
        </Button>
        <span className="text-sm text-muted-foreground" role="status">{message}</span>
      </div>
    </div>
  );
}
