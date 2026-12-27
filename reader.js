// Web reader for the existing Metro PageTurn component. The reader owns
// pagination, progress and notes. Only commit a turn once the sheet lands.
window.createLogosReader = function createLogosReader(React, WorkCover) {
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

    useLayoutEffect(() => {
      const el = book.current;
      const source = openingBook?.slug === props.slug ? openingBook : null;
      const fallback = el.querySelector(".reader-cover");
      revealFolioPage(el, props.slug);
      return () => {
        const done = props.afterClose?.current;
        if (motion.matches || !el.animate) {
          if (done) requestAnimationFrame(done);
          return;
        }
        // A direct reader link has no source card. Close to a centered copy.
        const width = fallback.offsetWidth;
        const rect = source?.rect ?? {
          width,
          height: width * 1.43,
          left: (innerWidth - width) / 2,
          top: (innerHeight - width * 1.43) / 2,
        };
        const lid = (source?.lid ?? fallback).cloneNode(true);
        requestAnimationFrame(() => {
          if (!el.isConnected && !document.querySelector(".logos-book"))
            closeBook(lid, rect, source?.fromBack, done);
        });
      };
    }, [props.slug]);

    // The next sheet is already underneath. On a backward turn it is the
    // previous sheet that comes back over the current one, from the left.
    function draw(direction, distance) {
      const el = book.current;
      const turn = state.current;
      turn.distance = distance;
      if (
        motion.matches ||
        (direction === 1 && latest.current.page === latest.current.count - 1)
      )
        return;
      const forward = direction === 1;
      const exposed = forward ? distance : 1 - distance;
      el.dataset.turn = forward ? "next" : "previous";
      el.style.setProperty("--fold", 100 * exposed + "%");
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
      // At the end the cover closes instead of turning onto a blank sheet.
      if (direction === 1 && latest.current.page === latest.current.count - 1) {
        reset();
        if (commit && allowed(1)) latest.current.onForward();
        return;
      }
      const start = turn.distance;
      const target = commit ? 1 : 0;
      const duration = Math.max(
        125,
        (commit ? 560 : 245) * Math.sqrt(Math.abs(target - start)) -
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
        props.footer(
          page + (face === "next" ? 1 : face === "previous" ? -1 : 0),
        ),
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
      h(
        "div",
        { className: "reader-cover", inert: true },
        h(WorkCover, {
          work: props.work,
          width: Math.min(300, innerWidth * 0.65, innerHeight * 0.44),
        }),
      ),
      h("div", { className: "page-curl" }),
      page > 0 && sheet("previous", preview(page - 1)),
      page + 1 < count && sheet("next", preview(page + 1)),
      sheet("current", children),
    );
  });
};

// Folio lives inside a transformed, clipped reel. Lift the binding into a
// viewport layer before navigating so it survives the recommendation change.
let openingBook = null;
function openFolioBook(element, slug, navigate, input = {}) {
  if (openingBook) return;
  if (
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !element?.animate
  )
    return navigate();

  const rect = element.getBoundingClientRect();
  const layer = document.createElement("div");
  layer.className = "folio-opening";
  layer.ariaHidden = "true";
  input.opening = true;
  const page = document.createElement("div");
  page.className = "folio-paper";
  Object.assign(page.style, {
    left: rect.left + "px",
    top: rect.top + "px",
    width: rect.width + "px",
    height: rect.height + "px",
  });
  const lid = document.createElement("div");
  const fromBack = element.dataset?.back === "true";
  const cover = element
    .querySelector(fromBack ? ".folio-back" : '[data-testid="cloth-binding"]')
    .cloneNode(true);
  if (fromBack) {
    cover.style.transform = "none";
    lid.style.cssText = element.style.cssText;
    lid.style.containerType = "inline-size";
    cover.inert = true;
  }
  lid.append(cover);
  lid.className = "folio-lid";
  page.append(lid);
  layer.append(page);
  document.body.append(layer);
  const remove = () => {
    clearTimeout(timeout);
    layer.remove();
    input.opening = false;
    if (openingBook?.layer === layer) openingBook = null;
  };
  const timeout = setTimeout(remove, 4000);
  openingBook = { layer, slug, remove, lid, rect, fromBack };
  const zoom = animateBinding(layer, page, lid, rect, fromBack, false);
  zoom.onfinish = zoom.oncancel = () => {
    if (openingBook?.layer === layer) navigate();
  };
}

