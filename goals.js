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
        h("h2", null, "Settings"),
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

    return function Progress({ details, compact }) {
      const { journal, day, update } = useShelf();
      const [replay, setReplay] = useState(false);
      const [calendar, setCalendar] = useState(false);
      const entry = journal.days[day];
      const words = entry?.words ?? 0;
      const saved = journal.dailyGoal ?? defaults;
      const goal = entry?.goal ?? saved;
      const days = dates.streak(journal.days, day);
      const done = qualified(entry);
      const summary = done
        ? "Daily goal met."
        : "Read " +
          wordCount(goal.words) +
          (goal.short ? " or finish a work under 1,000 words." : ".");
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
        (!compact || done) &&
          h(
            "div",
            null,
            summary,
            done &&
              h(
                "button",
                { className: "goal-replay", onClick: () => setReplay(true) },
                "View reward",
              ),
          ),
        calendar &&
          h(Calendar, {
            entries: journal.days,
            day,
            close: () => setCalendar(false),
          }),
        replay &&
          done &&
          h(Reward, { journal, day, close: () => setReplay(false) }),
        details &&
          h(
            "div",
            null,
            "Turn a page or tap Finish to count it. Each passage counts once a day, in either language.",
          ),
        details && h(Settings, { saved, done, update, key: day }),
      );
    };
  }

  function createReward(React, dates, books) {
    const { createElement: h, useLayoutEffect, useRef } = React;
    const colors = ["#ffb94d", "#ff825e", "#60d0b4", "#ffeec0"];
    const pieces = Array.from({ length: 40 }, (_, i) =>
      h("i", {
        key: i,
        style: {
          left: ((i * 37) % 100) + "%",
          background: colors[i % 4],
          "--delay": ((i * 23) % 60) / 100 + "s",
          "--flight": 1.75 + (i % 7) * 0.18 + "s",
          "--drift": ((i % 5) - 2) * 27 + "px",
          "--tilt": (i % 2 ? -1 : 1) * (280 + 43 * (i % 7)) + "deg",
        },
      }),
    );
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
            h("span", null),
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
        h("div", { className: "laurel-confetti", "aria-hidden": true }, pieces),
        h(
          "div",
          { className: "laurel-page" },
          h("img", {
            src: "/laurel.svg",
            className: "laurel-art",
            alt: "",
            width: 360,
            height: 240,
          }),
          h("div", { className: "laurel-kicker" }, "Daily reward"),
          h("h1", { id: "laurel-title" }, "Goal reached!"),
          h(
            "p",
            { id: "laurel-message" },
            title
              ? "You earned today’s laurel by finishing “" + title + "”."
              : "You earned today’s laurel by reading " +
                  wordCount(entry.words) +
                  ".",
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
