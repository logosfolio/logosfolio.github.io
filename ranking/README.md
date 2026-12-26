# Library popularity order

[The ordered list](ranking.json) is a Logos calculation using a public metadata snapshot from 26 December 2026. It ranks the 200 library items for discovery. Personal star ratings are separate. Readers make no requests to the external data providers.

## What the evidence covers

[Open Library Search](https://openlibrary.org/dev/docs/api/search) supplies reading-log counts, reader ratings and edition counts for 110 selected records. [The snapshot](signals.json) maps each Logos slug to a record by title and author. An identifier such as [OL2772007W](https://openlibrary.org/works/OL2772007W) resolves at `https://openlibrary.org/works/ID`. This [example API query](https://openlibrary.org/search.json?q=key%3A%22%2Fworks%2FOL2772007W%22&fields=key,title,author_name,edition_count,readinglog_count,ratings_count,ratings_average) shows the underlying fields.

| Open Library match | Works | How the record is used |
| --- | ---: | --- |
| Individual | 74 | The title, including alternate spellings, translations and variant editions |
| Collection | 89 | A parent volume or related edition, such as Ovid’s *Metamorphoses* for *Daphne* |
| Author collection | 37 | A collection of the same author’s stories or poems as a weaker proxy. Inclusion of the specific piece in that edition is unverified. |

Edition count estimates publication reach. It does not measure copies sold. Reading-log activity includes interest in a book as well as finished readings. Catalog records sometimes divide a work among several identifiers. One reviewed record per item avoids adding potentially overlapping audiences. Of the 110 records, 52 have reader ratings. A collection rating describes that volume and cannot establish an individual poem’s star rating.

[Wikimedia pageviews](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/reference/page-views.html) supplement Open Library for 134 items. These are the 12 monthly counts for calendar 2025, summed across all access methods for user traffic, as in [The Yellow Wallpaper](https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia.org/all-access/user/The_Yellow_Wallpaper/monthly/20250101/20251231). The snapshot’s `wikipedia` field identifies the language and page. An article about a familiar tale can include multiple retellings. For example, both Cinderellas share the same article but have separate Open Library records. Pageviews measure interest in the subject and are affected by the size of the article’s language community.

Altogether, 142 selections have a title or tale-level signal. The remaining 58 use collection evidence alone. Coverage and participation differ across languages. The order is approximate, particularly for selections with sparse data.

## Calculation

- Reading-log activity, edition counts and pageviews each use `log(1 + count) / log(1 + maximum)` to reduce the effect of extreme counts. A missing log count adds no activity. For articles without twelve months of usable data, the median observed pageview count supplies a neutral baseline.
- Each record’s star average is pulled toward the rating-count-weighted mean across distinct rated records, using ten prior votes at that mean. A missing rating adds no bonus or penalty.
- The score is `35 × normalized pageviews + match weight × (25 × normalized reading logs + 20 × normalized editions + 20 × (adjusted stars − mean) / 4)`. The Open Library match weights are 1 for individual works, 0.55 for parent collections and 0.35 for author collections. These weights are editorial choices by Logos. English title then slug break ties.

## Maintenance

Run `python3 ranking/rank.py --check` in the repository root for an offline comparison. Run `python3 ranking/rank.py` to regenerate both `ranking.json` and the browser script [order.js](order.js) from the saved inputs. The site loads the script before the library to read `window.logosRanking`. The optional `--refresh` switch queries the saved Open Library IDs in small batches, checks their author and title, and retrieves the same Wikimedia year. Set `viewYear` to a different complete year before refreshing to change the traffic window. Review the resulting records and both generated files before publishing. For additional books, choose a record manually and add a mapping before rebuilding. No reader or account data is used by the script.