function closeBook(lid, rect, fromBack, done) {
  const layer = document.createElement("div");
  layer.className = "folio-opening closing";
  // Leave the restored tab bar outside the full-screen paper layer.
  const nav = [...document.querySelectorAll('[role="tablist"]')].find(
    (list) =>
      list.textContent.includes("Folio") && list.getBoundingClientRect().height,
  );
  if (nav) {
    const top = nav.getBoundingClientRect().top;
    if (top > innerHeight / 2 && top < innerHeight)
      layer.style.clipPath = "inset(0 0 " + (innerHeight - top) + "px)";
  }
  layer.inert = true;
  const page = document.createElement("div");
  page.className = "folio-paper";
  for (const k of ["left", "top", "width", "height"])
    page.style[k] = rect[k] + "px";
  lid.className = "folio-lid";
  page.append(lid);
  layer.append(page);
  document.body.append(layer);
  animateBinding(layer, page, lid, rect, fromBack, true);
  const fade = layer.animate([{ opacity: 1 }, { opacity: 0 }], {
    delay: 900,
    duration: 180,
    fill: "forwards",
  });
  fade.onfinish = fade.oncancel = () => {
    layer.remove();
    done?.();
  };
}

function animateBinding(layer, page, lid, rect, fromBack, closing) {
  // Mirror the hinge and rotation so the back lifts at its left edge.
  if (fromBack) lid.style.transformOrigin = "right center";
  const timing = (duration, delay, easing) => ({
    duration,
    delay: closing ? 900 - duration - delay : delay,
    direction: closing ? "reverse" : "normal",
    easing,
    fill: "both",
  });
  layer.animate(
    [{ backgroundColor: "transparent" }, { backgroundColor: "#16130f" }],
    timing(410, 0, "linear"),
  );
  lid.animate(
    [
      { transform: "rotateY(0)" },
      { transform: fromBack ? "rotateY(165deg)" : "rotateY(-165deg)" },
    ],
    timing(620, 0, "cubic-bezier(.42,0,.16,1)"),
  );
  const zoom = page.animate(
    [
      { transform: "none" },
      {
        transform:
          "translate(" +
          -rect.left +
          "px," +
          -rect.top +
          "px) scale(" +
          innerWidth / rect.width +
          "," +
          innerHeight / rect.height +
          ")",
      },
    ],
    timing(530, 370, "cubic-bezier(.56,0,.22,1)"),
  );
  return zoom;
}

function revealFolioPage(el, slug) {
  if (!openingBook || openingBook.slug !== slug) return;
  const { layer, remove } = openingBook;
  layer.animate([{ opacity: 1 }, { opacity: 0 }], {
    delay: 70,
    duration: 310,
    fill: "forwards",
  }).onfinish = remove;
  el.animate([{ transform: "scale(.96)" }, { transform: "none" }], {
    delay: 70,
    duration: 440,
    easing: "ease-out",
    fill: "backwards",
  });
}

