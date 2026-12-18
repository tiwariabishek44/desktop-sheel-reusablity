import type { ResolvedWorkspaceConfig } from '../config';
import { BrandMark } from './BrandMark';
import { formatDate, formatTime, useNetworkStatus, useBatteryStatus } from '../hooks/useSystemStatus';

export function StatusBar({ now, onHome,branding,status }: { now: Date; onHome: () => void; branding:ResolvedWorkspaceConfig['branding']; status:ResolvedWorkspaceConfig['status'] }) {
  const online = useNetworkStatus(), battery = useBatteryStatus();
  const percent = battery ? Math.round(battery.level*100) : 0;
  const batteryLabel = battery ? 'Battery '+percent+'%'+(battery.charging?', charging':'') : 'Battery status unavailable';
  return <header className="desktop-statusbar">
    <a className="statusbar-brand" href="#home" aria-label="Workspace home" onClick={e => {e.preventDefault();onHome();}}>
      <BrandMark branding={branding}/><span className="brand-primary">{branding.primary}</span>{branding.secondary&&<span className="brand-secondary">{branding.secondary}</span>}
    </a>
    <div className="statusbar-right">
      {status.network&&<span className={'statusbar-network '+(online?'is-online':'is-offline')} id="network-status"
        aria-label={'Network '+(online?'online':'offline')} title={online?'The browser reports a network connection.':'The browser reports no network connection.'}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><g className="network-online-icon"><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10.5 10.5 0 0 1 14 0m-10.5 3.5a5.5 5.5 0 0 1 7 0"/><circle cx="12" cy="19" r="1"/></g><g className="network-offline-icon"><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10.5 10.5 0 0 1 14 0"/><path d="m4 4 16 16"/></g></svg>
        <span id="network-label">{online?'Online':'Offline'}</span>
      </span>}
      {status.date&&<time id="status-date" dateTime={now.toISOString()}>{formatDate(now)}</time>}
      {status.time&&<time id="status-time" dateTime={now.toISOString()}>{formatTime(now)}</time>}
      {status.battery&&<span className={'statusbar-battery'+(battery?.charging?' is-charging':'')+(battery&&!battery.charging&&percent<=20?' is-low':'')} id="status-battery" hidden={!battery} aria-label={batteryLabel} title={batteryLabel}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6.5" width="17" height="11" rx="2"/><path d="M22 10v4"/><rect className="battery-level" x="5" y="9" width={12*(battery?.level??1)} height="6" rx="1"/></svg>
        <span id="battery-label">{battery?percent+'%':''}</span>
      </span>}
    </div>
  </header>;
}
