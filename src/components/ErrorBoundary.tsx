import { Component, type ErrorInfo, type ReactNode } from 'react';

type BoundaryState={error:Error|null};
export class ErrorBoundary extends Component<{children:ReactNode},{error:Error|null}> {
  state:BoundaryState={error:null};
  static getDerivedStateFromError(error:Error):BoundaryState{return {error};}
  componentDidCatch(error:Error,info:ErrorInfo){console.error('EpiSpec UI error',error,info.componentStack);}
  render(){if(this.state.error)return <main className="fatal-error"><div><span>EPISPEC STUDIO</span><h1>Something interrupted the render.</h1><p>The saved project is safe. Reload the page to restore the studio.</p><button onClick={()=>window.location.reload()}>RELOAD STUDIO</button></div></main>;return this.props.children;}
}
