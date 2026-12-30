// Hält das Register auf dem Stand der Zulassungsliste. Zwei Quellen:
//   DTTB: PDF zum Quartalsanfang, mit Belagart und mit Belägen ohne Nummer
//   GitHub: freier Abgleich der ITTF-Tabelle, oft neuer, aber nur Beläge mit Nummer und ohne Belagart
import { pool, sql } from './db.mts'

export type Art = 'innen' | 'kurz' | 'lang' | 'anti'
export interface Eintrag { nr: string | null; marke: string; name: string; art: Art | null }
export interface Liste { quelle: 'dttb' | 'github'; stand: string; eintraege: Eintrag[] }
export interface Bericht { quelle: string; stand: string; erfolg: boolean; neu: number; entfallen: number; meldung: string }

// Der vordere Teil der Nummer steht für die Marke.
const MARKEN: Record<string, string> = Object.fromEntries(`03=Andro;04=Armstrong;07=Avalox;08=Banco;12=Bomb;14=Butterfly;16=Champion;17=Cornilleau;19=Darker;20=Dawei;21=Donic;23=Double Fish;24=DHS;26=Dr. Neubauer;27=Friendship;28=Gambler;29=Gewo;30=Giant Dragon;31=GKI;34=Guoqiu;35=Hallmark;36=Imperial;38=Japtec;40=Joola;41=Juic;43=Killerspin;45=Kokutaku;46=Lion;48=Meteor;49=Yinhe;50=Mizuno;53=Nimatsu;54=Nittaku;55=Palio;60=Reactor;62=Sanwei;63=Schildkröt;68=Stiga;69=Sunflex;70=Sword;74=Tibhar;76=TSP;78=Winning;79=Xiom;81=Xushaofa;83=Yasaka;85=V 3 Tec;91=Neottec;94=Nexy;95=Akkadi;96=Tuttle;106=Air;107=Dunlop;108=SpinLord;110=KTL;113=Saviga;117=Victas;118=Der Materialspezialist;130=Sauer & Tröger;131=Dianchi;133=Skitt;139=Förster;140=LDTT;143=Efforter;145=Haitian;147=Inzone;150=GDS;151=The World Connect;158=Loki;163=PimplePark;164=Derwind;166=Soulspin;167=G. Yap;173=YZJ;177=Arbalest;179=Carlton;180=Metal TT;181=Proideal;186=LFI;187=Vollo;189=Decathlon Pongori;190=Tagro;193=Barna Original;195=Spinlab;198=KBS;201=Hostepoch;202=Counterstrike;203=Young Shine;204=Dynamic Sports;205=Abros;206=CNSTT;207=Pongfinity;209=Rallys;210=Pinyi;212=Blütenkirsche;214=Kettler;217=Winion;221=Yuanyixing TT;222=Spinzone;224=Otaku;225=Pro Touch;226=Maxwill;228=TTS;230=Radak;231=Super Kaiser;232=Hesheng;234=Zhuo Long;235=Tulpe;236=Xuperman;237=Dragonfly;238=Tmount KTS;239=Quanshibao;240=Commander;241=Pingpangwang;242=Unrex;243=Rizy;244=Ghenghaida;245=Imaxi;247=Jinmanguan;248=Friendship KTL;249=Kawasaki;250=Pro-Spin;251=Chonglan;252=Boli;253=Decathlon Kuikma;254=Yuanjian;256=Vista;257=KaMey;258=Aurora;259=Anta;260=Ownwin;261=Yantianming;264=Guoqiuhui;265=Takunin;266=Double Day;267=Hypatek;268=Wdir;271=Huiqiang;272=Kaseed;273=GNS;275=Chulong;279=Deslanka;282=Trustact;283=Long Diwei`.split(';').map((x) => x.split('=') as [string, string]))

