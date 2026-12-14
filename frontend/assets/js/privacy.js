// Primera barrera en el dispositivo: oculta datos sensibles antes de enviarlos.
// El servidor vuelve a revisarlo. No es una anonimización completa.
const MASK = "••••";

function luhn(digits) {
  let total = 0;
  [...digits].reverse().forEach((ch, i) => {
    let n = Number(ch);
    if (i % 2) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    total += n;
  });
  return total % 10 === 0;
}

export function maskSensitive(text) {
  const found = new Set();
  let out = text.replace(/(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g, (m) => {
    const digits = m.replace(/\D/g, "");
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) {
      found.add("número de tarjeta");
      return `${MASK} ${digits.slice(-4)}`;
    }
    return m;
  });
  const rules = [
    ["contraseña o clave", /\b(contrase[nñ]a|password|clave(?: web| digital| secreta| de internet)?|pin|cvv|cvc)(\s*(?::|=|es|ser[aá])\s*|\s+)(?=[^\s,;.]*\d)[^\s,;.]{3,32}/gi],
    ["código de verificación", /\b(c[oó]digo|otp|token)\b([^\d\n]{0,30}?)(?<!\d)(?:\d{3}[ -]?\d{3}|\d{4,8})(?!\d)/gi],
    ["documento de identidad", /\b(dni|documento|nif|nie|carnet)\b([^\d\n]{0,15}?)(?<!\d)[XYZ]?\d{7,9}[A-Z]?(?!\w)/gi],
    ["cuenta bancaria", /\b(cuenta|cci|cta\.?)\b([^\d\n]{0,25}?)(?<!\d)\d(?:[ -]?\d){9,22}(?!\d)/gi],
  ];
  for (const [kind, regex] of rules) {
    out = out.replace(regex, (_m, a, b) => {
      found.add(kind);
      return `${a}${b}${MASK}`;
    });
  }
  return { text: out, found: [...found] };
}
