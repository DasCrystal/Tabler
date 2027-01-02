// 寄信：直接用 SMTP 寄，不用另外裝套件。帳號密碼放在 Cloudflare 的 Secret：SMTP_USER、SMTP_PASS。
// 預設走 Gmail（要用「應用程式密碼」）；換別家就再加 SMTP_HOST。只用 465 埠，全程加密。
const enc = new TextEncoder(),
  dec = new TextDecoder();
export const mailOn = env => !!(env.DEV_MAIL || (env.SMTP_USER && env.SMTP_PASS));

// 內文用 quoted-printable：純文字信用 base64 容易被當成垃圾信
const qp = s =>
  s
    .split('\n')
    .map(l => {
      const out = [''];
      let i = 0;
      for (const c of enc.encode(l)) {
        const x =
          (c > 32 && c < 127 && c !== 61 && c !== 46) || c === 32
            ? String.fromCharCode(c)
            : `=${c.toString(16).toUpperCase().padStart(2, '0')}`;
        if (out[i].length + x.length > 72) {
          out[i] += '=';
          out[++i] = '';
        }
        out[i] += x;
      }
      return out.join('\r\n').replace(/ $/, '=20');
    })
    .join('\r\n');
const b64 = s => {
  let t = '';
  for (const c of enc.encode(s)) t += String.fromCharCode(c);
  return btoa(t);
};
// 標題有中文：每段最多 14 個字，避免超過一行的長度限制
const head = s => (s.match(/.{1,14}/gsu) || []).map(x => `=?UTF-8?B?${b64(x)}?=`).join('\r\n ');

export async function sendMail(env, { to, subject, text }) {
  if (env.DEV_MAIL) return env.DEV_MAIL({ to, subject, text });
  if (!/^[^\s<>@]+@[^\s<>@]+$/.test(to)) throw new Error('收件地址格式不對');
  const host = env.SMTP_HOST || 'smtp.gmail.com',
    user = env.SMTP_USER,
    from = env.SMTP_FROM || user;
  const pass = host === 'smtp.gmail.com' ? env.SMTP_PASS.replace(/\s/g, '') : env.SMTP_PASS; // Google 顯示的密碼中間有空格
  const connect = env.SMTP_CONNECT || (await import('cloudflare:sockets')).connect;
  const sock = connect({ hostname: host, port: 465 }, { secureTransport: 'on', allowHalfOpen: false });
  const rd = sock.readable.getReader(),
    wr = sock.writable.getWriter();
  let buf = '';
  // 讀一則回覆：最後一行是「三位數字加空格」
  const reply = async (ok, step) => {
    for (;;) {
      const m = buf.match(/^(?:\d{3}-.*\r?\n)*(\d{3}) .*\r?\n/);
      if (m) {
        buf = buf.slice(m[0].length);
        if (!ok.includes(m[1])) throw new Error(`寄信在「${step}」被拒絕：${m[0].trim().slice(0, 200)}`);
        return;
      }
      const { value, done } = await rd.read();
      if (done) throw new Error(`寄信在「${step}」時連線中斷`);
      buf += dec.decode(value, { stream: true });
    }
  };
  const say = async (line, ok, step) => {
    await wr.write(enc.encode(line + '\r\n'));
    await reply(ok, step);
  };
  const go = async () => {
    await reply(['220'], '連線');
    await say('EHLO now.local', ['250'], '招呼');
    await say(`AUTH PLAIN ${b64(`\0${user}\0${pass}`)}`, ['235'], '登入');
    await say(`MAIL FROM:<${from}>`, ['250'], '寄件人');
    await say(`RCPT TO:<${to}>`, ['250', '251'], '收件人');
    await say('DATA', ['354'], '內容');
    const msg = [
      `From: NOW <${from}>`,
      `To: <${to}>`,
      `Subject: ${head(subject)}`,
      `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: quoted-printable',
      'Auto-Submitted: auto-generated',
      '',
      qp(text),
      '.',
    ];
    await say(msg.join('\r\n'), ['250'], '送出');
    await wr.write(enc.encode('QUIT\r\n')).catch(() => {});
  };
  let timer;
  try {
    await Promise.race([
      go(),
      new Promise((_, no) => {
        timer = setTimeout(() => no(new Error('寄信逾時')), 15000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    Promise.resolve(sock.close()).catch(() => {});
  }
}
