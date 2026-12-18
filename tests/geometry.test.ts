import { describe,expect,it } from 'vitest';
import { moveRect, resizeEdges, resizeRect,relativeRect } from '../src/shell/windowGeometry';
import type { Bounds,Rect } from '../src/shell/windowGeometry';
const bounds:Bounds={left:0,top:0,width:1440,height:900,header:43,bottomLimit:805};
const rect:Rect={left:400,top:150,width:550,height:400};
describe('window geometry',()=>{
  it('clamps a dragged window to the header, visible edge and dock',()=>{
    expect(moveRect(rect,-900,-900,bounds)).toEqual({...rect,left:0,top:43});
    expect(moveRect(rect,9000,9000,bounds)).toEqual({...rect,left:1360,top:405});
  });
  it.each(resizeEdges)('resizes edge %s with minimum size and bounds',edge=>{
    const out=resizeRect(rect,edge,edge.includes('w')?55:-55,edge.includes('n')?40:-40,bounds);
    expect(out.width).toBeGreaterThanOrEqual(360);expect(out.height).toBeGreaterThanOrEqual(260);
    expect(out.left).toBeGreaterThanOrEqual(0);expect(out.top).toBeGreaterThanOrEqual(43);
    expect(out.left+out.width).toBeLessThanOrEqual(1440);expect(out.top+out.height).toBeLessThanOrEqual(805);
    expect(out).not.toEqual(rect);
  });
  it('converts absolute geometry to relative CSS coordinates',()=>{
    expect(relativeRect({left:720,top:450,width:360,height:225},bounds)).toEqual({left:50,top:50,width:25,height:25});
  });
});
