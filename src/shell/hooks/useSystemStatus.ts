import { useEffect, useState } from 'react';
interface BatteryManager extends EventTarget { readonly level: number; readonly charging: boolean }
type BatteryNavigator = Navigator & { getBattery?: () => Promise<BatteryManager> };
export function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
export function useNetworkStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    update();
    return () => {window.removeEventListener('online', update);window.removeEventListener('offline', update);};
  }, []);
  return online;
}
export function useBatteryStatus() {
  const [status, setStatus] = useState<{level:number; charging:boolean} | null>(null);
  useEffect(() => {
    let disposed = false, battery: BatteryManager | null = null;
    const update = () => {
      if (!disposed && battery) setStatus({level: Math.max(0,Math.min(1,battery.level)), charging:battery.charging});
    };
    const nav = navigator as BatteryNavigator;
    if (typeof nav.getBattery === 'function') {
      void nav.getBattery().then(value => {
        if (disposed) return;
        battery = value; update();
        battery.addEventListener('chargingchange', update);
        battery.addEventListener('levelchange', update);
      }).catch(() => { /* Optional browser API. */ });
    }
    return () => {
      disposed = true;
      battery?.removeEventListener('chargingchange', update);
      battery?.removeEventListener('levelchange', update);
    };
  }, []);
  return status;
}
export const formatDate = (now: Date) => new Intl.DateTimeFormat(undefined, {weekday:'short',day:'numeric',month:'short'}).format(now);
export const formatTime = (now: Date) => new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit',hour12:true}).format(now);
