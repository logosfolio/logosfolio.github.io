// Only the library is sorted. Keep recommendations, author bibliographies
// and the order of the underlying catalog untouched.
window.logosLibrary = (() => {
  const order = window.logosRanking ?? [];
  const rank = new Map(order.map((slug, i) => [slug, i]));
  function sorted(works) {
    return [...works].sort(
      (a, b) => (rank.get(a.slug) ?? Infinity) - (rank.get(b.slug) ?? Infinity),
    );
  }
  function heading(React, count) {
    if (!rank.size) return count;
    const h = React.createElement;
    return h(
      "details",
      { className: "logos-rank" },
      h("summary", null, count, h("span", null, "By popularity")),
      h(
        "p",
        null,
        "Ranked by Open Library editions, readership and ratings, plus Wikipedia views. Related works count less when a title has no listing.",
      ),
    );
  }
  // The flag follows the catalog country. The translation badge represents
  // English regardless of the translator's nationality.
  const flags = {
    Germany: '<path fill="#171719" d="M0 0h30v11H0z"/><path fill="#dc3036" d="M0 11h30v10H0z"/><path fill="#ffce37" d="M0 21h30v13H0z"/>',
    France: '<path fill="#163e85" d="M0 0h10v34H0z"/><path fill="#e13942" d="M20 0h10v34H20z"/>',
    Italy: '<path fill="#00845c" d="M0 0h10v34H0z"/><path fill="#d32e42" d="M20 0h10v34H20z"/>',
    Ireland: '<path fill="#009765" d="M0 0h10v34H0z"/><path fill="#ff883e" d="M20 0h10v34H20z"/>',
    Russia: '<path fill="#204799" d="M0 11h30v10H0z"/><path fill="#d63638" d="M0 21h30v13H0z"/>',
    Czechoslovakia: '<path fill="#cf2839" d="M0 16h30v18H0z"/><path fill="#174682" d="M0 0l16 16L0 32z"/>',
    Spain: '<path fill="#bd142b" d="M0 0h30v34H0z"/><path fill="#ffca28" d="M0 9h30v14H0z"/><path fill="#aa192a" d="M7 14h6v4l-3 2-3-2zM7 13l-1-3 3 1 1-2 1 2 3-1-1 3z"/><path stroke="white" d="M10 14v5m-3-3h6"/>',
    "United Kingdom": '<path fill="#173877" d="M0 0h30v34H0z"/><path stroke="white" stroke-width="6" d="M0 2l30 27M30 2L0 29"/><path stroke="#cb1838" stroke-width="2" d="M0 2l30 27M30 2L0 29"/><path stroke="white" stroke-width="10" d="M15 0v34M0 15h30"/><path stroke="#cb1838" stroke-width="6" d="M15 0v34M0 15h30"/>',
    "United States": '<path stroke="#b41e3e" stroke-width="2.4" d="M0 3h30M0 7.6h30M0 12.2h30M0 16.8h30M0 21.4h30M0 26h30M0 30.6h30"/><path fill="#203967" d="M0 0h16v15.6H0z"/><path stroke="white" stroke-width="1.6" stroke-linecap="round" stroke-dasharray=".1 3.8" d="M4 5h10M6 8.4h9M4 12h10"/>',
    Rome: '<path fill="#8e152a" d="M0 0h30v34H0z"/><g fill="#ffda73"><path d="M15 10l-4-3-6 1 4 6 4 1-2 6 4-2 4 2-2-6 4-1 4-6-6-1zM13 7V5l5 1-2 2z"/><path d="M9 22h12v2H9z"/></g>',
  };

  const crests = new Map();
  function crest(country) {
    const key = country?.startsWith("Roman ") ? "Rome" : country;
    if (!flags[key]) return null;
    if (!crests.has(key)) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 34">
        <defs>
          <path id="rim" d="M2 3Q15 0 28 3V15Q28 26 15 32Q2 26 2 15Z"/>
          <clipPath id="shield"><use href="#rim"/></clipPath>
          <linearGradient id="gold" x2=".75" y2="1">
            <stop stop-color="#fff1ac"/><stop offset=".38" stop-color="#c58731"/>
            <stop offset=".68" stop-color="#ffe59a"/><stop offset="1" stop-color="#bb812a"/>
          </linearGradient>
        </defs>
        <g clip-path="url(#shield)"><rect width="30" height="34" fill="#fffdf6"/>${flags[key]}
          <path fill="#171217" opacity=".1" d="M15 0h15v34H15z"/>
        </g>
        <use href="#rim" fill="none" stroke="url(#gold)" stroke-width="2.3"/>
      </svg>`;
      crests.set(key, "data:image/svg+xml," + encodeURIComponent(svg));
    }
    return crests.get(key);
  }

  function badge(h, country, label) {
    const src = crest(country);
    return src ? h("img", {className:"work-crest", src, width:22, height:25,
      title:label, alt:label, draggable:false}) : h("span", null, label);
  }

  function editions(h, work, language) {
    return h("span", {className:"work-editions"},
      badge(h, work.country, language + " · " + work.country),
      work.translator && badge(h, "United Kingdom", "English translation"));
  }
  function status(position) {
    if (!position) return "new";
    return position.finished || position.completedOnce ? "read" : "started";
  }

  function unstarted(picks, positions) {
    const slugs = picks.slugs.filter(slug => !positions[slug]);
    const current = picks.slugs.slice(picks.index).find(slug => !positions[slug]);
    return {...picks, slugs, index: Math.max(0, slugs.indexOf(current))};
  }

  function author(h, country, name) {
    return h("span", {className:"atlas-author"}, badge(h, country, country), name);
  }

  return { sorted, heading, editions, badge, status, unstarted, author };
})();
