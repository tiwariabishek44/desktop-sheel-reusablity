/** Pointer geometry ported from the audited Browser Edition. All shell dependencies are injected. */
export function createWindowGeometry({windowStage,dock,desktop,focusWindow,syncMaximizeControl}) {
  const headerHeight=()=>desktop.querySelector('.desktop-statusbar').getBoundingClientRect().height;
function enableWindowDrag(section, titlebar, maximizeButton, appTitle) {
  let drag = null;
  titlebar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('button, .window-resize-handle')) return;
    const rect = section.getBoundingClientRect();
    const stageRect = windowStage.getBoundingClientRect();
    event.preventDefault();
    if (section.classList.contains('is-maximized')) {
      drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, maximizedRect: rect, stageRect, maximized: true };
      titlebar.setPointerCapture(event.pointerId);
      focusWindow(section.dataset.appId);
      return;
    }
    // Keep the initial centered transform until the pointer actually moves.
    // Normalizing top/left on pointerdown alone applies translateY(-50%) twice,
    // which can make the first drag jump away from the pointer.
    drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, width: rect.width, height: rect.height, stageRect, started: false };
    titlebar.setPointerCapture(event.pointerId);
    focusWindow(section.dataset.appId);
  });

  titlebar.addEventListener('pointermove', (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.started && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
    if (drag.maximized) {
      const clickRatio = Math.min(0.9, Math.max(0.1, (drag.x - drag.maximizedRect.left) / Math.max(1, drag.maximizedRect.width)));
      const titlebarOffset = Math.min(22, Math.max(8, drag.y - drag.maximizedRect.top));
      section.classList.remove('is-maximized');
      if (document.fullscreenElement === desktop) section.classList.add('is-fullscreen-resized');
      syncMaximizeControl(section, maximizeButton, appTitle);

      const restoredRect = section.getBoundingClientRect();
      const { stageRect } = drag;
      if (document.fullscreenElement === desktop) {
        section.style.width = (restoredRect.width / stageRect.width * 100) + '%';
        section.style.height = (restoredRect.height / stageRect.height * 100) + '%';
      }
      const dockRect = dock.hidden ? null : dock.getBoundingClientRect();
      const bottomLimit = dockRect ? Math.min(stageRect.bottom, dockRect.top - 12) : stageRect.bottom;
      const maxLeft = Math.max(stageRect.left, stageRect.right - 80);
      const maxTop = Math.max(stageRect.top + headerHeight(), bottomLimit - restoredRect.height);
      const left = Math.min(maxLeft, Math.max(stageRect.left, event.clientX - restoredRect.width * clickRatio));
      const top = Math.min(maxTop, Math.max(stageRect.top + headerHeight(), event.clientY - titlebarOffset));
      section.style.left = ((left - stageRect.left) / stageRect.width * 100) + '%';
      section.style.top = ((top - stageRect.top) / stageRect.height * 100) + '%';
      section.style.transform = 'none';
      section.classList.add('is-dragging');
      drag = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left, top, width: restoredRect.width, height: restoredRect.height, stageRect, started: true };
      return;
    }
    if (!drag.started) {
      const { stageRect } = drag;
      // The fullscreen CSS centers windows with !important positioning until
      // a resize hands geometry over to inline styles. Do the same handoff on
      // the first actual drag so newly opened windows can move immediately.
      if (document.fullscreenElement === desktop) {
        section.classList.add('is-fullscreen-resized');
        section.style.width = (drag.width / stageRect.width * 100) + '%';
        section.style.height = (drag.height / stageRect.height * 100) + '%';
      }
      section.style.left = ((drag.left - stageRect.left) / stageRect.width * 100) + '%';
      section.style.top = ((drag.top - stageRect.top) / stageRect.height * 100) + '%';
      section.style.transform = 'none';
      section.classList.add('is-dragging');
      drag.started = true;
    }
    const { stageRect } = drag;
    const dockRect = dock.hidden ? null : dock.getBoundingClientRect();
    const bottomLimit = dockRect ? Math.min(stageRect.bottom, dockRect.top - 12) : stageRect.bottom;
    const left = Math.min(stageRect.right - 80, Math.max(stageRect.left, drag.left + event.clientX - drag.x));
    const maxTop = Math.max(stageRect.top + headerHeight(), bottomLimit - section.getBoundingClientRect().height);
    const top = Math.min(maxTop, Math.max(stageRect.top + headerHeight(), drag.top + event.clientY - drag.y));
    section.style.left = ((left - stageRect.left) / stageRect.width * 100) + '%';
    section.style.top = ((top - stageRect.top) / stageRect.height * 100) + '%';
  });

  const endDrag = (event) => {
    if (drag?.pointerId !== event.pointerId) return;
    drag = null;
    section.classList.remove('is-dragging');
  };
  titlebar.addEventListener('pointerup', endDrag);
  titlebar.addEventListener('pointercancel', endDrag);
}

