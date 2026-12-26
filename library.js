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
  return { sorted, heading };
})();
