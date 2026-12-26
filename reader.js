// Web reader for the existing Metro PageTurn component. The reader owns
// pagination, progress and notes. Only commit a turn once the sheet lands.
window.createLogosReader = function createLogosReader(React) {
  const {
    createElement: h,
    forwardRef,
    useRef,
    useLayoutEffect,
    useImperativeHandle,
  } = React;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (value) => Math.max(0, Math.min(1, value));

  return forwardRef(function PageTurn(props, ref) {
    const book = useRef(null);
    const latest = useRef(props);
    const state = useRef({
      frame: 0,
      phase: "idle",
      drag: null,
      distance: 0,
      blockClick: false,
    });
    const wheel = useRef({ time: 0, total: 0, used: false });
    const { page, count, background, children, preview, resetKey, enabled } =
      props;
    useLayoutEffect(() => {
      latest.current = props;
    });

    // The next sheet is already underneath. On a backward turn it is the
    // previous sheet that comes back over the current one, from the left.
    function draw(direction, distance) {
      const el = book.current;
      const turn = state.current;
      turn.distance = distance;
      if (motion.matches) return;
      const forward = direction === 1;
      const exposed = forward ? distance : 1 - distance;
      el.dataset.turn = forward ? "next" : "previous";
      el.style.setProperty("--sheet-x", -100 * exposed + "%");
      el.style.setProperty("--base-x", 7 * (1 - exposed) + "%");
      el.style.setProperty("--lift", Math.sin(distance * Math.PI));
    }

    function reset() {
      const turn = state.current;
      cancelAnimationFrame(turn.frame);
      turn.drag = null;
      turn.distance = 0;
      turn.phase = "idle";
      if (book.current) delete book.current.dataset.turn;
    }

    useLayoutEffect(() => {
      reset();
      return reset;
    }, [resetKey, enabled]);

    function allowed(direction) {
      const current = latest.current;
      return (
        current.enabled &&
        (direction === 1 ? current.canForward : current.canBackward)
      );
    }

    function settle(direction, commit, speed = 0) {
      const turn = state.current;
      const start = turn.distance;
      const target = commit ? 1 : 0;
      const duration = Math.max(
        125,
        (commit ? 410 : 245) * Math.sqrt(Math.abs(target - start)) -
          Math.min(speed * 70, 125),
      );
      const origin = performance.now();
      turn.phase = "settling";
      function finish() {
        if (!commit || !allowed(direction)) return reset();
        // Keep the preview in place until the new scroll view mounts.
        if (direction === 1) latest.current.onForward();
        else latest.current.onBackward();
      }
      if (motion.matches || target === start) return finish();
      function animate(now) {
        const t = clamp((now - origin) / duration);
        // Ease in for button turns. A sheet already in motion follows
        // through immediately when the reader releases it.
        const eased = start ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t);
        draw(direction, start + (target - start) * eased);
        if (t < 1) turn.frame = requestAnimationFrame(animate);
        else finish();
      }
      turn.frame = requestAnimationFrame(animate);
    }

    function turnPage(direction) {
      if (state.current.phase === "idle" && allowed(direction))
        settle(direction, true);
    }
    useImperativeHandle(ref, () => ({ turn: turnPage }));

    useLayoutEffect(() => {
      const el = book.current;
      function scroll(event) {
        if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY))
          return;
        const direction = Math.sign(event.deltaX);
        if (!allowed(direction)) return;
        event.preventDefault();
        const gesture = wheel.current;
        if (
          event.timeStamp - gesture.time > 200 ||
          gesture.total * direction < 0
        ) {
          gesture.total = 0;
          gesture.used = false;
        }
        gesture.time = event.timeStamp;
        gesture.total += event.deltaX * (event.deltaMode === 1 ? 16 : 1);
        if (!gesture.used && Math.abs(gesture.total) > 60) {
          gesture.used = true;
          turnPage(direction);
        }
      }
      el.addEventListener("wheel", scroll, { passive: false });
      return () => el.removeEventListener("wheel", scroll);
    }, []);

    function down(event) {
      const turn = state.current;
      turn.blockClick = false;
      if (
        !enabled ||
        event.pointerType === "mouse" ||
        turn.phase !== "idle" ||
        !event.isPrimary
      )
        return;
      turn.drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        lastX: event.clientX,
        time: event.timeStamp,
        velocity: 0,
        width: Math.max(1, book.current.clientWidth),
        direction: 0,
      };
    }

    function move(event) {
      const turn = state.current;
      const finger = turn.drag;
      if (!finger || finger.id !== event.pointerId) return;
      const dx = finger.x - event.clientX;
      const dy = finger.y - event.clientY;
      if (!finger.direction) {
        if (Math.hypot(dx, dy) < 10) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.25) {
          turn.drag = null;
          return;
        }
        turn.blockClick = true;
        finger.direction = Math.sign(dx);
        if (!allowed(finger.direction)) {
          turn.drag = null;
          return;
        }
        turn.phase = "dragging";
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      const dt = event.timeStamp - finger.time;
      if (dt > 0) {
        const velocity =
          (finger.direction * (finger.lastX - event.clientX)) / dt;
        finger.velocity = 0.6 * velocity + 0.4 * finger.velocity;
        finger.lastX = event.clientX;
        finger.time = event.timeStamp;
      }
      draw(finger.direction, clamp((finger.direction * dx) / finger.width));
    }

    function release(event, cancelled) {
      const turn = state.current;
      const finger = turn.drag;
      if (!finger || finger.id !== event.pointerId) return;
      turn.drag = null;
      if (!finger.direction) return;
      const velocity = event.timeStamp - finger.time < 95 ? finger.velocity : 0;
      const far = turn.distance >= 0.28;
      const flick = velocity > 0.5 && turn.distance * finger.width >= 26;
      settle(
        finger.direction,
        !cancelled && velocity > -0.35 && (far || flick),
        Math.abs(velocity),
      );
    }

    function sheet(face, content) {
      const hidden = face !== "current";
      return h(
        "div",
        {
          key: face,
          className: "logos-sheet " + face,
          inert: hidden,
          "aria-hidden": hidden || undefined,
        },
        content,
      );
    }
    return h(
      "div",
      {
        ref: book,
        className: "logos-book",
        style: { "--paper": background },
        onPointerDown: down,
        onPointerMove: move,
        onPointerUp: (event) => release(event, false),
        onPointerCancel: (event) => release(event, true),
        onLostPointerCapture: (event) => {
          // On touch devices the sentence loses implicit capture when the
          // enclosing sheet takes over. That bubbling event is not a cancel.
          if (event.target === event.currentTarget) release(event, true);
        },
        onClickCapture(event) {
          if (
            event.detail &&
            (state.current.blockClick || state.current.phase !== "idle")
          ) {
            event.stopPropagation();
            event.preventDefault();
          }
        },
      },
      page > 0 && sheet("previous", preview(page - 1)),
      page + 1 < count && sheet("next", preview(page + 1)),
      sheet("current", children),
    );
  });
};