function enableWindowResize(section, handle, maximizeButton, appTitle) {
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const edge = handle.dataset.edge;
    const initial = section.getBoundingClientRect();
    const stageRect = windowStage.getBoundingClientRect();
    const dockRect = dock.hidden ? null : dock.getBoundingClientRect();
    const bottomLimit = dockRect ? Math.min(stageRect.bottom, dockRect.top - 12) : stageRect.bottom;
    const minWidth = Math.min(360, stageRect.width - 24);
    const minHeight = Math.min(260, Math.max(120, bottomLimit - stageRect.top - 35));
    section.classList.remove('is-maximized');
    if (document.fullscreenElement === desktop) section.classList.add('is-fullscreen-resized');
    syncMaximizeControl(section, maximizeButton, appTitle);
    section.style.left = ((initial.left - stageRect.left) / stageRect.width * 100) + '%';
    section.style.top = ((initial.top - stageRect.top) / stageRect.height * 100) + '%';
    section.style.width = (initial.width / stageRect.width * 100) + '%';
    section.style.height = (initial.height / stageRect.height * 100) + '%';
    section.style.transform = 'none';
    section.classList.add('is-resizing');
    handle.setPointerCapture(event.pointerId);
    focusWindow(section.dataset.appId);

    const resize = (moveEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      const dx = moveEvent.clientX - event.clientX;
      const dy = moveEvent.clientY - event.clientY;
      let left = initial.left;
      let top = initial.top;
      let right = initial.right;
      let bottom = initial.bottom;
      if (edge.includes('w')) left = Math.min(initial.right - minWidth, Math.max(stageRect.left, initial.left + dx));
      if (edge.includes('e')) right = Math.max(initial.left + minWidth, Math.min(stageRect.right, initial.right + dx));
      if (edge.includes('n')) top = Math.min(initial.bottom - minHeight, Math.max(stageRect.top + headerHeight(), initial.top + dy));
      if (edge.includes('s')) bottom = Math.max(initial.top + minHeight, Math.min(bottomLimit, initial.bottom + dy));
      section.style.left = ((left - stageRect.left) / stageRect.width * 100) + '%';
      section.style.top = ((top - stageRect.top) / stageRect.height * 100) + '%';
      section.style.width = ((right - left) / stageRect.width * 100) + '%';
      section.style.height = ((bottom - top) / stageRect.height * 100) + '%';
    };
    const finish = (finishEvent) => {
      if (finishEvent.pointerId !== event.pointerId) return;
      handle.removeEventListener('pointermove', resize);
      handle.removeEventListener('pointerup', finish);
      handle.removeEventListener('pointercancel', finish);
      section.classList.remove('is-resizing');
    };
    handle.addEventListener('pointermove', resize);
    handle.addEventListener('pointerup', finish);
    handle.addEventListener('pointercancel', finish);
  });
}
  return {enableWindowDrag,enableWindowResize};
}
