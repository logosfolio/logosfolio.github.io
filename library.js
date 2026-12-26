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
        "The order combines reader interest, book ratings and the number of published editions on ",
        h(
          "a",
          {
            href: "https://openlibrary.org/",
            target: "_blank",
            rel: "noopener noreferrer",
          },
          "Open Library",
        ),
        " with ",
        h(
          "a",
          {
            href: "https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html",
            target: "_blank",
            rel: "noopener noreferrer",
          },
          "Wikipedia pageviews",
        ),
        ". If a work has no separate listing, its collection or another volume by the same author counts less. Your own ratings shape Today.",
      ),
    );
  }
  return { sorted, heading };
})();
