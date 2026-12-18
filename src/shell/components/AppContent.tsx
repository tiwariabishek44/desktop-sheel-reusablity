import { Component, lazy, Suspense, useMemo, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import type { AppProps, ResolvedAppDefinition } from '../types';

class AppErrorBoundary extends Component<{children:ReactNode;title:string;retry:()=>void},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError() {return {failed:true};}
  componentDidCatch(error:Error,info:ErrorInfo){console.error('Local application failed',error,info.componentStack);}
  render(){
    return this.state.failed
      ? <div className="shell-app-error" role="alert"><p>Unable to open {this.props.title}.</p><button type="button" onClick={this.props.retry}>Try again</button></div>
      : this.props.children;
  }
}

/** Loader creation is inert; React invokes the trusted module loader only when the window mounts. */
export function AppContent({app,appProps}:{app:ResolvedAppDefinition;appProps:AppProps}) {
  const [attempt,setAttempt]=useState(0);
  const App=useMemo(()=>{
    if(app.component)return app.component;
    const load=app.load;
    return lazy(async()=>{
      const module=await load();
      if(!module||typeof module.default!=='function')throw new Error('Invalid application module: '+app.id);
      return module;
    });
    // A new lazy wrapper on explicit retry allows a rejected loader to run again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[app.component,app.load,app.id,attempt]);
  return <AppErrorBoundary key={attempt} title={app.title} retry={()=>setAttempt(n=>n+1)}>
    <Suspense fallback={<p className="shell-app-loading" role="status">Loading {app.title}…</p>}>
      <App {...appProps}/>
    </Suspense>
  </AppErrorBoundary>;
}
