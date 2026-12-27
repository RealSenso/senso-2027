/* The little cryptography syncing needs: BIP-340 signatures for the relays, AES-GCM so they can't read anything, and a QR code to link a phone. */
globalThis.Keys = (() => {
  const P = 2n ** 256n - 2n ** 32n - 977n, N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const G = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n, 1n];
  const mod = (a, m = P) => (a % m + m) % m, enc = new TextEncoder();
  const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join(''), num = b => BigInt('0x' + hex(b)), bytes = h => Uint8Array.from(h.match(/../g), x => parseInt(x, 16)), b32 = n => bytes(n.toString(16).padStart(64, '0'));
  const join = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof b == 'string' ? enc.encode(b) : b));
  const tagged = async (tag, ...a) => { const t = await sha(tag); return sha(join(t, t, ...a)); };
  function inverse(a, m = P) { let [r, s, x, y] = [mod(a, m), m, 1n, 0n]; while (r > 1n) { const q = s / r;[r, s] = [s - q * r, r];[x, y] = [y - q * x, x]; if (!r) break; } return mod(x, m); }
  // points as [X, Y, Z] in Jacobian form, so only the last step needs a division
  const twice = ([x, y, z]) => { const a = mod(x * x), b = mod(y * y), c = mod(b * b), d = mod(2n * ((x + b) ** 2n - a - c)), e = 3n * a, f = mod(e * e - 2n * d); return [f, mod(e * (d - f) - 8n * c), mod(2n * y * z)]; };
  function add(p, q) {
    if (!p) return q; const [x1, y1, z1] = p, [x2, y2, z2] = q, a = mod(z1 * z1), b = mod(z2 * z2), u1 = mod(x1 * b), u2 = mod(x2 * a), s1 = mod(y1 * z2 * b), s2 = mod(y2 * z1 * a), h = mod(u2 - u1), r = mod(s2 - s1);
    if (!h) return r ? null : twice(p); const hh = mod(h * h), hhh = mod(h * hh), v = mod(u1 * hh), x = mod(r * r - hhh - 2n * v); return [x, mod(r * (v - x) - s1 * hhh), mod(h * z1 * z2)];
  }
  function times(k) { let r = null, p = G; for (; k; k >>= 1n) { if (k & 1n) r = add(r, p); p = twice(p); } const z = inverse(r[2]), zz = mod(z * z); return [mod(r[0] * zz), mod(r[1] * zz * z)]; }

  async function sign(message, secret, aux = crypto.getRandomValues(new Uint8Array(32))) {
    const d0 = num(secret), [px, py] = times(d0), d = py & 1n ? N - d0 : d0, t = b32(d ^ num(await tagged('BIP0340/aux', aux)));
    const k0 = mod(num(await tagged('BIP0340/nonce', t, b32(px), message)), N), [rx, ry] = times(k0), k = ry & 1n ? N - k0 : k0, e = mod(num(await tagged('BIP0340/challenge', b32(rx), b32(px), message)), N);
    return join(b32(rx), b32(mod(k + e * d, N)));
  }
  const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  // One 32-byte secret gives a signing key, an encryption key and unreadable names for the documents.
  async function open(secret) {
    const part = name => sha(join(secret, enc.encode(name))), signer = b32(mod(num(await part('sign')), N - 1n) + 1n), aes = await crypto.subtle.importKey('raw', await part('lock'), 'AES-GCM', false, ['encrypt', 'decrypt']), names = await part('name');
    const pub = hex(b32(times(num(signer))[0]));
    return {
      pub, name: async id => hex(await sha(join(names, enc.encode(id)))).slice(0, 40),
      async lock(b) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, b)))); },
      async unlock(s) { const b = un64(s); return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, aes, b.subarray(12))); },
      async event(kind, tags, content, at) { const body = JSON.stringify([0, pub, at, kind, tags, content]), id = await sha(body); return { id: hex(id), pubkey: pub, created_at: at, kind, tags, content, sig: hex(await sign(id, signer)) }; }
    };
  }
  const toText = b => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), fromText = s => un64(s.replace(/-/g, '+').replace(/_/g, '/'));

  /* A QR code of up to 106 characters: version 5, level L, mask 0. Returns rows of booleans. */
  function qr(text) {
    const S = 37, d = enc.encode(text); if (d.length > 106) throw new Error('too long for this code');
    let bits = '0100' + d.length.toString(2).padStart(8, '0') + Array.from(d, x => x.toString(2).padStart(8, '0')).join('') + '0000'; bits = bits.slice(0, 864); bits += '0'.repeat((8 - bits.length % 8) % 8);
    const data = bits.match(/.{8}/g).map(x => parseInt(x, 2)); for (let i = 0; data.length < 108; i++) data.push(i % 2 ? 17 : 236);
    const exp = [], log = []; for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x > 255) x ^= 285; } const mul = (a, b) => a && b ? exp[(log[a] + log[b]) % 255] : 0;
    let gen = [1]; for (let i = 0; i < 26; i++) gen = [...gen, 0].map((c, j) => c ^ (j ? mul(gen[j - 1], exp[i]) : 0));
    const rest = [...data, ...Array(26).fill(0)]; for (let i = 0; i < 108; i++) { const f = rest[i]; if (f) gen.forEach((c, j) => { rest[i + j] ^= mul(c, f); }); }
    const all = [...data, ...rest.slice(108)].map(x => x.toString(2).padStart(8, '0')).join('') + '0000000', m = Array.from({ length: S }, () => Array(S).fill(null));
    const eye = (r, c) => { for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) if (m[r + i]?.[c + j] !== undefined) { const q = Math.max(Math.abs(i - 3), Math.abs(j - 3)); m[r + i][c + j] = q != 2 && q < 4; } }; eye(0, 0); eye(0, S - 7); eye(S - 7, 0);
    for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) m[30 + i][30 + j] = Math.max(Math.abs(i), Math.abs(j)) != 1;
    for (let i = 8; i < S - 8; i++) m[6][i] = m[i][6] = i % 2 == 0;
    const f = '111011111000100'; for (let i = 0; i < 15; i++) { const v = f[i] == '1'; if (i < 6) m[8][i] = v; else if (i < 8) m[8][i + 1] = v; else if (i == 8) m[7][8] = v; else m[14 - i][8] = v; if (i < 7) m[S - 1 - i][8] = v; else m[8][S - 15 + i] = v; } m[S - 8][8] = true;
    let n = 0; for (let c = S - 1, up = true; c > 0; c -= 2, up = !up) { if (c == 6) c--; for (let i = 0; i < S; i++) { const r = up ? S - 1 - i : i; for (const q of [c, c - 1]) if (m[r][q] === null) m[r][q] = (all[n++] == '1') != ((r + q) % 2 == 0); } }
    return m;
  }
  return { open, sign, toText, fromText, qr, hex, bytes, b64 };
})();
