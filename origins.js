/* Literary composition gazetteer. Locations are modern map coordinates, not
   birthplaces, plot settings, publishers' offices or historical borders.
   "documented" = work/collection linked to location by evidence;
   "approximate" = residence, chronology or regional inference;
   "unknown" = no defensible single location found.
   For collections, the note describes the author's compilation/redaction. */
(function (global) {
  "use strict";
  const places = {
    kassel:["Kassel, Germany",51.313,9.497], strasbourg:["Strasbourg / Sessenheim, France",48.68,7.88],
    weimar:["Weimar, Germany",50.98,11.33], ettersberg:["Ettersberg near Weimar, Germany",51.02,11.24],
    frankfurt:["Frankfurt am Main, Germany",50.11,8.68], jena:["Jena, Germany",50.93,11.59],
    bonn:["Bonn, Germany",50.74,7.10], berlin:["Berlin, Germany",52.52,13.40],
    prague:["Prague, Czechia",50.08,14.42], rapallo:["Rapallo, Italy",44.35,9.23],
    moscow:["Moscow, Russia",55.76,37.62], babkino:["Babkino near Istra, Russia",55.93,36.85],
    yalta:["Yalta, Crimea",44.50,34.17], simeiz:["Simeiz, Crimea",44.40,34.00], petersburg:["Saint Petersburg, Russia",59.93,30.34],
    mikhailovskoye:["Mikhailovskoye, Pskov region, Russia",57.06,28.92],
    yasnaya:["Yasnaya Polyana, Russia",54.07,37.52], philadelphia:["Philadelphia, USA",39.95,-75.16],
    newyork:["New York City, USA",40.73,-73.99], stlouis:["St Louis, USA",38.63,-90.20],
    vermont:["Naulakha, Dummerston, Vermont, USA",42.92,-72.55], london:["London, United Kingdom",51.51,-0.13],
    cannes:["Cannes, France",43.55,7.02], chicago:["Chicago, USA",41.88,-87.63],
    stasaph:["St Asaph area, Wales, United Kingdom",53.26,-3.44], cambridge:["Cambridge, Massachusetts, USA",42.37,-71.11],
    indianapolis:["Indianapolis, USA",39.77,-86.16], washington:["Washington, DC, USA",38.91,-77.04],
    grasmere:["Grasmere, United Kingdom",54.46,-3.02], farringford:["Farringford, Isle of Wight, United Kingdom",50.68,-1.52],
    stoke:["Stoke Poges, United Kingdom",51.54,-0.59], dublin:["Dublin, Ireland",53.35,-6.26],
    sanfrancisco:["San Francisco Bay Area, USA",37.77,-122.42], pasadena:["Pasadena, USA",34.15,-118.14],
    concord:["Concord, Massachusetts, USA",42.46,-71.35], paris:["Paris, France",48.86,2.35],
    etretat:["Étretat, France",49.71,0.20], montaignetower:["Château de Montaigne, France",44.88,0.03],
    madrid:["Madrid, Spain",40.42,-3.70], salmeron:["Salmerón, Guadalajara, Spain",40.55,-2.49],
    naples:["Naples, Italy",40.85,14.27], salamanca:["Salamanca, Spain",40.97,-5.66],
    rome:["Rome, Italy",41.90,12.50], florence:["Florence, Italy",43.77,11.25],
    sabine:["Rome / Sabine hills, Italy",42.06,12.75], italy:["Italian peninsula (broad region)",42.0,12.5],
    normandy:["Paris / Normandy, France (broad region)",49.22,1.30]
  };
  const E = (place, quality, note, ...sources) => ({place,quality,note,sources});
  const A = (place,note,...sources) => E(place,"approximate",note,...sources);
  const D = (place,note,...sources) => E(place,"documented",note,...sources);
  const U = (note,...sources) => E(null,"unknown",note,...sources);
  const goethe="https://lagis.hessen.de/de/personen/hessische-biografie/alle-eintraege/1199";
  const heine="https://www.goethe.de/ins/nl/de/bib/uak/per.cfm?personId=325";
  const chekhov="https://era.ed.ac.uk/server/api/core/bitstreams/0c4df840-0ca1-48ba-afed-5b99d5c7085b/content#page=84";
  const poe="https://www.nps.gov/edal/learn/historyculture/timelines-lifeandtimespoe.htm";
  const poeDates="https://www.eapoe.org/WorkS/info/chltales.htm";
  const tolstoy="https://tolstoy.ru/life/biography/text.php?ID=156";
  const kafka="https://www.franz-kafka.cz/ueber-kafka";
  const authors = {
    "de-grimm":D("kassel","The brothers collected and edited the Kinder- und Hausmärchen in Kassel. This pin locates the literary compilation, not the earlier oral tale or its setting.","https://www.kassel.de/buerger/kunst_und_kultur/brueder-grimm/weltdokumentenerbe.php"),
    "de-schiller":A("jena","Schiller was based in Jena in the 1797 ballad year; exact writing desk is not established.","https://www.friedrich-schiller-archiv.de/biografie-schiller/kurzbiografie-1790-1797/"),
    "de-heine":U("Heine studied in Bonn, Göttingen and Berlin in 1819–25. Publication dates alone do not establish the poem's writing place.",heine),
    "ru-chekhov":A("moscow","Chekhov's principal home and writing base in the 1880s was Moscow; summers were spent at country retreats nearby. The individual manuscript's location is not established.",chekhov),
    "ru-krylov":A("petersburg","Krylov lived and worked in St Petersburg from 1806, during the period these fables appeared.","https://encspb.ru/object/2804026598?dv=1000000000&lc=en"),
    "ru-tolstoy":U("Tolstoy divided his time between Moscow and Yasnaya Polyana; an individual story's manuscript date and place are needed to choose between them.",tolstoy),
    "ru-turgenev":U("Published in 1847 in Sovremennik. The editorial notes establish publication history, not an unambiguous composition location.","https://rvb.ru/turgenev/02comm/0127.htm"),
    "ru-dostoevsky":A("petersburg","Dostoevsky was working as a writer in St Petersburg before his 1849 arrest; the manuscript's exact location is not established.","https://www.britannica.com/biography/Fyodor-Dostoyevsky"),
    "ru-saltykov":A("petersburg","Saltykov returned permanently to St Petersburg in 1868 and worked on Otechestvennye zapiski when this fable appeared.","https://www.encspb.ru/object/2804026932?dv=2853872334&lc=en"),
    "en-kate-chopin":A("stlouis","Chopin returned to St Louis in the 1880s and established her writing career there; Louisiana is the setting of many stories, not necessarily their composition site.","https://www.katechopin.org/biography/"),
    "en-o-henry":A("newyork","O. Henry moved to New York in 1902 and wrote prolifically there. The exact manuscript location is not independently established.","https://ohenrymag.com/a-portrait-of-o-henry/"),
    "en-oscar-wilde":A("london","Wilde settled in London in 1879 and lived in Chelsea during the period of the 1888 fairy-tale collection; the individual tale's composition site is uncertain.","https://www.english-heritage.org.uk/visit/blue-plaques/oscar-wilde/"),
    "en-rudyard-kipling":D("vermont","Kipling wrote the Jungle Books while living at Naulakha in Vermont. The pin locates composition, not the stories’ Indian setting.","https://npgallery.nps.gov/GetAsset/3786df96-2a48-4d07-9481-4d74a098a9a8#page=8"),
    "en-lear":A("cannes","Lear wintered in Cannes from November 1867, when the poem was originally written; it appeared in a later collection.","https://clarencebicknell.com/wp-content/uploads/edward_lear_by_michael_nelson_2012.pdf#page=4"),
    "en-field":A("chicago","Field lived in Chicago and wrote for the Chicago Daily News from 1883 until his death.","https://www.illinoisauthors.org/php/getSpecificAuthor.php?uid=7933"),
    "en-hemans":A("stasaph","Hemans lived in the north Wales area during the 1820s; she moved between family homes, so this is an approximate regional placement.","https://biography.wales/pdf/s3-HEMA-DOR-1793.pdf#page=1"),
    "en-longfellow":A("cambridge","Longfellow lived in Cambridge and sketched the Brattle Street smithy in 1840, which inspired the poem; exact manuscript site is not established.","https://www.mainememory.net/record/15919"),
    "en-holmes":A("cambridge","Holmes was in the Boston/Cambridge area after graduating Harvard in 1829; he wrote this poem aged 21.","https://rpo.library.utoronto.ca/poets/holmes-oliver-wendell"),
    "en-riley":A("indianapolis","The poem first appeared in the Indianapolis Journal in 1885 as The Elf Child. Riley worked there; exact composition place is uncertain.","https://www.in.gov/history/state-historical-markers/find-a-marker/find-historical-markers-by-county/james-whitcomb-riley-home/"),
    "en-whitman":A("washington","Whitman was working in Washington in 1865 when the poem appeared; the archive records the edition history, not the precise writing site.","https://whitmanarchive.org/item/encyclopedia_entry40","https://whitmanarchive.org/biography/walt-whitman"),
    "en-wordsworth":A("grasmere","Composed in 1804 while Wordsworth lived at Dove Cottage, Grasmere. The daffodils were seen at Ullswater in 1802.","https://wordsworth.org.uk/daffodils/"),
    "en-hunt":A("london","Hunt was based in London in the 1830s when this poem was written; precise composition place is unverified.","https://www.poetryfoundation.org/poets/leigh-hunt"),
    "en-tennyson":D("farringford","Tennyson's home records that he wrote this poem at Farringford in 1854.","https://farringford.co.uk/history/tennyson/poetry-written-at-farringford"),
    "en-southey":U("Written before publication in 1802; no reliable single writing site was established. The Scottish reef is its setting, not its origin.","https://en.wikipedia.org/wiki/The_Inchcape_Rock"),
    "en-byron":A("london","The Hebrew Melodies were composed in 1814–15 while Byron was living in England and collaborating with Isaac Nathan in London. The exact location of this lyric is unverified.","https://www.sjsu.edu/faculty/douglass/music/HebrewMelodies.pdf#page=1"),
    "en-browning":U("Browning recalled writing the poem aboard a vessel off the African coast. The precise position of the ship is unknown; Ghent and Aix are fictional settings.","https://www.gutenberg.org/files/16376/16376-h/16376-h.htm"),
    "en-milton":A("london","The poem was written in the 1650s, years before the 1673 edition, when Milton lived in London; the precise date and room are uncertain.","https://www.poetryfoundation.org/poets/john-milton"),
    "en-gray":D("stoke","The Thomas Gray Archive records that the elegy was begun at Stoke Poges in 1742 and completed there on 12 June 1750.","https://thomasgray.org/texts/poems/elcc"),
    "en-swift":A("dublin","Swift was Dean of St Patrick’s Cathedral in Dublin in 1729; the pamphlet was written in this Irish period.","https://www.britannica.com/biography/Jonathan-Swift"),
    "en-bierce":A("sanfrancisco","Bierce worked in the San Francisco Bay Area for the Examiner, where the story appeared in July 1890; the exact desk is unknown.","https://sf-encyclopedia.com/entry/bierce_ambrose"),
    "en-gilman":D("pasadena","The National Library of Medicine documents composition in Pasadena in the summer of 1890, two years before publication.","https://www.nlm.nih.gov/exhibition/theliteratureofprescription/exhibition3.html"),
    "en-saki":A("london","Munro settled in London in 1908 and wrote stories there; the story's individual writing site is not documented.","https://www.encyclopedia.com/arts/encyclopedias-almanacs-transcripts-and-maps/saki"),
    "en-emerson":D("concord","The essay was written in Concord, synthesizing earlier journal entries and lectures.","https://www.encyclopedia.com/arts/encyclopedias-almanacs-transcripts-and-maps/self-reliance"),
    "fr-la-fontaine":A("paris","La Fontaine worked within Parisian literary and patronage circles; the first six books of the Fables were collected and published in 1668. These pins concern his verse adaptations, not the ancient fable origins.","https://www.ebsco.com/research-starters/history/jean-de-la-fontaine/"),
    "fr-perrault":A("paris","Perrault's literary and official career was centered on Paris, where the 1697 Contes appeared; individual tale composition and oral origins are uncertain.","https://www.chateauversailles.fr/decouvrir/histoire/grands-personnages/charles-perrault","https://catalogue.bnf.fr/ark%3A/12148/cb31084290g"),
    "fr-baudelaire":A("paris","Baudelaire lived mainly in Paris after returning in 1842. Poems in Les Fleurs du mal and the prose collection were composed over years, not necessarily in the edition year.","https://poets.org/poet/charles-baudelaire"),
    "fr-maupassant":A("normandy","Maupassant wrote extensively in Paris and stayed in Étretat during 1883–84; no reliable single composition city for this story was established. The pin denotes that broad area.","https://fr.wikisource.org/wiki/Souvenirs_sur_Guy_de_Maupassant/01"),
    "fr-anatole":A("paris","France’s literary career was centered in Paris during the period of the tale's publication; Notre-Dame is the setting, not proof of the writing site.","https://www.academie-francaise.fr/les-immortels/anatole-france"),
    "fr-balzac":D("paris","Balzac’s final text bears his own place/date annotation: Paris, January 1832.","https://fr.wikisource.org/wiki/Le_Message","https://www.maisondebalzac.paris.fr/vocabulaire/furne/notices/message.htm"),
    "fr-montaigne":D("montaignetower","Montaigne retired to his château library in 1571 to write the Essais and continued revising them until his death. The 1595 edition was posthumous.","https://www.cambridge.org/core/books/abs/genesis/an-alphabet-of-experience-montaigne/1D964AE0383E06556B6E7D8A7CA0C6A7"),
    "es-tomas-de-iriarte":A("madrid","Iriarte settled in Madrid in 1764 and worked there; his Fábulas literarias appeared in 1782. The precise writing location of each fable is unverified.","https://pares.mcu.es/ParesBusquedas20/catalogo/autoridad/156544/imprimir"),
    "es-don-juan-manuel":D("salmeron","The surviving collection’s colophon records completion at Salmerón on 12 June 1335. Individual examples may have been drafted earlier elsewhere; the pin represents completion of the collection.","https://parnaseo.uv.es/AulaMedieval/aM_es/obras/ElCondeLucanor/ensayo.html"),
    "es-argensola":U("The 1634 edition was posthumous; Argensola lived in Madrid, Naples and Zaragoza. The specific sonnet's composition date/place is not established.","https://historia-hispanica.rah.es/biografias/25662-bartolome-juan-leonardo-de-argensola"),
    "es-garcilaso":A("naples","The poet served the viceroy of Naples in 1532–36 and wrote these Italian-period poems before his death in 1536. The 1543 collection was posthumous.","https://cvc.cervantes.es/actcult/garcilaso/versos/romo.htm","https://www.lingue.unich.it/sites/st07/files/3-garcilaso_egloga_i.pdf#page=1"),
    "es-luis-de-leon":U("The poems were published posthumously in 1631. The author lived and taught in Salamanca and was imprisoned in Valladolid; the poem's specific composition location is not established.","https://www.elem.mx/autor/datos/106433"),
    "es-espronceda":A("madrid","The poem appeared in El Artista in January 1835 after Espronceda returned to Spain; Madrid is a likely literary base, not a documented manuscript location.","https://www.cervantesvirtual.com/portales/portal_nacional_argentina/obra/cancion-del-pirata-1220118/"),
    "la-virgil":A("italy","The Eclogues were composed in Italy during the 40s BCE; ancient biographies are uncertain and associate Virgil with several Italian locations. The marker is a broad regional reference, not a city of writing.","https://assets.cambridge.org/97805216/89441/excerpt/9780521689441_excerpt.pdf#page=1"),
    "la-catullus":A("rome","Catullus belonged to Rome's literary circle, but a reliable chronology of the poems is impossible to reconstruct. The Roman placement is provisional, not a finding about this manuscript.","https://www.ebsco.com/research-starters/history/catullus/"),
    "la-horace":A("sabine","Horace lived in Rome and on his Sabine estate before the first three books of Odes appeared in 23 BCE; the specific site of each ode is unknown.","https://www.exams.cambridgescp.com/sites/default/files/2024-2026_eduqas_c2_countryside_notes_horace_odes_2.15.pdf#page=2"),
    "la-ovid":A("rome","These works predate Ovid's exile in 8 CE and belong to his Augustan Roman literary career. An individual passage's writing site is not independently established.","https://academic.oup.com/reference/62365/reference-article-abstract/554640817"),
    "it-boccaccio":A("florence","The Decameron was composed after Florence's 1348 plague and completed around 1351–53; earlier drafts of some stories may predate the collection. Florence is the principal composition context.","https://www.palumboeditore.it/portals/0/demolibri/ldi_v1a.pdf#page=3")
  };
  const works = {
    "de-goethe-rose":A("strasbourg","Written during Goethe’s Strasbourg period in 1770–71; traditionally connected to Sessenheim and Friederike Brion.",goethe),
    "de-goethe-wanderer":D("ettersberg","The first Wandrers Nachtlied was sent to Charlotte von Stein dated 12 February 1776 on the slope of Ettersberg. This is not the 1780 Kickelhahn poem.","https://www.mfk.ch/fileadmin/files/01_Besuchen/04_Schulen/05_Lehrmittel/SOUNDS-OF-SILENCE_Materialien.pdf#page=13"),
    "de-goethe-erl":A("weimar","Written in 1782 for the Weimar Singspiel Die Fischerin.",goethe,"https://www.goethezeitportal.de/wissen/projektepool/goethe-schiller-co/goethe/der-erlkoenig.html"),
    "de-goethe-fisher":A("weimar","Composed in Goethe's early Weimar period (1778/79).",goethe),
    "de-goethe-thule":A("frankfurt","Written around 1774 in Goethe's Frankfurt period, before the later Faust publication.",goethe),
    "de-goethe-treasure":A("weimar","From the 1797 ballad year, when Goethe was working in Weimar and collaborating with Schiller in Jena.",goethe),
    "de-goethe-sorcerer":A("weimar","From Goethe's 1797 ballad year in Weimar/Jena.",goethe),
    "de-goethe-bride":A("weimar","From Goethe’s 1797 ballad year in Weimar/Jena; Corinth is the setting.",goethe),
    "de-goethe-prometheus":A("frankfurt","Written in the Frankfurt period around 1773–74.",goethe),
    "de-goethe-ganymede":A("frankfurt","Written around 1774 in the Frankfurt period.",goethe),
    "de-kafka-poseidon":A("prague","The manuscript dates to the first half of September 1920, after Kafka's Merano stay. Prague was his principal base; precise site uncertain.","https://www.franzkafka.de/werk/saemtliche-titel/poseidon",kafka),
    "de-kafka-give-it-up":A("prague","This fragment was composed in late 1922, when Prague was Kafka’s principal home. Exact manuscript location unconfirmed.","https://de.wikipedia.org/wiki/Gibs_auf",kafka),
    "de-nietzsche-three-metamorphoses":D("rapallo","Part I of Thus Spoke Zarathustra was composed in Rapallo in the winter of 1882–83, including this opening discourse.","https://www.gutenberg.org/files/1998/1998-h/1998-h.htm"),
    "ru-the-student":A("yalta","The scholarly Chekhov edition identifies Yalta in March 1894 as the probable composition site, based on his letters following the Crimea trip.","https://feb-web.ru/feb/chekhov/texts/sp0/sp8/sp8-413-.htm?cmd=p"),
    "ru-the-chorus-girl":A("babkino","Appeared in July 1886, when Chekhov spent the summer at Babkino, making this a likely composition area rather than a proved manuscript site.",chekhov,"https://ru.wikisource.org/wiki/Хористка_(Чехов)"),
    "ru-the-fish":A("babkino","Written in the summer of 1885 when Chekhov was staying in Babkino near Voskresensk; individual manuscript place is inferred.",chekhov),
    "ru-the-huntsman":A("babkino","Appeared in July 1885 during Chekhov's Babkino summer; likely written around that retreat.",chekhov),
    "ru-a-malefactor":A("babkino","Written during the summer of 1885, when Chekhov stayed near Voskresensk at Babkino.",chekhov),
    "ru-pushkin-the-vision":D("mikhailovskoye","The poem was composed in 1825, during Pushkin’s exile at Mikhailovskoye after meeting Anna Kern, and published in 1827.","https://www.culture.ru/institutes/35097/muzei-usadba-mikhailovskoe"),
    "ru-pushkin-a-winter-evening":D("mikhailovskoye","Composed in 1825 during Pushkin's exile at Mikhailovskoye, published in 1829.","https://www.culture.ru/institutes/35097/muzei-usadba-mikhailovskoe"),
    "ru-pushkin-i-loved-thee":U("Written in 1829, when Pushkin travelled between cities and the Caucasus; no single location is securely established.","https://www.britannica.com/biography/Aleksandr-Pushkin"),
    "ru-lermontov-to-the-clouds":D("petersburg","Dated April 1840, as Lermontov was about to leave Petersburg for the Caucasus, in the scholarly edition.","https://rvb.ru/19vek/lermontov/ss4/vol1/notes/391.html"),
    "ru-lermontov-the-sail":D("petersburg","Written in St Petersburg in 1832, with the Gulf of Finland as inspiration; publication was later.","https://www.balticsealibrary.info/texts/item/164-parus.html?tab=texts"),
    "ru-tolstoy-ilyas":D("simeiz","The critical edition dates the story to 17–18 March 1885 in Simeiz, Crimea, based on a dated manuscript and Tolstoy’s correspondence. The catalogue year is a later publication date.","https://tolstoyarchive.org/RU/%D0%A0%D0%B0%D1%81%D1%81%D0%BA%D0%B0%D0%B7%D1%8B.pdf#page=130"),
    "ru-tolstoy-a-grain-as-big-as-a-hens-egg":A("moscow","Tolstoy's chronology places work on this story early in 1886, before his April journey from Moscow to Yasnaya Polyana.",tolstoy),
    "ru-tolstoy-the-three-hermits":A("moscow","Tolstoy's chronology places work on this story early in 1886, before the April journey from Moscow to Yasnaya Polyana.",tolstoy),
    "ru-tolstoy-the-imp-and-the-crust":A("moscow","Tolstoy's chronology lists work on this story early in 1886, before his April journey to Yasnaya Polyana.",tolstoy),
    "en-the-raven":A("newyork","Poe moved from Philadelphia to New York in 1844 and the poem appeared in January 1845. Its earlier drafting has been debated; the pin denotes the likely final composition area.",poe),
    "en-annabel-lee":A("newyork","An 1891 account of Poe’s Fordham cottage identifies it as the poem’s composition site. This is a retrospective attribution; he also travelled in his final year.","https://www.eapoe.org/papers/misc1851/18910118.htm",poe),
    "en-the-telltale-heart":A("philadelphia","Poe lived in Philadelphia between 1838 and 1844, when this story appeared in January 1843.",poe,poeDates),
    "en-the-cask-of-amontillado":A("newyork","Poe lived in New York (including Fordham) in 1846, when the story appeared.",poe,poeDates),
    "en-a-dream-within-a-dream":A("newyork","The final 1849 version appeared in spring 1849, while Poe was based in New York. Earlier versions date much further back.",poe),
    "en-the-black-cat":A("philadelphia","Poe lived in Philadelphia in 1843 at the time of the story’s publication.",poe,poeDates),
    "en-the-masque-of-the-red-death":A("philadelphia","Poe lived in Philadelphia in 1842 when the story appeared.",poe,poeDates),
    "la-catullus-101":U("The poem commemorates Catullus’s brother’s grave in the Troad; whether he wrote it there or later is uncertain. A visit does not prove the composition site.","https://digital.library.unt.edu/ark%3A/67531/metadc663788/m1/23/"),
    "la-ovid-daphne":A("rome","The Metamorphoses was written before exile to Tomis in 8 CE within Augustan Rome; no individual passage’s location is documented.","https://academic.oup.com/reference/62365/reference-article-abstract/554640817"),
    "la-ovid-icarus":A("rome","The Metamorphoses was written before exile to Tomis in 8 CE within Augustan Rome; no individual passage’s location is documented.","https://academic.oup.com/reference/62365/reference-article-abstract/554640817"),
    "la-ovid-pygmalion":A("rome","The Metamorphoses was written before exile to Tomis in 8 CE within Augustan Rome; no individual passage’s location is documented.","https://academic.oup.com/reference/62365/reference-article-abstract/554640817")
  };
  function lookup(work) {
    return works[work.slug] || authors[work.authorSlug] || U("No composition research recorded.");
  }
  const api={places,authors,works,lookup};
  if(typeof module==="object" && module.exports) module.exports=api;
  else global.logosOrigins=api;
})(typeof window==="object"?window:globalThis);