// Die ITTF schreibt Namen groß. Daraus wird eine lesbare Form: Wörter mit Großbuchstaben am Anfang, Kürzel und römische Zahlen bleiben.
const FEST: Record<string, string> = { BLUEGRIP: 'BlueGrip', BLUESTAR: 'BlueStar', RAKZAX: 'Rakza X', NANOFLEX: 'nanoFLEX', NEOFLEX: 'neoFLEX', AIRTEC: 'airTEC', SPINPIPS: 'SpinPips', TECS: 'TecS', OF: 'of', THE: 'The', AND: 'and', FOR: 'for', DR: 'Dr.', KO: 'K.O.', MAGICIANBLOCK: 'MagicianBlock', THUNDERBALL2: 'ThunderBall2', PRECISIONPRO: 'PrecisionPro', XHARD: 'XHard' }
const WORT = new Set('PRO BIG MAX DEF SUN SKY RED ICE ACE FLY TOP NEW OLD ONE TWO KIN MAN JET FUN HOT WAR WIN ARC GOD FOX CAT LEO SEA NEO EVO TAO TEN ZEN AIR TAC TOR ION HAI AMP DUO TRI LAB YIN ROC WAY KID BEE RAY KEY ART RUN DAY SIX YO GO NO BY MY HASS FOG GUN LAN MAD REX YOU ERA KIM PAN TIN UP ALL MID BAI CUI FU UNO'.split(' '))
const ROEMISCH = /^(I{1,3}|IV|VI{0,3}|IX|XI{0,3})$/
const teil = (w: string) => FEST[w] ?? (!w || /\d/.test(w) || ROEMISCH.test(w) || (w.length <= 3 && !WORT.has(w)) || /[a-zäöüß]/.test(w) ? w : w[0] + w.slice(1).toLowerCase())
export function schoen(roh: string) {
  const name = roh.trim().replace(/\s+/g, ' '), jekyll = name.match(/^JEKYLL ?&? ?HYDE ([A-Z]) ?(\d\d)\.?(\d?)$/)
  if (jekyll) return `Jekyll & Hyde ${jekyll[1]}${jekyll[2]}${jekyll[3] && '.' + jekyll[3]}`
  return name.split(' ').map((w) => w.split('-').map(teil).join('-')).join(' ')
}
const genau = (marke: string, name: string) => `${marke}|${name}`.toLowerCase().replace(/\s+/g, ' ')
const grob = (marke: string, name: string) => `${marke}|${name}`.toLowerCase().normalize('NFD').replace(/[^a-z0-9|]/g, '')

// ---------- GitHub
export function ausGithub(html: string): Liste {
  const stand = html.match(/LARC_VERSION = "[^"]*?(\d{4}-\d\d-\d\d)"/)?.[1], daten = html.match(/const ENTRIES = (\[.*?\]);/s)?.[1]
  if (!stand || !daten) throw new Error('GitHub-Abgleich hat ein neues Format')
  const eintraege = (JSON.parse(daten) as { b: string; p: string; c: string }[]).map((x) => ({ nr: x.c, marke: MARKEN[x.c.split('-')[0]] ?? schoen(x.b), name: schoen(x.p), art: null }))
  return { quelle: 'github', stand, eintraege }
}

// ---------- PDF des DTTB: Marke, Name, Nummer (oder -), Noppenart, Farbe, Schwamm, Ablauf, OX. Eine Zeile je Farbe, Kopf nur auf Seite 1.
interface Wort { t: string; x: number; y: number; b: number }
const ARTEN: Record<string, Art> = { In: 'innen', Out: 'kurz', Long: 'lang', Anti: 'anti' }
const NUMMER = /^\d{2,3}-\d{3}$/
const MONATE = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const mitte = (z: number[]) => z.sort((a, b) => a - b)[z.length >> 1]
const verbinde = (z: Wort[]) => z.reduce((s, w, i) => s + (i && w.x - (z[i - 1].x + z[i - 1].b) > 1 ? ' ' : '') + w.t, '').replace(/\s+/g, ' ').trim()

export async function ausPdf(daten: Uint8Array): Promise<Liste> {
  const { getDocumentProxy } = await import('unpdf')
  const pdf = await getDocumentProxy(daten), zeilen: Wort[][] = []
  let kopf = ''
  for (let s = 1; s <= pdf.numPages; s++) {
    const { items } = await (await pdf.getPage(s)).getTextContent()
    const worte = items.flatMap((i) => ('str' in i && i.str.trim() ? [{ t: i.str, x: i.transform[4], y: i.transform[5], b: i.width } as Wort] : [])).sort((a, b) => b.y - a.y || a.x - b.x)
    if (s === 1) kopf = worte.map((w) => w.t).join(' ')
    let z: Wort[] = []
    for (const w of worte) {
      if (z.length && z[0].y - w.y > 3) { zeilen.push(z); z = [] }
      z.push(w)
    }
    if (z.length) zeilen.push(z)
  }
  const datum = kopf.match(/(\d\d) ?- ?([A-Z][a-z]{2}) ?- ?(20\d\d)/), monat = datum ? MONATE.indexOf(datum[2]) + 1 : 0
  if (!datum || !monat) throw new Error('Datum im PDF nicht gefunden')
  // Wo die Spalten beginnen, ergibt sich aus den Zellen selbst.
  const alle = zeilen.flat(), nummern = alle.filter((w) => NUMMER.test(w.t.trim())).map((w) => w.x)
  if (nummern.length < 1000) throw new Error(`Im PDF nur ${nummern.length} Nummern gefunden`)
  const xNr = mitte(nummern), xArt = mitte(alle.filter((w) => w.x > xNr + 10 && ARTEN[w.t.trim()]).map((w) => w.x)), xMarke = Math.min(...alle.map((w) => w.x))
  const zaehler = new Map<number, number>()
  for (const w of alle) if (w.x > xMarke + 15 && w.x < xNr - 15) zaehler.set(Math.round(w.x), (zaehler.get(Math.round(w.x)) ?? 0) + 1)
  const xName = [...zaehler].sort((a, b) => b[1] - a[1])[0][0]
  const aus = new Map<string, Eintrag>()
  let unklar = 0
  for (const z of zeilen) {
    z.sort((a, b) => a.x - b.x)
    const spalte = (von: number, bis: number) => verbinde(z.filter((w) => w.x >= von - 4 && w.x < bis - 4))
    const art = ARTEN[spalte(xArt, xArt + 14)]
    if (!art) continue
    const marke = spalte(xMarke, xName), name = spalte(xName, xNr), nr = spalte(xNr, xArt)
    if (!marke || !name || !(NUMMER.test(nr) || /^-?$/.test(nr))) { unklar++; continue }
    aus.set(`${marke}|${name}|${nr}`, { nr: NUMMER.test(nr) ? nr : null, marke, name, art })
  }
  if (unklar > 20) throw new Error(`${unklar} Zeilen im PDF nicht lesbar`)
  return { quelle: 'dttb', stand: `${datum[3]}-${String(monat).padStart(2, '0')}-${datum[1]}`, eintraege: einheitlich([...aus.values()]) }
}

