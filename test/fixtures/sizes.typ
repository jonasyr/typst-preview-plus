// Invented sample document: pages of different sizes.
#set text(font: "Libertinus Serif", size: 11pt, lang: "en")

#page(width: 100mm, height: 60mm, margin: 8mm)[
  = Card
  #lorem(20)
]
#page(width: 100mm, height: 60mm, margin: 8mm)[
  = Card
  #lorem(20)
]
#page(paper: "a4")[
  = Portrait
  #lorem(120)
]
#page(paper: "a4", flipped: true)[
  = Landscape
  #lorem(120)
]
#page(paper: "a5")[
  = Small
  #lorem(80)
]
#page(width: 100mm, height: 60mm, margin: 8mm)[
  = Card
  #lorem(20)
]
#page(paper: "a4")[
  = Portrait again
  #lorem(120)
]
#page(width: 100mm, height: 60mm, margin: 8mm)[
  = Card
  #lorem(20)
]
