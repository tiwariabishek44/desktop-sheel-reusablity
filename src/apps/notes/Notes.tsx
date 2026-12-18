import '../shared/demo.css';
import { useState } from 'react';
import { useAppCloseGuard } from '../../shell';
import type { AppProps } from '../../shell';

export default function Notes({ registerCloseGuard }: AppProps) {
  const [value, setValue] = useState('');
  const [saved, setSaved] = useState('');
  const [status, setStatus] = useState('Local demo — nothing is sent to a server.');
  useAppCloseGuard(registerCloseGuard,value===saved);
  return <section className="demo-app">
    <h2>Notes</h2>
    <textarea placeholder="Write a note…" aria-label="Note" value={value}
      onChange={e => { setValue(e.target.value); setStatus(e.target.value === saved ? 'No unsaved changes.' : 'Unsaved changes.'); }} />
    <button type="button" disabled={value === saved}
      onClick={() => { setSaved(value); setStatus('Kept in this window until it closes.'); }}>Keep note</button>
    <p className="demo-status" role="status">{status}</p>
  </section>;
}
