// The Claude API key for the AI coach. It is saved by Rust in Windows Credential Manager and never shown again.
import { useState, type FormEvent } from 'react';

import { TextField } from '@/components/TextField';
import { Button } from '@/components/ui/button';

interface Props {
  hasKey: boolean;
  onSet: (key: string) => Promise<string>;
}

export function ApiKeyForm({ hasKey, onSet }: Props) {
  const [key, setKey] = useState('');
  const [message, setMessage] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(await onSet(key));
    setKey('');
  };
  return (
    <form onSubmit={submit} className="grid gap-3">
      <TextField
        id="set-key" label="Claude API key" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)}
        placeholder={hasKey ? 'A key is saved. Paste a new one to replace it.' : 'sk-ant-…'}
        hint="Used only by the AI coach, called from this PC. Get one at console.anthropic.com. Without a key the coach still gives written advice."
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="submit" size="lg" disabled={!key.trim()}>Save key</Button>
        {hasKey && <Button type="button" size="lg" variant="outline" onClick={async () => setMessage(await onSet(''))}>Remove key</Button>}
        <span className="text-sm text-muted-foreground" role="status">{message}</span>
      </div>
    </form>
  );
}