// Das PDF nennt manche Marke anders als das Register (etwa mit Zusatz). Belege dafür liefern die Beläge mit Nummer.
function einheitlich(liste: Eintrag[]): Eintrag[] {
  const heisst = new Map<string, string>()
  for (const e of liste) { const m = e.nr && MARKEN[e.nr.split('-')[0]]; if (m) heisst.set(e.marke, m) }
  return liste.map((e) => ({ ...e, marke: heisst.get(e.marke) ?? e.marke }))
}

// ---------- Einspielen
interface Bestand { id: number; marke: string; name: string; art: Art; vorl: boolean; nr: string[]; zugelassen: boolean; gesehen: string }
interface Gruppe { marke: string; name: string; art: Art | null; nr: string[] }
// Weicht eine Liste stärker ab, stimmt eher mit der Quelle etwas nicht als mit den Belägen.
const GRENZE = { nummern: 1200, bekannt: 0.85, aenderungen: 300 }

export async function einspielen(liste: Liste): Promise<Bericht> {
  const amtlich = liste.quelle === 'dttb' // nennt Schreibweise und Belagart, GitHub kennt nur Großbuchstaben und Nummern
  const bestand = (await sql`select id, marke, name, art, art_vorlaeufig as vorl, to_json(nr)::text as nr, zugelassen, gesehen::text as gesehen from belaege order by id`).map((z) => ({ ...z, nr: JSON.parse(z.nr) })) as Bestand[]
  const neueste = bestand.reduce((m, b) => (b.gesehen > m ? b.gesehen : m), '')
  const nachNr = new Map(bestand.flatMap((b) => b.nr.map((n) => [n, b] as const)))
  const nachName = new Map(bestand.map((b) => [genau(b.marke, b.name), b])), nachGrob = new Map(bestand.map((b) => [grob(b.marke, b.name), b]))

  // Gleiche Marke und gleicher Name sind ein Belag, auch wenn er zwei Nummern hat.
  const gruppen = new Map<string, Gruppe>()
  for (const e of liste.eintraege) {
    const b = !amtlich && e.nr ? nachNr.get(e.nr) : null, k = b ? '#' + b.id : genau(e.marke, e.name)
    const g = gruppen.get(k) ?? { marke: b?.marke ?? e.marke, name: b?.name ?? e.name, art: e.art, nr: [] }
    if (e.nr && !g.nr.includes(e.nr)) g.nr.push(e.nr)
    gruppen.set(k, g)
  }
  // Zuordnen: erst gleicher Name, dann gleiche Nummer, zuletzt ähnliche Schreibweise. Jeder Belag wird nur einmal vergeben.
  const passt = new Map<Gruppe, Bestand>(), vergeben = new Set<number>(), offen = new Set(gruppen.values())
  const suche = (f: (g: Gruppe) => Bestand | undefined) => { for (const g of offen) { const b = f(g); if (b && !vergeben.has(b.id)) { passt.set(g, b); vergeben.add(b.id); offen.delete(g) } } }
  suche((g) => nachName.get(genau(g.marke, g.name)))
  suche((g) => g.nr.map((n) => nachNr.get(n)).find((b) => b && !vergeben.has(b.id)))
  suche((g) => nachGrob.get(grob(g.marke, g.name)))

  const inListe = new Set(liste.eintraege.flatMap((e) => e.nr ?? []))
  // Eine Nummer, die einer neueren Liste schon fehlt, kommt mit einer älteren nicht zurück.
  const neu = [...offen].filter((g) => liste.stand >= neueste || !g.nr.length).map((g) => ({ marke: g.marke, name: g.name, art: g.art ?? 'innen', vorl: !g.art, nr: g.nr.sort() }))
  const da = [...passt].map(([g, b]) => ({
    id: b.id, marke: b.marke, name: amtlich ? g.name : b.name,
    art: g.art && (b.vorl || amtlich) ? g.art : b.art, vorl: b.vorl && !g.art,
    nr: [...new Set([...g.nr, ...b.nr.filter((n) => !inListe.has(n) && (!amtlich || b.gesehen > liste.stand))])].sort(),
  }))
  // Weg ist nur, was diese Liste enthalten müsste und keine neuere schon bestätigt hat.
  const weg = bestand.filter((b) => b.zugelassen && !vergeben.has(b.id) && b.gesehen < liste.stand && (amtlich || b.nr.length))

  const mitNr = bestand.filter((b) => b.nr.length && b.zugelassen), bekannt = mitNr.filter((b) => vergeben.has(b.id)).length / Math.max(1, mitNr.length)
  const einwand = inListe.size < GRENZE.nummern ? `nur ${inListe.size} Nummern gelesen` : bekannt < GRENZE.bekannt ? `nur ${Math.round(bekannt * 100)} % der bekannten Beläge gefunden` : neu.length > GRENZE.aenderungen ? `${neu.length} neue Beläge auf einmal` : weg.length > GRENZE.aenderungen ? `${weg.length} Beläge weniger` : ''
  if (einwand) return melde({ quelle: liste.quelle, stand: liste.stand, erfolg: false, neu: 0, entfallen: 0, meldung: `Nichts geändert: ${einwand}` })

  const alt = new Map(bestand.map((b) => [b.id, b])), umbenannt = da.filter((d) => d.name !== alt.get(d.id)!.name)
  const bericht: Bericht = { quelle: liste.quelle, stand: liste.stand, erfolg: true, neu: neu.length, entfallen: weg.length, meldung: [...neu.map((n) => `+ ${n.marke} ${n.name}`), ...weg.map((b) => `- ${b.marke} ${b.name}`), ...umbenannt.map((d) => `~ ${d.marke} ${alt.get(d.id)!.name} -> ${d.name}`)].join('\n').slice(0, 60000) }
  // Alles in einer Transaktion: entweder gilt die ganze Liste oder nichts. Umbenannt wird zuerst, damit frei gewordene Namen neu vergeben werden können.
  const db = await pool.connect()
  try {
    await db.query('begin')
    if (umbenannt.length) await db.query(`update belaege set name = '#' || id where id = any (select jsonb_array_elements_text($1::jsonb)::integer)`, [JSON.stringify(umbenannt.map((d) => d.id))])
    await db.query(`update belaege b set zugelassen = true, gesehen = greatest(b.gesehen, $2::date), name = x.name, art = x.art, art_vorlaeufig = x.vorl, nr = x.nr
      from jsonb_to_recordset($1::jsonb) as x(id integer, name text, art text, vorl boolean, nr text[]) where b.id = x.id`, [JSON.stringify(da), liste.stand])
    await db.query('update belaege set zugelassen = false where id = any (select jsonb_array_elements_text($1::jsonb)::integer)', [JSON.stringify(weg.map((b) => b.id))])
    await db.query(`insert into belaege (marke, name, art, art_vorlaeufig, nr, gesehen) select marke, name, art, vorl, nr, $2::date
      from jsonb_to_recordset($1::jsonb) as x(marke text, name text, art text, vorl boolean, nr text[])`, [JSON.stringify(neu), liste.stand])
    await db.query('insert into abgleiche (quelle, stand, erfolg, neu, entfallen, meldung) values ($1, $2::date, true, $3, $4, $5)', [bericht.quelle, bericht.stand, bericht.neu, bericht.entfallen, bericht.meldung])
    await db.query('commit')
  } catch (e) {
    await db.query('rollback').catch(() => {})
    throw e
  } finally { db.release() }
  return bericht
}

export async function melde(b: Bericht): Promise<Bericht> {
  await sql`insert into abgleiche (quelle, stand, erfolg, neu, entfallen, meldung) values (${b.quelle}, ${b.stand}::date, ${b.erfolg}, ${b.neu}, ${b.entfallen}, ${b.meldung})`
  return b
}

export async function letzterStand(quelle: Liste['quelle']): Promise<string> {
  const [z] = await sql`select coalesce((max(stand) filter (where erfolg))::text, '2000-01-01') as stand from abgleiche where quelle = ${quelle}`
  return z.stand as string
}
