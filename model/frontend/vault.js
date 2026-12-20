/**
 * 學校單一簽入的帳號與密碼：只存在這台裝置，而且是加密後才存。
 *
 * 兩種保護方式：
 * - passkey：用通行金鑰（WebAuthn）的 PRF 擴充功能，從生物辨識或裝置密碼解鎖後才拿得到的祕密
 *   推導出加密金鑰。每次要解開都要再驗證一次身分；金鑰本身不存在任何地方。
 * - device：瀏覽器不支援 PRF 時，改用這台裝置產生、無法匯出的 AES 金鑰（存在 IndexedDB）。
 *   檔案被複製到別台電腦也解不開，但不會要求生物辨識。
 *
 * 密碼不會離開這個模組：Controller 的操作只回傳「有沒有存、用哪種保護、帳號」，不回傳密碼。
 * 之後串接學校系統（例如 App 版直接登入 iClass）時，再由前端 Model 在裝置上取用。
 *
 * @param {object} deps
 * @param {ReturnType<import('./store.js').createStore>} deps.store 存密文與參數
 * @param {{get(name: string): Promise<CryptoKey|null>, put(name: string, key: CryptoKey): Promise<void>, delete(name: string): Promise<void>} | null} deps.keys
 * @param {ReturnType<typeof browserPasskeys> | null} deps.passkeys
 * @param {Crypto} [deps.crypto]
 * @param {() => Date} [deps.now]
 */
export function createVault({ store, keys, passkeys, crypto: cr = globalThis.crypto, now = () => new Date() }) {
  const KEY = 'school-account';
  const DEVICE_KEY = 'school-account-device-key';
  const subtle = cr?.subtle;

  const aesFromPrf = async secret => {
    const base = await subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: new TextEncoder().encode('dbg school account v1') },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  };
  const deviceKey = async create => {
    let k = await keys.get(DEVICE_KEY);
    if (!k && create) {
      k = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await keys.put(DEVICE_KEY, k);
    }
    return k;
  };
  const passkeySupported = async () => {
    try {
      return !!(passkeys && subtle && (await passkeys.supported()));
    } catch {
      return false;
    }
  };
  const status = async (saved = store.get(KEY)) => {
    const out = { saved: !!saved, passkeySupported: await passkeySupported() };
    if (saved) Object.assign(out, { username: saved.username, protection: saved.protection, savedAt: saved.savedAt });
    return out;
  };

  return {
    status,

    /** 加密後存下；回傳保存狀態（不含密碼） */
    async save(username, password) {
      if (!subtle) throw vaultError('unavailable', '這個瀏覽器不支援加密（需要 https），無法安全地保存密碼');
      const iv = cr.getRandomValues(new Uint8Array(12));
      const aad = new TextEncoder().encode(username);
      let key;
      const entry = { username, savedAt: now().toISOString(), iv: b64(iv) };
      if (await passkeySupported()) {
        const salt = cr.getRandomValues(new Uint8Array(32));
        const cred = await passkeys.create(username);
        if (cred) {
          const secret = await passkeys.secret(cred, salt);
          key = await aesFromPrf(secret);
          Object.assign(entry, { protection: 'passkey', credential: b64(cred), salt: b64(salt) });
        }
      }
      if (!key) {
        if (!keys) throw vaultError('unavailable', '這個瀏覽器不能保存金鑰，無法安全地保存密碼');
        key = await deviceKey(true);
        entry.protection = 'device';
      }
      const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad }, key, new TextEncoder().encode(password));
      entry.ct = b64(new Uint8Array(ct));
      store.set(KEY, entry);
      return status(entry);
    },

    /** 解開密文（passkey 會要求驗證身分）；只在前端 Model 內使用 */
    async open() {
      const e = store.get(KEY);
      if (!e) throw vaultError('not_found', '這台裝置沒有存學校帳號');
      let key;
      try {
        key = e.protection === 'passkey' ? await aesFromPrf(await passkeys.secret(unb64(e.credential), unb64(e.salt))) : await deviceKey(false);
      } catch {
        throw vaultError('forbidden', '沒有通過身分驗證，學校帳號沒有解開');
      }
      if (!key) throw vaultError('forbidden', '找不到這台裝置的金鑰，請重新輸入學校帳號');
      try {
        const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv), additionalData: new TextEncoder().encode(e.username) }, key, unb64(e.ct));
        return { username: e.username, password: new TextDecoder().decode(pt) };
      } catch {
        throw vaultError('forbidden', '解不開存的學校帳號，請重新輸入');
      }
    },

    async remove() {
      store.remove(KEY);
      await keys?.delete(DEVICE_KEY).catch(() => {});
      return status(null);
    },
  };
}

function vaultError(code, message) {
  return Object.assign(new Error(message), { code, message });
}

const b64 = bytes => btoa(String.fromCharCode(...bytes));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/**
 * 瀏覽器的通行金鑰（WebAuthn PRF）。只在這台裝置上用來解鎖，不會送到伺服器驗證。
 * @param {Window} [win]
 */
export function browserPasskeys(win = globalThis) {
  const pk = win.PublicKeyCredential;
  const creds = win.navigator?.credentials;
  return {
    async supported() {
      if (!pk || !creds || !win.isSecureContext) return false;
      if (typeof pk.getClientCapabilities === 'function') {
        const caps = await pk.getClientCapabilities();
        if (caps['extension:prf'] === false) return false;
      }
      return typeof pk.isUserVerifyingPlatformAuthenticatorAvailable === 'function' && pk.isUserVerifyingPlatformAuthenticatorAvailable();
    },
    /** 建立通行金鑰；不支援 PRF 時回傳 null */
    async create(username) {
      const rand = n => win.crypto.getRandomValues(new Uint8Array(n));
      const cred = await creds.create({
        publicKey: {
          rp: { name: '大表哥', id: win.location.hostname },
          user: { id: rand(16), name: username, displayName: '大表哥：學校帳號' },
          challenge: rand(32),
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { residentKey: 'discouraged', userVerification: 'required' },
          timeout: 60000,
          extensions: { prf: {} },
        },
      });
      if (!cred?.getClientExtensionResults?.().prf?.enabled) return null;
      return new Uint8Array(cred.rawId);
    },
    /** 驗證身分，取得這把通行金鑰對 salt 的 PRF 結果 */
    async secret(credentialId, salt) {
      const a = await creds.get({
        publicKey: {
          challenge: win.crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [{ type: 'public-key', id: credentialId }],
          userVerification: 'required',
          timeout: 60000,
          extensions: { prf: { eval: { first: salt } } },
        },
      });
      const first = a?.getClientExtensionResults?.().prf?.results?.first;
      if (!first) throw new Error('沒有 PRF 結果');
      return new Uint8Array(first);
    },
  };
}

/** IndexedDB 裡存無法匯出的 CryptoKey */
export function indexedDbKeys(win = globalThis) {
  const idb = win.indexedDB;
  if (!idb) return null;
  const db = () => new Promise((resolve, reject) => {
    const req = idb.open('dbg-keys', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('keys');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const tx = async (mode, fn) => {
    const d = await db();
    return new Promise((resolve, reject) => {
      const t = d.transaction('keys', mode);
      const req = fn(t.objectStore('keys'));
      t.oncomplete = () => resolve(req?.result ?? null);
      t.onerror = () => reject(t.error);
    }).finally(() => d.close());
  };
  return {
    get: name => tx('readonly', s => s.get(name)),
    put: (name, key) => tx('readwrite', s => s.put(key, name)).then(() => {}),
    delete: name => tx('readwrite', s => s.delete(name)).then(() => {}),
  };
}
