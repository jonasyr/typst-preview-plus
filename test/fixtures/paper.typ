// Invented sample document for the page tests. Uses only Typst's embedded fonts.
#set page(paper: "a4", margin: 25mm, numbering: "1")
#set text(font: "Libertinus Serif", size: 11pt, lang: "en")
#set par(justify: true)
#set heading(numbering: "1.1")

#align(center, text(20pt)[*The Slow Clocks of Harbour Nine*])

#outline()

= Arrival

#lorem(140)

The tables of the tide office are kept at #link("https://example.org/tides")[the invented tide office].

#lorem(90)

#pagebreak()

= Instruments

#lorem(60)

#figure(
  rect(width: 100%, height: 70mm, fill: rgb("#cfe3f5"), stroke: 1pt + rgb("#33658a")),
  caption: [A very plain drawing of the harbour.],
) <harbour>

#lorem(120)

#pagebreak()

= Measurements

#lorem(200)

== Morning

#lorem(150)

#pagebreak()

= Closing words

#lorem(180)
