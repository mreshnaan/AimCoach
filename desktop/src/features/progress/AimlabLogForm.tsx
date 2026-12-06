// Log an Aim Lab run: task, score, date. Says when it's a new best.
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { checkRun, savedMessage } from '@/features/progress/logMessage';
import { errorText } from '@/lib/api';
import { today } from '@/lib/dates';

interface Props {
  tasks: string[];
  onAdd: (task: string, score: number, date: string) => Promise<number>;
}

export function AimlabLogForm({ tasks, onAdd }: Props) {
  const [task, setTask] = useState(tasks[0] ?? '');
  const [score, setScore] = useState('');
  const [date, setDate] = useState(today());
  const [message, setMessage] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = checkRun(task, score);
    if (problem) return setMessage(problem);
    try {
      const value = Math.round(Number(score));
      const before = await onAdd(task, value, date);
      setScore('');
      setMessage(savedMessage(task, value, before));
    } catch (err) {
      setMessage(errorText(err));
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(9.5em,1fr))] gap-3">
        <div className="grid gap-1">
          <Label htmlFor="log-task">Task</Label>
          <Select value={task} onValueChange={(v) => setTask(v as string)}>
            <SelectTrigger id="log-task" className="h-11 w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{tasks.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="log-score">Score</Label>
          <Input id="log-score" className="h-11" type="number" min={0} inputMode="numeric" value={score}
            onChange={(e) => setScore(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="log-date">Date</Label>
          <Input id="log-date" className="h-11" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <Button type="submit" size="lg" className="bg-teal hover:bg-teal/85">Add score</Button>
        <span className="text-sm text-muted-foreground" role="status">{message}</span>
      </div>
    </form>
  );
}
