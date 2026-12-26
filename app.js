// Obal: stáhne zašifrovaný obsah, odemkne ho heslem a zobrazí. Obsah v čitelné podobě tu nikdy není.
{
  const $ = id => document.getElementById(id);
  const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

  // Do zařízení se neukládá heslo, ale jen klíč, který z prohlížeče nejde vyexportovat.
  const db = () => new Promise((ok, ko) => {
    const r = indexedDB.open('crawler-public', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('klic');
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  });
  const store = async (mode, fn) => {
    const d = await db();
    return new Promise((ok, ko) => { const r = fn(d.transaction('klic', mode).objectStore('klic')); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  };
  const deriveKey = async (heslo, o) => {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(heslo.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(o.salt), iterations: o.iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  };
  const decrypt = async (key, o) => new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(o.iv) }, key, bytes(o.data)));
  const show = html => { document.open(); document.write(html); document.close(); };

  $('oko').addEventListener('click', () => {
    const videt = $('h').type === 'password';
    $('h').type = videt ? 'text' : 'password';
    $('oko').setAttribute('aria-pressed', videt);
    $('oko').setAttribute('aria-label', videt ? 'Skrýt heslo' : 'Zobrazit heslo');
    $('h').focus();
  });

  const start = async () => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
    const res = await fetch('obsah.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('obsah');
    const o = await res.json();
    const saved = await store('readonly', s => s.get('k')).catch(() => null);
    if (saved) { try { return show(await decrypt(saved, o)); } catch { /* změněné heslo, zeptat se znovu */ } }
    $('f').hidden = false; $('h').focus();
    $('f').addEventListener('submit', async ev => {
      ev.preventDefault(); $('b').disabled = true; $('chyba').textContent = '';
      try {
        const key = await deriveKey($('h').value, o);
        const html = await decrypt(key, o);
        await store('readwrite', s => s.put(key, 'k')).catch(() => {});
        show(html);
      } catch { $('chyba').textContent = 'Heslo nesedí. Zkus to znovu.'; $('b').disabled = false; $('h').select(); }
    });
  };
  start().catch(() => { $('f').hidden = false; $('b').disabled = true; $('chyba').textContent = 'Obsah se nepodařilo načíst. Připoj se k internetu a otevři appku znovu.'; });
}
