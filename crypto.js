/* Adjudication Desk – encryption used in phone mode (same format as the Wi-Fi server).
   AES-256-GCM for data; the data key is wrapped with PBKDF2-SHA256 keys from the
   password and from the recovery code. */
"use strict";
const AdCrypto = (() => {
  const ITER = 250000;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64e = buf => { const b = new Uint8Array(buf); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  const b64d = s => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  function available() { return !!(window.crypto && crypto.subtle); }
  function normRecovery(s) { return String(s || "").toUpperCase().replace(/[^A-Z2-7]/g, ""); }
  function newRecoveryCode() {
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", b = rnd(15); let bits = 0, val = 0, out = "";
    for (const x of b) { val = (val << 8) | x; bits += 8; while (bits >= 5) { out += A[(val >>> (bits - 5)) & 31]; bits -= 5; } }
    return out.match(/.{1,4}/g).join("-");
  }
  async function kek(secret, salt, iter) {
    const base = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function wrap(secret, rawKey) {
    const salt = rnd(16), iv = rnd(12), k = await kek(secret, salt, ITER);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, rawKey);
    return { salt: b64e(salt), iv: b64e(iv), ct: b64e(ct) };
  }
  async function unwrap(secret, w, iter) {
    const k = await kek(secret, b64d(w.salt), iter || ITER);
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(w.iv) }, k, b64d(w.ct)));
  }
  const importDK = raw => crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  function isEncrypted(file) { return file && Number(file.format) >= 2 && file.iv && file.data; }
  function headerOf(file) { const h = Object.assign({}, file); delete h.iv; delete h.data; return h; }
  /* Unlock a file with password or recovery code. Returns {inner, key, header}. */
  async function unlock(file, secret, useRecovery) {
    const iter = (file.kdf && file.kdf.iter) || ITER;
    const w = useRecovery ? file.keys.recovery : file.keys.password;
    let raw;
    try { raw = await unwrap(useRecovery ? normRecovery(secret) : secret, w, iter); }
    catch (e) { throw new Error(useRecovery ? "Recovery code not correct." : "Wrong password."); }
    const key = await importDK(raw);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(file.iv) }, key, b64d(file.data));
    return { inner: JSON.parse(dec.decode(plain)), key, raw, header: headerOf(file) };
  }
  async function lock(inner, header, key) {
    const iv = rnd(12);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(inner)));
    return Object.assign({}, header, { app: "AdjudicationDesk", format: 2, rev: inner.rev, updatedAt: inner.updatedAt, iv: b64e(iv), data: b64e(ct) });
  }
  /* New key for a new (or plain v1) database. */
  async function create(password) {
    const raw = rnd(32), rc = newRecoveryCode();
    const header = { app: "AdjudicationDesk", format: 2, kdf: { alg: "PBKDF2-SHA256", iter: ITER }, keys: { password: await wrap(password, raw), recovery: await wrap(normRecovery(rc), raw) } };
    return { header, key: await importDK(raw), raw, recovery: rc };
  }
  async function changePassword(header, raw, newPassword) {
    const h = JSON.parse(JSON.stringify(header)); h.keys.password = await wrap(newPassword, raw); return h;
  }
  return { available, unlock, lock, create, changePassword, isEncrypted, newRecoveryCode, normRecovery };
})();
