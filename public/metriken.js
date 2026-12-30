// Metriken der Bewertung. Die Seite und die Funktionen auf dem Server benutzen beide diese Datei.
// links und rechts beschriften den Regler bei 0 und bei 10.
export const METRIKEN = {
  k: { name: 'Kontrolle', feld: 'kontrolle', links: 'schwer zu bändigen', rechts: 'sehr sicher', was: 'Wie leicht du den Ball dorthin bekommst, wo du ihn haben willst.', hoch: 'Block und kurze Bälle bleiben ruhig.', tief: 'Der Belag verlangt genaue Schläge.' },
  s: { name: 'Spin', feld: 'spin', links: 'kaum Schnitt', rechts: 'extrem viel', was: 'Wie viel Drehung du dem Ball mitgeben kannst.', hoch: 'Giftige Aufschläge, und der Topspin fällt sicherer auf den Tisch.', tief: 'Weniger eigener Schnitt, dafür stört dich fremder Schnitt meist weniger.' },
  t: { name: 'Tempo', feld: 'tempo', links: 'sehr langsam', rechts: 'sehr schnell', was: 'Wie schnell der Ball vom Schläger geht.', hoch: 'Mehr Druck, auch aus der Halbdistanz. Bälle gehen aber leichter zu lang.', tief: 'Mehr Ruhe im Spiel, dafür musst du selbst mehr Kraft geben.' },
  x: { name: 'Störwirkung', feld: 'stoerung', links: 'harmlos', rechts: 'sehr unangenehm', was: 'Wie schwer deine Bälle für den Gegner zu lesen und zu spielen sind.', hoch: 'Der Gegner macht viele Fehler, die Bälle flattern oder sinken.', tief: 'Der Gegner kann sich leicht darauf einstellen.' },
  u: { name: 'Schnittumkehr', feld: 'umkehr', links: 'keine', rechts: 'sehr stark', was: 'Wie stark der Belag den Schnitt des Gegners zurückgibt.', hoch: 'Aus Topspin wird beim Block viel Unterschnitt.', tief: 'Der Ball kommt eher leer zurück.' },
  h: { name: 'Schwammhärte', feld: 'haerte', links: 'sehr weich', rechts: 'sehr hart', was: 'Wie fest sich der Schwamm anfühlt. Das ist ein Eindruck, keine Gradzahl vom Hersteller.', hoch: 'Viele Reserven bei schnellem Armzug, bei langsamem wirkt er stumpf.', tief: 'Topspin klappt auch mit wenig Armzug. Bei harten Schlägen schlägt der Belag eher durch.' },
  o: { name: 'Klebrigkeit', feld: 'klebrig', links: 'nur griffig', rechts: 'sehr klebrig', was: 'Wie stark die Oberfläche am Ball haftet.', hoch: 'Viel Schnitt bei Aufschlag und Schupf, aber fremder Schnitt wirkt auch stärker.', tief: 'Griffig statt klebrig und bei der Annahme gutmütiger.' },
  g: { name: 'Dosierbarkeit', feld: 'abstufung', links: 'immer gleich', rechts: 'sehr fein', was: 'Wie fein du das Tempo dosieren kannst.', hoch: 'Kurz ablegen und voll durchziehen geht mit demselben Belag.', tief: 'Der Belag reagiert fast immer gleich schnell.' },
  b: { name: 'Ballbogen', feld: 'bogen', links: 'flach', rechts: 'hoch', was: 'Wie hoch der Ball beim Topspin vom Schläger abfliegt.', hoch: 'Hilft gegen Unterschnitt über das Netz. Block und Konter geraten leichter zu lang.', tief: 'Flacher, direkter Ball, gut für Schuss und Konter.' },
  w: { name: 'Gewicht', feld: 'gewicht', links: 'leicht', rechts: 'schwer', was: 'Wie schwer der Belag auf dich wirkt.', hoch: 'Mehr Wucht, aber der Schläger wird kopflastiger.', tief: 'Der Schläger bleibt wendig.' },
  d: { name: 'Haltbarkeit', feld: 'haltbar', links: 'schnell hinüber', rechts: 'hält ewig', was: 'Wie lange der Belag griffig bleibt.', hoch: 'Du musst seltener wechseln.', tief: 'Er ist früher abgespielt.' },
};

export const ARTEN = { innen: 'Noppen innen', kurz: 'kurze/mittlere Noppen', lang: 'lange Noppen', anti: 'Anti' };

// Welche Metriken der Bewertungsbogen abfragt. Glatte Beläge und Material (Noppen, Anti) spielen sich zu verschieden für einen Bogen.
const BOGEN = {
  glatt: { pflicht: ['t', 's', 'k'], frei: ['h', 'o', 'g', 'b', 'w', 'd'] },
  material: { pflicht: ['t', 'k', 'x'], frei: ['u', 's', 'h', 'w', 'd'] },
};
export const bogenFuer = (art) => (art === 'innen' ? BOGEN.glatt : BOGEN.material);

// So viele Bewertungen braucht ein Belag mindestens, damit er ohne Schalter erscheint (mehr als 5).
export const GENUG = 6;
