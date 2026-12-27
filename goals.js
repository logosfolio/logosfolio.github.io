// The journal is also used for streaks. Each day keeps its own rules so
// editing a goal cannot remove an earned laurel or change an earlier day.
window.logosGoals = (() => {
  const defaults = { words: 1000, short: true };
  const format = (n) => n.toLocaleString("en");
  const wordCount = (n) => format(n) + (n === 1 ? " word" : " words");

  function qualified(entry) {
    const goal = entry?.goal ?? defaults;
    return (
      !!entry &&
      (entry.words >= goal.words || (goal.short && entry.short.length > 0))
    );
  }

  function forPage(journal, day) {
    // In older journals a missing goal means the original 1,000-word rule.
    return journal.days[day]?.goal ?? journal.dailyGoal ?? defaults;
  }

  function changeGoal(journal, day, goal) {
    const entry = journal.days[day];
    const next = { ...journal, dailyGoal: goal };
    if (!entry) return next;
    const today = qualified(entry) ? (entry.goal ?? defaults) : goal;
    next.days = { ...journal.days, [day]: { ...entry, goal: today } };
    return next;
  }

  function newlyEarned(before, after, day) {
    return !qualified(before.days[day]) && qualified(after.days[day]);
  }

  function createProgress(React, useShelf, dates, books, LaurelIcon) {
    const { createElement: h, useState } = React;
    const Reward = createReward(React, dates, books);

    function Calendar({ entries, day, close }) {
      const dialog = React.useRef(null);
      React.useLayoutEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
      }, []);

      // ISO local dates sort chronologically. Compare adjacent dates with
      // the journal's calendar arithmetic, including across DST and new year.
      const { months, longest } = React.useMemo(() => {
        const history = Object.keys(entries)
          .filter((key) => /^\d{4}-\d{2}-\d{2}$/.test(key) && key <= day)
          .sort();
        let longest = 0,
          run = 0,
          last;
        for (const key of history) {
          if (!qualified(entries[key])) continue;
          run = last === dates.previousDay(key) ? run + 1 : 1;
          longest = Math.max(longest, run);
          last = key;
        }
        const months = [];
        const first = new Date(
          (history[0] ?? day).slice(0, 7) + "-01T12:00:00",
        );
        const cursor = new Date(day.slice(0, 7) + "-01T12:00:00");
        do {
          months.push(new Date(cursor));
          cursor.setMonth(cursor.getMonth() - 1);
        } while (cursor >= first);
        return { months, longest };
      }, [entries, day]);

      const [offset, setOffset] = useState(0);
      const index = Math.min(offset, months.length - 1);
      const month = months[index];
      const monthLabel = (date) =>
        date.toLocaleDateString("en", { month: "long", year: "numeric" });
      const title = monthLabel(month);
      const start = (month.getDay() + 6) % 7;
      const current = dates.streak(entries, day);
      const cells = Array(start).fill(null);
      const cursor = new Date(month);
      let won = 0;
      while (cursor.getMonth() === month.getMonth()) {
        const key = dates.localDay(cursor);
        const future = key > day;
        const met = !future && qualified(entries[key]);
        if (met) won++;
        const label =
          cursor.toLocaleDateString("en", { dateStyle: "long" }) +
          (future
            ? ""
            : met
              ? ", goal met"
              : key === day
                ? ", goal in progress"
                : ", goal not met") +
          (entries[key] && !future ? ", " + wordCount(entries[key].words) : "");
        cells.push(
          h(
            "time",
            {
              key,
              dateTime: key,
              className: met ? "earned" : future ? "future" : "",
              title: label,
              "aria-label": label,
              "aria-current": key === day ? "date" : undefined,
            },
            cursor.getDate(),
          ),
        );
        cursor.setDate(cursor.getDate() + 1);
      }
      const rows = [];
      for (let i = 0; i < cells.length; i += 7) {
        rows.push(
          h(
            "tr",
            { key: i },
            Array.from({ length: 7 }, (_, j) =>
              h("td", { key: j }, cells[i + j]),
            ),
          ),
        );
      }

      function stat(value, label) {
        return h(
          "div",
          null,
          h("dt", null, label),
          h(
            "dd",
            null,
            h("strong", null, format(value)),
            value === 1 ? " day" : " days",
          ),
        );
      }
      function step(delta) {
        const next = index + delta;
        return h(
          "button",
          {
            type: "button",
            "aria-label": delta === 1 ? "Previous month" : "Next month",
            disabled: !months[next],
            onClick: () => setOffset(next),
          },
          h("i", { "aria-hidden": true }),
        );
      }

      return h(
        "dialog",
        {
          className: "goal-calendar",
          ref: dialog,
          "aria-label": "Reading calendar",
          onCancel: close,
          onKeyDown: (event) => {
            event.stopPropagation();
            if (event.target.tagName === "SELECT") return;
            if (event.key === "ArrowLeft" && months[index + 1])
              setOffset(index + 1);
            if (event.key === "ArrowRight" && index > 0) setOffset(index - 1);
          },
          onClick: (event) => {
            if (event.target === event.currentTarget) close();
          },
        },
        h(
          "div",
          { className: "calendar-body" },
          h(
            "header",
            null,
            h(LaurelIcon, { size: 30, color: "#eabe71" }),
            h("h2", null, "Reading calendar"),
            h(
              "button",
              {
                "aria-label": "Close calendar",
                onClick: close,
                type: "button",
              },
              h("i", { "aria-hidden": true }),
            ),
          ),
          h(
            "dl",
            null,
            stat(current, "Current streak"),
            stat(longest, "Longest streak"),
          ),
          h(
            "div",
            { className: "calendar-month" },
            step(1),
            h(
              "div",
              null,
              h("span", { "aria-live": "polite" }, title),
              months.length > 1 &&
                h(
                  "select",
                  {
                    "aria-label": "Choose month",
                    value: index,
                    onChange: (event) => setOffset(Number(event.target.value)),
                  },
                  months.map((date, i) =>
                    h("option", { key: i, value: i }, monthLabel(date)),
                  ),
                ),
            ),
            step(-1),
          ),
          h(
            "table",
            { "aria-label": title + " daily goals" },
            h(
              "thead",
              null,
              h(
                "tr",
                null,
                ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) =>
                  h("th", { key: d, scope: "col" }, d),
                ),
              ),
            ),
            h("tbody", null, rows),
          ),
          h(
            "footer",
            null,
            h("span", null, "Goal met"),
            index === 0
              ? h("span", null, "Today")
              : h(
                  "button",
                  { type: "button", onClick: () => setOffset(0) },
                  "Back to today",
                ),
            h("small", null, won, won === 1 ? " day" : " days", " earned"),
          ),
        ),
      );
    }

    function Settings({ saved, done, update }) {
      const [value, setValue] = useState(String(saved.words));
      const [short, setShort] = useState(saved.short);
      const [notice, setNotice] = useState("");
      // Keep the form in sync when another browser tab updates the journal.
      React.useEffect(() => {
        setValue(String(saved.words));
        setShort(saved.short);
      }, [saved.words, saved.short]);
      const words = Number(value);
      const valid = /^\d{1,5}$/.test(value) && words > 0;
      const changed = words !== saved.words || short !== saved.short;
      function submit(event) {
        event.preventDefault();
        if (!valid || !changed) return;
        update((j) => changeGoal(j, dates.localDay(), { words, short }));
        setValue(String(words));
        setNotice(done ? "Saved for tomorrow." : "Goal saved.");
      }
      return h(
        "form",
        {
          className: "goal-settings",
          onSubmit: submit,
          "aria-label": "Reading settings",
        },
        h("label", { htmlFor: "daily-word-goal" }, "Daily reading goal"),
        h(
          "div",
          { className: "goal-field" },
          h("input", {
            id: "daily-word-goal",
            inputMode: "numeric",
            value,
            onChange: (e) => {
              setValue(e.target.value);
              setNotice("");
            },
            "aria-invalid": !valid,
            "aria-describedby": "goal-help",
            autoComplete: "off",
          }),
          h("span", null, "words a day"),
        ),
        h(
          "div",
          { className: "goal-options" },
          [250, 500, 1000, 2000].map((n) =>
            h(
              "button",
              {
                key: n,
                type: "button",
                "aria-pressed": words === n,
                onClick: () => {
                  setValue(String(n));
                  setNotice("");
                },
              },
              format(n),
            ),
          ),
        ),
        h(
          "label",
          { className: "goal-switch" },
          h("input", {
            type: "checkbox",
            role: "switch",
            checked: short,
            onChange: (e) => {
              setShort(e.target.checked);
              setNotice("");
            },
          }),
          "Also count finishing a work under 1,000 words",
        ),
        h(
          "p",
          { id: "goal-help", role: "status" },
          !valid
            ? "Enter a whole number from 1 to 99,999."
            : done
              ? "You earned today’s laurel. Changes start tomorrow."
              : "Changes apply to today’s reading.",
        ),
        h(
          "div",
          { className: "goal-save" },
          h(
            "button",
            { type: "submit", disabled: !valid || !changed },
            "Save goal",
          ),
          h("span", { role: "status" }, notice),
        ),
      );
    }

    return function Progress({ details, compact, settingsOnly }) {
      const { journal, day, update } = useShelf();
      const [replay, setReplay] = useState(false);
      const [calendar, setCalendar] = useState(false);
      const entry = journal.days[day];
      const words = entry?.words ?? 0;
      const saved = journal.dailyGoal ?? defaults;
      const goal = entry?.goal ?? saved;
      const days = dates.streak(journal.days, day);
      const done = qualified(entry);
      if (settingsOnly) return h(Settings, { saved, done, update, key: day });
      const summary = done ? "Daily goal met" : "Or finish a work under 1,000 words.";
      return h(
        "div",
        {
          className:
            "goal-progress" +
            (details ? " detailed" : "") +
            (compact ? " compact" : ""),
        },
        h(
          "div",
          { className: "goal-tally" },
          h(
            "button",
            {
              type: "button",
              className: "goal-history",
              "aria-label":
                "Open reading calendar, " +
                days +
                (days === 1 ? " day" : " days") +
                " in a row",
              "aria-haspopup": "dialog",
              onClick: () => setCalendar(true),
            },
            h(LaurelIcon, { size: 23, color: "#d6b57d" }),
            h("span", null, days, days === 1 ? " day" : " days", " in a row"),
          ),
          h("span", null, format(words), " / ", wordCount(goal.words)),
        ),
        h(
          "div",
          {
            className: "goal-track",
            role: "progressbar",
            "aria-label": "Daily reading goal",
            "aria-valuemin": 0,
            "aria-valuemax": goal.words,
            "aria-valuenow": done ? goal.words : words,
            "aria-valuetext": done
              ? "Daily goal met"
              : wordCount(words) + " of " + wordCount(goal.words),
          },
          h("div", {
            style: { width: (done ? 100 : (100 * words) / goal.words) + "%" },
          }),
        ),
        done ? h("button", {
          type:"button",className:"earned-goal","aria-haspopup":"dialog",
          title:"See your reward",onClick:()=>setReplay(true)
        },summary) : !compact && goal.short && h("div",null,summary),
        calendar &&
          h(Calendar, {
            entries: journal.days,
            day,
            close: () => setCalendar(false),
          }),
        replay &&
          done &&
          h(Reward, { journal, day, close: () => setReplay(false) }),
        details && h("details", null,
          h("summary", null, "Edit daily goal"),
          h(Settings, { saved, done, update, key: day }),
          h("p", null, "Turn a page or tap Finish to count it. Each passage counts once per day across both languages.")),
      );
    };
  }

  function createReward(React, dates, books) {
    const { createElement: h, useLayoutEffect, useRef } = React;
    function week(journal, day) {
      const items = [];
      for (let i = 0; i < 7; i++, day = dates.previousDay(day)) {
        const date = new Date(day + "T12:00:00");
        const met = qualified(journal.days[day]);
        items.unshift(
          h(
            "li",
            {
              key: day,
              className: met ? "won" : "",
              "aria-current": i === 0 ? "date" : undefined,
              "aria-label":
                date.toLocaleDateString("en", {
                  month: "short",
                  day: "numeric",
                }) + (met ? ", goal met" : ", goal missed"),
            },
            date.toLocaleDateString("en", { weekday: "short" }),
            h("time", { dateTime: day }, date.getDate()),
          ),
        );
      }
      return h(
        "ol",
        { className: "laurel-week", "aria-label": "Last seven days" },
        items,
      );
    }
    return function Reward({ journal, day, close }) {
      const dialog = useRef(null);
      useLayoutEffect(() => {
        const node = dialog.current;
        node.showModal();
        return () => node.close();
      }, []);
      const entry = journal.days[day];
      const target = entry.goal ?? defaults;
      const streak = dates.streak(journal.days, day);
      const title =
        entry.words < target.words &&
        entry.short.length > 0 &&
        books.loadWork(entry.short[0])?.englishTitle;
      return h(
        "dialog",
        {
          className: "laurel",
          ref: dialog,
          "aria-labelledby": "laurel-title",
          "aria-describedby": "laurel-message",
          onCancel: close,
          onKeyDown: (event) => event.stopPropagation(),
        },
        h(
          "div",
          { className: "laurel-page" },
          h(
            "div",
            { className: "laurel-crest", "aria-hidden": true },
            h("img", { src: "/laurel.svg", alt: "", width: 340, height: 232 }),
          ),
          h(
            "div",
            { className: "laurel-heading" },
            h(
              "time",
              { className: "laurel-date", dateTime: day },
              new Date(day + "T12:00:00").toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              }),
            ),
            h("h1", { id: "laurel-title" }, "Goal reached"),
            h(
              "p",
              { id: "laurel-message" },
              title
                ? h(
                    React.Fragment,
                    null,
                    "You earned today’s laurel by finishing ",
                    h("em", null, title),
                    ".",
                  )
                : "You earned today’s laurel.",
            ),
          ),
          h(
            "div",
            { className: "laurel-stats" },
            h(
              "div",
              null,
              h("strong", null, format(entry.words)),
              "Words today",
            ),
            h("div", null, h("strong", null, format(streak)), "Day streak"),
          ),
          week(journal, day),
          h("button", { type: "button", onClick: close }, "Continue"),
        ),
      );
    };
  }
  return { qualified, forPage, newlyEarned, createProgress, createReward };
})();

