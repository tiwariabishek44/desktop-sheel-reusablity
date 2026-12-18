import { useCallback, useEffect, useState } from 'react';
import type { RefObject } from 'react';
export function useFullscreen(desktop:RefObject<HTMLElement|null>,notify:(message:string)=>void) {
  const [fullscreen,setFullscreen]=useState(false);
  const [supported,setSupported]=useState(false);
  useEffect(()=>{
    const sync=()=>{setFullscreen(document.fullscreenElement===desktop.current);setSupported(!!document.fullscreenEnabled&&typeof desktop.current?.requestFullscreen==='function');};
    sync();document.addEventListener('fullscreenchange',sync);
    return ()=>document.removeEventListener('fullscreenchange',sync);
  },[desktop]);
  const toggle=useCallback(async()=>{
    try {
      if(document.fullscreenElement===desktop.current)await document.exitFullscreen();
      else if(desktop.current?.requestFullscreen)await desktop.current.requestFullscreen();
    }catch{notify('Full screen is unavailable.');}
  },[desktop,notify]);
  return {fullscreen,supported,toggle};
}
