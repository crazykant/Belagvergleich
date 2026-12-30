// Regeln für Konten. Die Seite prüft damit die Eingaben, der Server prüft dasselbe noch einmal.
const NAME = /^[\p{Script=Latin}0-9][\p{Script=Latin}0-9._-]{1,18}[\p{Script=Latin}0-9]$/u;
// Namen, hinter denen andere die Betreiber vermuten würden
const GESPERRT = /^(admin(istrator)?|mod(erator)?|support|hilfe|team|service|kontakt|info|system|root|belagfinder|impressum|datenschutz|netlify|ittf|dttb|sttv)[\d._-]*$/i;
// NFKC macht aus „Anna“ in Sonderzeichen wieder „Anna“. Buchstaben anderer Schriften, die gleich aussehen, lässt NAME nicht zu.
export function nameMangel(name) {
  if (typeof name !== 'string' || name !== name.normalize('NFKC') || !NAME.test(name)) return 'Der Benutzername braucht 3 bis 20 Zeichen: Buchstaben, Ziffern, Punkt, Strich oder Unterstrich.';
  return GESPERRT.test(name) ? 'Diesen Benutzernamen kann niemand nehmen. Wähle bitte einen anderen.' : '';
}

// Gibt die Adresse ohne Leerzeichen am Rand zurück oder nichts, wenn sie keine sein kann. Ob es das Postfach gibt, zeigt erst die Mail.
export const alsMail = (x) => { const m = typeof x === 'string' ? x.trim() : ''; return m.length <= 254 && /^[^\s@<>"(),;:\\[\]]+@[^\s@<>"(),;:\\[\]]+\.[^\s@<>"(),;:\\[\].]{2,}$/.test(m) ? m : ''; };

export const PW_MIN = 10;
const LEICHT = /^(0?1234567890?|9876543210?|abcdefghij|qwert[zy]uiop|a?sdfghjkl|pass?wort|password|tischtennis|pingpong|belagfinder|iloveyou|ichliebedich|willkommen|fussball|fußball)/;
export function pwMangel(pw, name = '', mail = '') {
  const p = pw.toLowerCase(), teile = [name, mail.split('@')[0]].map((x) => x.toLowerCase()).filter((x) => x.length > 3);
  if (pw.length < PW_MIN) return `Das Passwort braucht mindestens ${PW_MIN} Zeichen.`;
  if (new Set(p).size < 5 || (LEICHT.test(p) && p.length < 18)) return 'Dieses Passwort ist leicht zu erraten. Nimm zum Beispiel vier zufällige Wörter.';
  return teile.some((x) => p.includes(x)) ? 'Nimm ein Passwort ohne deinen Namen und ohne deine Mail-Adresse.' : '';
}

// Wegwerfadressen: Damit ließe sich dieselbe Stimme beliebig oft abgeben.
const WEGWERF = new Set('mailinator.com guerrillamail.com guerrillamail.de guerrillamail.net guerrillamail.org sharklasers.com grr.la 10minutemail.com 10minutemail.net 10minmail.de tempmail.com temp-mail.org temp-mail.io tempmail.dev tempmailo.com tempr.email minuteinbox.com moakt.com mail.tm trashmail.com trashmail.de trash-mail.com trash-mail.de wegwerfmail.de wegwerfmail.net wegwerfmail.org wegwerfemail.de muellmail.com muell.email spoofmail.de byom.de einrot.com cuvox.de yopmail.com yopmail.fr maildrop.cc getnada.com dispostable.com mailnesia.com mintemail.com throwawaymail.com fakeinbox.com emailondeck.com discard.email spamgourmet.com mohmal.com burnermail.io dropmail.me'.split(' '));
export const wegwerf = (mail) => { const d = String(mail).toLowerCase().split('@').at(-1); return WEGWERF.has(d) || WEGWERF.has(d.split('.').slice(-2).join('.')); };
