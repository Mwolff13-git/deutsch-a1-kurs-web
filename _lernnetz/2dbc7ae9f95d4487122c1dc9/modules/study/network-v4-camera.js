// Network V4: CSS-pixel camera. x/y are world coordinates of the viewport centre.
const DEFAULT_PADDING = 24;
const MIN_SCALE = 1e-6;
const MAX_SCALE = 8;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function checkedFrame(frame) {
  if (!frame || !Number.isFinite(frame.width) || !Number.isFinite(frame.height)
      || frame.width <= 0 || frame.height <= 0) {
    throw RangeError('Network frame must have positive finite dimensions');
  }
  return frame;
}

function checkedBounds(bounds) {
  if (!bounds || !['minX','minY','maxX','maxY'].every(key => Number.isFinite(bounds[key]))
      || bounds.maxX < bounds.minX || bounds.maxY < bounds.minY) {
    throw RangeError('Invalid network bounds');
  }
  return bounds;
}

function checkedCamera(cam) {
  if (!cam || ![cam.x, cam.y, cam.z].every(Number.isFinite) || cam.z <= 0) {
    throw RangeError('Invalid network camera');
  }
  return cam;
}

export function fitCamera(bounds, frame, padding = DEFAULT_PADDING) {
  const {minX,minY,maxX,maxY} = checkedBounds(bounds);
  const {width,height} = checkedFrame(frame);
  const inset = clamp(Number.isFinite(padding) ? padding : DEFAULT_PADDING, 0, Math.min(width,height) / 4);
  return {
    x: (minX + maxX) / 2, y: (minY + maxY) / 2,
    z: clamp(Math.min((width-2*inset)/Math.max(1,maxX-minX),
      (height-2*inset)/Math.max(1,maxY-minY)), MIN_SCALE, MAX_SCALE)
  };
}

export function toScreen(point, cam, frame) {
  checkedCamera(cam);
  const {width,height} = checkedFrame(frame);
  return {x: (point.x-cam.x)*cam.z+width/2, y: (point.y-cam.y)*cam.z+height/2};
}

export function fromScreen(point, cam, frame) {
  checkedCamera(cam);
  const {width,height} = checkedFrame(frame);
  return {x: (point.x-width/2)/cam.z+cam.x, y: (point.y-height/2)/cam.z+cam.y};
}

// Half-frame overscroll gives even the outermost node a reachable viewport centre.
// Shared by gestures, programmatic focus and stored-state restoration.
export function constrainCamera(cam, frame, bounds) {
  checkedCamera(cam);
  const {minX,minY,maxX,maxY} = checkedBounds(bounds);
  const {width,height} = checkedFrame(frame);
  const halfX = width/(2*cam.z), halfY = height/(2*cam.z);
  return {x:clamp(cam.x,minX-halfX,maxX+halfX),y:clamp(cam.y,minY-halfY,maxY+halfY),z:cam.z};
}

export function panCamera(cam, deltaPx, frame, bounds) {
  checkedCamera(cam);
  if (!deltaPx || ![deltaPx.x,deltaPx.y].every(Number.isFinite)) return cam;
  return constrainCamera({x:cam.x-deltaPx.x/cam.z,y:cam.y-deltaPx.y/cam.z,z:cam.z},frame,bounds);
}

export function changeCamera(cam, factor, before, after, frame, bounds, lens = null, minZoom = Infinity) {
  checkedCamera(cam);
  if (!Number.isFinite(factor) || factor <= 0
      || ![before?.x,before?.y,after?.x,after?.y].every(Number.isFinite)) return cam;
  const {width,height} = checkedFrame(frame);
  const sample = fromScreen(before,cam,frame);
  const world = lens ? lens.inverse(sample,cam.z) : sample;
  const min = Math.min(cam.z,fitCamera(bounds,frame).z/2,minZoom);
  const z = clamp(cam.z*factor,Math.max(MIN_SCALE,min),Math.max(MAX_SCALE,cam.z));
  const pivot = lens ? lens.forward(world,z) : world;
  // The fit/minimum zoom use the fixed world bounds. Only panning limits
  // follow a lens that grows the displayed extent, to keep outer dots reachable.
  const extent=lens?.boundsAtScale?.(bounds,z)??bounds;
  return constrainCamera({x:pivot.x-(after.x-width/2)/z,y:pivot.y-(after.y-height/2)/z,z},frame,extent);
}

export function zoomCamera(cam, factor, anchorPx, frame, bounds, lens = null) {
  return changeCamera(cam,factor,anchorPx,anchorPx,frame,bounds,lens);
}

export function focusCamera(point, cam, frame, bounds) {
  checkedCamera(cam);
  if (!point || ![point.x,point.y].every(Number.isFinite)) return cam;
  return constrainCamera({x:point.x,y:point.y,z:cam.z},frame,bounds);
}

// Points are relative to the canvas for both samples, not client/page coordinates.
export function pinchCamera(cam, before, after, frame, bounds, lens = null) {
  if (before?.length !== 2 || after?.length !== 2) return cam;
  const length = ([a,b]) => Math.hypot(a.x-b.x,a.y-b.y);
  const centre = ([a,b]) => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
  const a = length(before), b = length(after);
  if (a < 1 || b < 1) return cam;
  return changeCamera(cam,b/a,centre(before),centre(after),frame,bounds,lens);
}
