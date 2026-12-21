import nodemailer from 'nodemailer';

function readBody(req) {
  return new Promise((resolve) => {
    const done = (v) => resolve(v || {});
    if (req.body && typeof req.body === 'object') return done(req.body);
    if (typeof req.body === 'string') {
      try { return done(JSON.parse(req.body)); }
      catch (e) { return done(Object.fromEntries(new URLSearchParams(req.body))); }
    }
    if (typeof req.on === 'function') {
      let raw = '';
      req.on('data', (c) => { raw += c; });
      req.on('end', () => {
        try { done(raw ? JSON.parse(raw) : {}); }
        catch (e) { done(Object.fromEntries(new URLSearchParams(raw))); }
      });
    } else { done({}); }
  });
}

export default async (req, res) => {
  if (req.method && req.method !== 'POST') {
    return res.send('Method Not Allowed');
  }

  const d = await readBody(req);
  const name = d.name || '';
  const topic = d.topic || '';
  const phone = d.phone || '';
  const email = d.email || '';
  const message = d.message || '';

  if (!name || !message) {
    return res.send(JSON.stringify({ ok: false, msg: '缺少称呼或正文' }));
  }

  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const to = process.env.MAIL_TO || user;

  const transporter = nodemailer.createTransport({
    host: 'smtp.exmail.qq.com',
    port: 465,
    secure: true,
    auth: { user, pass },
  });

  const text = [
    '官网留言表单新提交',
    `称呼：${name}`,
    `咨询事项：${topic}`,
    `手机：${phone || '未填'}`,
    `邮箱：${email || '未填'}`,
    '正文：',
    message,
    `时间：${new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}`,
  ].join('\n');

  try {
    await transporter.sendMail({
      from: user,
      to,
      subject: `【官网留言】${name} · ${topic || '咨询'}`,
      text,
      replyTo: email || undefined,
    });
    return res.send(JSON.stringify({ ok: true }));
  } catch (err) {
    return res.send(JSON.stringify({ ok: false, msg: String(err) }));
  }
};
