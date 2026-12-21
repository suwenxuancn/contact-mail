export default {
  async fetch(request, context, env) {
    const E = (env && (env.Assets || env.RESEND_API_KEY))
      ? env
      : (context && (context.Assets || context.RESEND_API_KEY) ? context : {});

    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    const url = new URL(request.url);

    // ACME HTTP-01 验证：挑战路径回源到自有服务器 nginx 的 webroot
    if (url.pathname.startsWith('/.well-known/acme-challenge/')) {
      try {
        return await fetch(`http://api.citshf.com${url.pathname}`, {
          headers: { Host: 'api.citshf.com' },
        });
      } catch (err) {
        return new Response(String(err), { status: 502 });
      }
    }

    // 非留言接口一律交给静态资源（首页 index.html 等）
    if (url.pathname !== '/api/contact') {
      if (E.Assets && typeof E.Assets.fetch === 'function') {
        return E.Assets.fetch(request);
      }
      return new Response('Static assets not configured', { status: 500 });
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors });
    }
    if (request.method !== 'POST') {
      return json({ ok: false, msg: 'Method Not Allowed' }, 405, cors);
    }

    const key = E.RESEND_API_KEY;
    if (!key) {
      return json({ ok: false, msg: '未配置 RESEND_API_KEY' }, 500, cors);
    }

    let d = {};
    try {
      const ct = request.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        d = await request.json();
      } else {
        d = Object.fromEntries(new URLSearchParams(await request.text()));
      }
    } catch (e) {
      return json({ ok: false, msg: '请求内容解析失败' }, 400, cors);
    }

    const name = String(d.name || '').trim();
    const topic = String(d.topic || '').trim();
    const phone = String(d.phone || '').trim();
    const email = String(d.email || '').trim();
    const message = String(d.message || '').trim();

    if (!name || !message) {
      return json({ ok: false, msg: '缺少称呼或正文' }, 400, cors);
    }

    const text = [
      '官网留言表单新提交',
      `称呼：${name}`,
      `咨询事项：${topic || '未填'}`,
      `手机：${phone || '未填'}`,
      `邮箱：${email || '未填'}`,
      '正文：',
      message,
      `时间：${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`,
    ].join('\n');

    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: '官网留言 <notify@notify.yuzeinfo.com>',
          to: ['suwenxuan@yuzeinfo.com'],
          subject: `【官网留言】${name} · ${topic || '咨询'}`,
          text,
        }),
      });
      const result = await resp.json();
      if (!resp.ok) {
        return json({ ok: false, msg: result.message || 'Resend 拒绝发送' }, 502, cors);
      }
      return json({ ok: true }, 200, cors);
    } catch (err) {
      return json({ ok: false, msg: String(err) }, 502, cors);
    }
  },
};

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}
