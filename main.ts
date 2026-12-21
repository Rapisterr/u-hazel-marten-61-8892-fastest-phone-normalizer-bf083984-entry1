import { readdirSync, readFileSync, writeFileSync } from "node:fs";

// Calling-code table: info = (national-length bitmask << 1) | trunkFlag.
// Bit L of the mask is set when a national number of length L is allowed.
const T2 = new Int32Array(100);
const T3 = new Int32Array(1000);
const CODES = [
  20, 3585, 27, 1025, 30, 2048, 31, 1025, 32, 1537, 33, 1025, 34, 1024,
  39, 8064, 40, 1025, 41, 1025, 44, 3073, 45, 512, 46, 1793, 47, 512,
  48, 1024, 49, 8065, 51, 1537, 52, 2048, 55, 6145, 56, 1024, 60, 3585,
  61, 1025, 64, 3585, 65, 512, 66, 1537, 81, 3073, 82, 3585, 84, 3073,
  86, 6145, 90, 2049, 91, 2049, 92, 3073, 94, 1025,
  212, 1025, 234, 2561, 254, 1025, 351, 1024, 353, 1793, 380, 1025,
  420, 1024, 852, 512, 886, 1537, 966, 1025, 971, 1537, 972, 1537,
];
for (let i = 0; i < CODES.length; i += 2) {
  const code = CODES[i];
  if (code < 100) T2[code] = CODES[i + 1];
  else T3[code] = CODES[i + 1];
}

const INV = new Uint8Array([73, 78, 86, 65, 76, 73, 68, 10]); // "INVALID\n"

// Validate an extension tail starting at buf[i] (first letter or '#').
// Tail must be: marker (x | ext | ext. | extension | #, any case),
// spaces/tabs, 1-6 digits, spaces/tabs, end of line.
function extOk(buf, i, e) {
  const c = buf[i];
  if (c === 35) {
    i++; // '#'
  } else {
    const lc = c | 32;
    if (lc === 120) {
      i++; // 'x'
    } else if (lc === 101) {
      // 'e' must continue "xt"
      if (i + 2 >= e || (buf[i + 1] | 32) !== 120 || (buf[i + 2] | 32) !== 116)
        return false;
      i += 3; // "ext"
      if (i < e && buf[i] === 46) {
        i++; // "ext."
      } else if (
        i + 6 <= e &&
        (buf[i] | 32) === 101 && // e
        (buf[i + 1] | 32) === 110 && // n
        (buf[i + 2] | 32) === 115 && // s
        (buf[i + 3] | 32) === 105 && // i
        (buf[i + 4] | 32) === 111 && // o
        (buf[i + 5] | 32) === 110 // n
      ) {
        i += 6; // "extension"
      }
    } else {
      return false;
    }
  }
  while (i < e && (buf[i] === 32 || buf[i] === 9)) i++;
  let d = 0;
  while (i < e && buf[i] >= 48 && buf[i] <= 57) {
    i++;
    d++;
  }
  if (d < 1 || d > 6) return false;
  while (i < e && (buf[i] === 32 || buf[i] === 9)) i++;
  return i === e;
}

const name = readdirSync("/input")[0];
const buf = readFileSync("/input/" + name);
const len = buf.length;

let cap = len * 2 + 64;
let out = Buffer.allocUnsafe(cap);
let pos = 0;
const dig = new Uint8Array(128);

let start = 0;
while (start < len) {
  const nl = buf.indexOf(10, start);
  let e = nl < 0 ? len : nl;
  if (e > start && buf[e - 1] === 13) e--; // CR of CRLF is not part of the line

  if (pos + 32 > cap) {
    const nb = Buffer.allocUnsafe(cap * 2 + 64);
    nb.set(out.subarray(0, pos));
    out = nb;
    cap = nb.length;
  }

  line: {
    let n = 0;
    let plus = 0;
    let bad = 0;
    for (let i = start; i < e; i++) {
      const c = buf[i];
      if (c >= 48 && c <= 57) {
        dig[n++] = c; // keep ASCII so output is a plain copy
      } else if (c === 43) {
        // '+': only one, and no digit before it
        if (plus || n > 0) {
          bad = 1;
          break;
        }
        plus = 1;
      } else if (
        c === 32 || c === 9 || c === 45 || c === 46 ||
        c === 47 || c === 40 || c === 41
      ) {
        // noise: space, tab, '-', '.', '/', '(', ')'
      } else if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 35) {
        if (!extOk(buf, i, e)) bad = 1;
        break; // extension tail (valid or not) ends the number part
      } else {
        bad = 1;
        break;
      }
    }
    if (bad || n === 0) {
      out.set(INV, pos);
      pos += 8;
      break line;
    }

    // International prefix
    let off = 0;
    if (!plus) {
      if (dig[0] === 48) {
        if (n > 1 && dig[1] === 48) off = 2; // 00
        else if (n > 2 && dig[1] === 49 && dig[2] === 49) off = 3; // 011
        else {
          out.set(INV, pos);
          pos += 8;
          break line;
        }
      } else if (n === 10 && dig[0] >= 50) {
        // North American: +1 followed by the 10 digits
        out[pos++] = 43;
        out[pos++] = 49;
        for (let i = 0; i < 10; i++) out[pos++] = dig[i];
        out[pos++] = 10;
        break line;
      }
      // otherwise: digits are calling code + national, as if '+' in front
    }

    const rem = n - off;
    if (rem < 1) {
      out.set(INV, pos);
      pos += 8;
      break line;
    }
    const d0 = dig[off] - 48;
    let codeLen = 0;
    let info = 0;
    if (d0 === 1) {
      codeLen = 1;
      info = 2048; // trunk none, national length 10
    } else if (rem >= 2 && (info = T2[d0 * 10 + dig[off + 1] - 48]) !== 0) {
      codeLen = 2;
    } else if (
      rem >= 3 &&
      (info = T3[d0 * 100 + (dig[off + 1] - 48) * 10 + dig[off + 2] - 48]) !== 0
    ) {
      codeLen = 3;
    } else {
      out.set(INV, pos);
      pos += 8;
      break line;
    }

    let nat = off + codeLen;
    if ((info & 1) !== 0 && nat < n && dig[nat] === 48) nat++; // drop one trunk 0
    const natLen = n - nat;
    if (natLen > 11 || ((info >> 1) & (1 << natLen)) === 0) {
      out.set(INV, pos);
      pos += 8;
      break line;
    }
    const f = dig[nat];
    // National number must not begin with 0, except Italy (+39) which keeps it.
    if (f === 48 && !(d0 === 3 && codeLen === 2 && dig[off + 1] === 57)) {
      out.set(INV, pos);
      pos += 8;
      break line;
    }
    if (codeLen === 1 && f < 50) {
      out.set(INV, pos);
      pos += 8;
      break line;
    }

    out[pos++] = 43; // '+'
    if (nat === off + codeLen) {
      for (let i = off; i < n; i++) out[pos++] = dig[i];
    } else {
      for (let i = off; i < off + codeLen; i++) out[pos++] = dig[i];
      for (let i = nat; i < n; i++) out[pos++] = dig[i];
    }
    out[pos++] = 10;
  }

  start = nl < 0 ? len : nl + 1;
}

writeFileSync("/output/" + name.slice(0, -3) + ".out", out.subarray(0, pos));