window.createFolioBook = function (React) {
  const { createElement: h, useLayoutEffect, useState, useRef } = React;
  return function FolioBook({ work, input, open, width, children }) {
    const book = useRef(null);
    const [back, setBack] = useState(false);
    const face = useRef(false);

    const angle = useRef(0);
    function read() {
      if (input && !input.moving)
        openFolioBook(book.current, work.slug, open, input);
    }
    function turn(direction) {
      if (!input || input.moving || openingBook) return;
      if (!face.current)
        book.current.querySelector(".folio-copy").scrollTop = 0;
      angle.current += direction * 180;
      book.current.style.setProperty("--rotation", angle.current + "deg");
      face.current = !face.current;
      setBack(face.current);
    }

    useLayoutEffect(() => {
      const el = book.current;
      const cloth = el.querySelector('[data-testid="cloth-binding"]');
      el.style.setProperty("--cloth", getComputedStyle(cloth).backgroundColor);
      el.style.setProperty(
        "--foil",
        getComputedStyle(cloth.firstElementChild).borderLeftColor,
      );
      if (!input) return;
      const reel = el.closest('[data-testid="recommendation-reel"]');
      const copy = el.querySelector(".folio-copy");
      let drag;
      input.turn = turn;
      input.scrollSummary = (target) =>
        face.current &&
        target instanceof Node &&
        copy.contains(target) &&
        copy.scrollHeight > copy.clientHeight;

      function down(e) {
        if (!e.isPrimary || e.button !== 0 || input.moving) return;
        input.horizontal = false;
        input.dragged = false;
        drag = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          start: e.timeStamp,
        };
      }
      function move(e) {
        if (!drag || drag.id !== e.pointerId || input.horizontal) return;
        const dx = Math.abs(e.clientX - drag.x);
        const dy = Math.abs(e.clientY - drag.y);
        if (Math.max(dx, dy) < 8) return;
        if (dy >= dx || input.dragged) {
          drag = null;
          return;
        }
        input.horizontal = input.dragged = true;
        reel.setPointerCapture(e.pointerId);
      }
      function release(e) {
        if (!drag || drag.id !== e.pointerId) return;
        const dx = e.clientX - drag.x;
        const elapsed = e.timeStamp - drag.start;
        if (
          input.horizontal &&
          e.type === "pointerup" &&
          (Math.abs(dx) >= 48 || (Math.abs(dx) >= 23 && elapsed < 230))
        )
          turn(Math.sign(dx));
        drag = null;
        input.horizontal = false;
      }
      function key(e) {
        if (
          document.querySelector("dialog[open],[aria-modal=true]") ||
          e.defaultPrevented ||
          e.metaKey ||
          e.altKey ||
          e.ctrlKey ||
          e.target.closest(
            "input,textarea,select,dialog,[contenteditable=true]",
          )
        )
          return;
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        if (!e.repeat) turn(e.key === "ArrowLeft" ? -1 : 1);
      }
      const handlers = {
        pointerdown: down,
        pointermove: move,
        pointerup: release,
        pointercancel: release,
        lostpointercapture: (e) => {
          if (e.target === reel) release(e);
        },
      };
      for (const [name, fn] of Object.entries(handlers))
        reel.addEventListener(name, fn, true);
      document.addEventListener("keydown", key);
      return () => {
        for (const [name, fn] of Object.entries(handlers))
          reel.removeEventListener(name, fn, true);
        document.removeEventListener("keydown", key);
        input.turn = input.scrollSummary = null;
        input.horizontal = false;
      };
    }, [input, work.slug]);

    return h(
      "div",
      {
        ref: book,
        className: "folio-volume",
        "data-back": back,
        style: { width, height: width * 1.43 },
      },
      h(
        "div",
        { className: "folio-binding" },
        h(
          "button",
          {
            type: "button",
            className: "folio-front",
            "data-testid": "book-cover",
            inert: back,
            "aria-label": "Read " + work.englishTitle,
            onClick: read,
          },
          children,
        ),
        h("div", { className: "folio-edge" }),
        h("div", { className: "folio-edge spine" }),
        h(
          "div",
          {
            className: "folio-back",
            inert: !back,
            role: "button",
            tabIndex: back ? 0 : -1,
            "aria-label": "Read " + work.englishTitle,
            onClick: read,
            onKeyDown: (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                read();
              }
            },
          },
          h(
            "div",
            {
              className: "folio-copy",
              tabIndex: 0,
              lang:
                work.summaryLanguage ?? (work.language === "es" ? "es" : "en"),
            },
            work.summary,
          ),
        ),
      ),
    );
  };
};

// Lives above the tab screens so the prompt survives the reader being popped.
window.ReaderRating = function ReaderRating({ React, work, value, rate, close }) {
  const h = React.createElement;
  const ref = React.useRef(null);
  const [shareStatus, setShareStatus] = React.useState("");
  const [draft, setDraft] = React.useState(value);
  const bookUrl = "https://logosfolio.github.io/read/" + encodeURIComponent(work.slug);
  const message = "I read “" + work.englishTitle + "” and really want to recommend it to you to read!";
  async function copyMessage() {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(message + "\n" + bookUrl);
      setShareStatus("copied");
    } catch {
      setShareStatus("manual");
    }
  }
  async function shareBook() {
    // Some share targets discard text when a separate URL is supplied.
    const data = { text: message + "\n" + bookUrl };
    if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
      try {
        await navigator.share(data);
        setShareStatus("");
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    await copyMessage();
  }
  React.useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return h(
    "dialog",
    {
      ref,
      className: "reader-rating",
      "aria-labelledby": "rate-heading",
      onClose: close,
      onClick: event => {
        if (event.target !== event.currentTarget) return;
        const r = event.currentTarget.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) {
          if (draft !== value) rate(draft);
          event.currentTarget.close();
        }
      },
    },
    h("h2", { id: "rate-heading" }, "How would you rate this work?"),
    h("p", null, work.englishTitle),
    window.logosStats.stars(React, {value:draft,onChange:setDraft,label:"Rate this work"}),
    h("p", {className:"rating-hint"}, "Click outside to save · Not now discards changes"),
    h("div", { className: "reader-share" },
      h("div", { className: "share-actions" },
        h("button", { type: "button", onClick: shareBook }, "Share book"),
        h("button", { type: "button", onClick: copyMessage }, "Copy message")),
      shareStatus === "copied" && h("span", { role: "status" }, "Message and link copied."),
      shareStatus === "manual" && h("label", null, "Copy this message and link",
        h("textarea", { readOnly: true, value: message + "\n" + bookUrl,
          onFocus: event => event.target.select() }))),
    h("button", { type: "button", onClick: close }, "Not now"),
  );
};