(() => {
  const mobile = window.matchMedia(
    "(max-width: 767px), (max-height: 500px) and (pointer: coarse)",
  );
  let host = null;
  let bar = null;
  let resizeObserver = null;
  let touch = null;
  const scrollPositions = new WeakMap();

  function showTabs() {
    host?.classList.remove("mobile-tabs-hidden");
  }

  function setDirection(direction) {
    if (!host) return;
    // Keep keyboard-focused tabs visible, while allowing taps to scroll away.
    if (direction > 0 && bar?.querySelector(":focus-visible")) return;
    host.classList.toggle("mobile-tabs-hidden", direction > 0);
  }

  function updateHeight() {
    if (host && bar && bar.offsetHeight) {
      host.style.setProperty("--mobile-tabs-height", bar.offsetHeight + "px");
    }
  }

  function markScrollViews() {
    if (!host) return;
    host.querySelectorAll("div").forEach((element) => {
      if (element.closest('dialog, [role="dialog"]')) return;
      const overflow = getComputedStyle(element).overflowY;
      if (overflow === "auto" || overflow === "scroll") {
        element.classList.add("mobile-tabs-scroll");
      }
    });
  }

  function detach() {
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (host) {
      host.classList.remove("mobile-tabs-host", "mobile-tabs-hidden");
      host.style.removeProperty("--mobile-tabs-height");
      host.querySelectorAll(".mobile-tabs-scroll").forEach((element) =>
        element.classList.remove("mobile-tabs-scroll"),
      );
    }
    bar?.classList.remove("mobile-tabs-bar");
    host = null;
    bar = null;
    touch = null;
  }

  function connect() {
    if (!mobile.matches) {
      detach();
      return;
    }
    const list = Array.from(document.querySelectorAll('[role="tablist"]')).find(
      (element) => {
        const tabs = element.querySelectorAll('[role="tab"]');
        return tabs.length >= 3 && /Atlas/.test(element.textContent) &&
          /Folio/.test(element.textContent);
      },
    );
    const nextBar = list?.parentElement;
    const nextHost = nextBar?.parentElement;
    if (!nextHost || nextHost === host && nextBar === bar) return;
    detach();
    host = nextHost;
    bar = nextBar;
    host.classList.add("mobile-tabs-host");
    bar.classList.add("mobile-tabs-bar");
    updateHeight();
    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(updateHeight);
      resizeObserver.observe(bar);
    }
    markScrollViews();
  }

  function onScroll(event) {
    const element = event.target;
    if (!host || !(element instanceof HTMLElement) || !host.contains(element)) return;
    const overflow = getComputedStyle(element).overflowY;
    if (overflow !== "auto" && overflow !== "scroll") return;
    if (element.closest('dialog, [role="dialog"]')) return;
    element.classList.add("mobile-tabs-scroll");
    const top = Math.max(0, Math.min(element.scrollTop, element.scrollHeight - element.clientHeight));
    let state = scrollPositions.get(element);
    if (!state) {
      state = { last: 0, direction: 0, travel: 0 };
      scrollPositions.set(element, state);
    }
    const delta = top - state.last;
    state.last = top;
    if (top <= 1 && delta < 0) {
      showTabs();
      state.travel = 0;
      return;
    }
    if (Math.abs(delta) < 0.5) return;
    const direction = Math.sign(delta);
    if (direction !== state.direction) {
      state.direction = direction;
      state.travel = 0;
    }
    state.travel += Math.abs(delta);
    if (state.travel >= 16) {
      setDirection(direction);
      state.travel = 0;
    }
  }

  function start() {
    connect();
    let scheduled = false;
    const observer = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        connect();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    mobile.addEventListener("change", connect);
    window.addEventListener("resize", updateHeight);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("focusin", (event) => {
      if (bar?.contains(event.target)) showTabs();
    });
    document.addEventListener("click", (event) => {
      if (bar?.contains(event.target)) {
        showTabs();
        setTimeout(markScrollViews, 150);
      }
    });
    window.addEventListener("popstate", () => {
      showTabs();
      setTimeout(markScrollViews, 150);
    });
    document.addEventListener("touchstart", (event) => {
      if (!host?.contains(event.target) || bar?.contains(event.target) ||
          event.target.closest('input, textarea, select, dialog, [role="dialog"]') ||
          event.target.closest(".mobile-tabs-scroll")) {
        touch = null;
        return;
      }
      const point = event.touches[0];
      touch = point ? { x: point.clientX, y: point.clientY } : null;
    }, { passive: true });
    document.addEventListener("touchmove", (event) => {
      if (!touch || !event.touches[0]) return;
      const point = event.touches[0];
      const dx = point.clientX - touch.x;
      const dy = point.clientY - touch.y;
      if (Math.abs(dy) < 28 || Math.abs(dy) < Math.abs(dx) * 1.3) return;
      setDirection(dy < 0 ? 1 : -1);
      touch = { x: point.clientX, y: point.clientY };
    }, { passive: true });
    const endTouch = () => { touch = null; };
    document.addEventListener("touchend", endTouch, { passive: true });
    document.addEventListener("touchcancel", endTouch, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();

// Keep navbar gestures separate from Folio's cover and the reader's pages.
(() => {
  let drag, blockedUntil = 0, wheel;
  function navbar(target) {
    const list = target.closest?.('[role="tablist"]');
    return list && /Folio/.test(list.textContent) && /Atlas/.test(list.textContent) ? list : null;
  }
  function switchTab(list, dx) {
    const tabs = [...list.querySelectorAll('[role="tab"]')];
    const index = tabs.findIndex(tab => tab.getAttribute("aria-selected") === "true");
    if (index < 0 || tabs.length !== 3) return;
    const direction = dx < 0 ? 1 : -1;
    const next = (index + direction + tabs.length) % tabs.length;
    tabs[next].click();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const bar = list.parentElement;
    const screen = [...bar.parentElement.children].find(child => child !== bar && child.clientHeight > bar.clientHeight);
    screen?.animate?.([{transform:"translateX("+direction*18+"%)",opacity:.4},{transform:"none",opacity:1}],
      {duration:290,easing:"ease-out"});
  }
  document.addEventListener("pointerdown", e => {
    const list = navbar(e.target);
    blockedUntil = 0;
    drag = list && e.isPrimary && !e.button ? {list,id:e.pointerId,x:e.clientX,y:e.clientY} : null;
  }, true);
  document.addEventListener("pointermove", e => {
    if (!drag || e.pointerId !== drag.id || drag.active) return;
    const x = Math.abs(e.clientX-drag.x), y = Math.abs(e.clientY-drag.y);
    if (Math.max(x,y)<9) return;
    if (x < y*1.3) {drag=null;return}
    drag.active = true;
    drag.list.setPointerCapture(e.pointerId);
  }, true);
  document.addEventListener("pointercancel", () => {drag=null}, true);
  document.addEventListener("pointerup", e => {
    if (!drag || e.pointerId !== drag.id) return;
    const start = drag;
    drag = null;
    if (!start.active) return;
    blockedUntil = performance.now()+400;
    const dx = e.clientX-start.x;
    if (Math.abs(dx)>=36) switchTab(start.list,dx);
  }, true);
  document.addEventListener("click", e => {
    if (e.detail && performance.now()<blockedUntil && navbar(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },true);
  document.addEventListener("click", e => {
    if (!e.detail || e.defaultPrevented ||
        !matchMedia("(min-width: 768px) and (pointer: fine) and (hover: hover)").matches ||
        !/^\/(?:atlas|folio|logos|persona)?\/?$/.test(location.pathname) ||
        e.target.closest?.("a, button, input, select, textarea, [role='button'], [role='tab'], dialog")) return;
    const list = [...document.querySelectorAll('[role="tablist"]')]
      .find(el=>/Atlas/.test(el.textContent) && /Folio/.test(el.textContent));
    const selected = list?.querySelector('[role="tab"][aria-selected="true"]');
    if (!selected) return;
    const name = selected.textContent;
    const section = /Atlas/.test(name) ? "atlas" : /Folio/.test(name) ? "folio" : "logos";
    const selector = section === "logos" ? ".persona.journal > header" : "."+section+"-banner";
    const header = document.querySelector(selector);
    const rect = header?.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const contentWidth = section === "logos" ? Math.min(740,width)-72
      : section === "folio" ? Math.min(1192,width)-72 : Math.min(1120,width-72);
    const left = rect?.width > 0 ? rect.left : (width-contentWidth)/2;
    const right = rect?.width > 0 ? rect.right : (width+contentWidth)/2;
    if (e.clientX < left) switchTab(list,45);
    else if (e.clientX > right) switchTab(list,-45);
  });
  document.addEventListener("wheel", e => {
    const list = navbar(e.target);
    if (!list || e.ctrlKey || Math.abs(e.deltaX)<=Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (!wheel || e.timeStamp-wheel.time>180) wheel={dx:0};
    wheel.time=e.timeStamp;
    wheel.dx-=e.deltaX*(e.deltaMode?16:1);
    if (!wheel.used && Math.abs(wheel.dx)>=45) {
      wheel.used=true;
      switchTab(list,Math.sign(wheel.dx)*45);
    }
  },{passive:false});
})();
