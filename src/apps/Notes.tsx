import './demo.css';
import { useLayoutEffect, useState } from 'react';
import type { AppProps } from '../shell/types';

export function Notes({ registerCloseGuard }: AppProps) {
  const [value, setValue] = useState('');
  const [saved, setSaved] = useState('');
  const [status, setStatus] = useState('Local demo — nothing is sent to a server.');
  useLayoutEffect(() => registerCloseGuard(() => value === saved), [value, saved, registerCloseGuard]);
  return <section className="demo-app">
    <h2>Notes</h2>
    <textarea placeholder="Write a note…" aria-label="Note" value={value}
      onChange={e => { setValue(e.target.value); setStatus(e.target.value === saved ? 'No unsaved changes.' : 'Unsaved changes.'); }} />
    <button type="button" disabled={value === saved}
      onClick={() => { setSaved(value); setStatus('Kept in this window until it closes.'); }}>Keep note</button>
    <p className="demo-status" role="status">{status}</p>
  </section>;
}
