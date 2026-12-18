import { useEffect, useLayoutEffect } from 'react';
import type { CloseGuard, RegisterCloseGuard } from '../types';

/** true permits closure; false asks the workspace to confirm discarding unsaved changes. */
export function useAppCloseGuard(register: RegisterCloseGuard, canClose: boolean | CloseGuard) {
  useLayoutEffect(()=>register(typeof canClose==='function'?canClose:()=>canClose),[register,canClose]);
}

/** Scope an app resource to a visible/active window. Memoize setup with useCallback. */
export function useAppVisibilityEffect(enabled:boolean,setup:()=>void|(()=>void)) {
  useEffect(()=>enabled?setup():undefined,[enabled,setup]);
}
