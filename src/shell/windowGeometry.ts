export const resizeEdges = ['n','s','e','w','nw','ne','sw','se'] as const;
export type ResizeEdge = typeof resizeEdges[number];
export interface Rect { left: number; top: number; width: number; height: number }
export interface Bounds extends Rect { header: number; bottomLimit: number }
export const clamp = (n:number,min:number,max:number) => Math.max(min,Math.min(Math.max(min,max),n));

export function moveRect(rect: Rect, deltaX: number, deltaY: number, bounds: Bounds): Rect {
  return {...rect, left:clamp(rect.left+deltaX,bounds.left,bounds.left+bounds.width-80),
    top:clamp(rect.top+deltaY,bounds.top+bounds.header,bounds.bottomLimit-rect.height)};
}
export function resizeRect(rect: Rect, edge: ResizeEdge, dx: number, dy: number, bounds: Bounds, minimum?:{width:number;height:number}): Rect {
  const minWidth=Math.min(minimum?.width??360,Math.max(1,bounds.width-24));
  const minHeight=Math.min(minimum?.height??260,Math.max(120,bounds.bottomLimit-bounds.top-35));
  let left=rect.left, top=rect.top, right=rect.left+rect.width, bottom=rect.top+rect.height;
  if(edge.includes('w'))left=clamp(left+dx,bounds.left,right-minWidth);
  if(edge.includes('e'))right=Math.max(left+minWidth,Math.min(bounds.left+bounds.width,right+dx));
  if(edge.includes('n'))top=clamp(top+dy,bounds.top+bounds.header,bottom-minHeight);
  if(edge.includes('s'))bottom=Math.max(top+minHeight,Math.min(bounds.bottomLimit,bottom+dy));
  return {left,top,width:right-left,height:bottom-top};
}
export function relativeRect(rect: Rect, bounds: Bounds): Rect {
  return {left:(rect.left-bounds.left)/bounds.width*100, top:(rect.top-bounds.top)/bounds.height*100,
    width:rect.width/bounds.width*100, height:rect.height/bounds.height*100};
}
