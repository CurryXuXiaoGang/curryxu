'use strict';
// 客服来信转发程序。样本邮件自造，S3 / SES / 状态表全是假的。
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const { buildForward, createHandler, createState } = require('../mail/index.js');

const CONFIG = {
  bucket: 'fake-bucket',
  fromAddress: 'forwarder@curryxu.com',
  forwardTo: 'owner@example.com',
  maxBytes: 10485760,
};
const NOW = 1_800_000_000_000;

const BODY = Buffer.concat([
  Buffer.from('--b1\r\nContent-Type: text/plain\r\n\r\n你好\r\n--b1\r\n'
    + 'Content-Disposition: attachment; filename="a.bin"\r\n\r\n'),
  Buffer.from([0, 1, 2, 13, 10, 10, 13, 255, 254]),
  Buffer.from('\r\n--b1--\r\n'),
]);

function mail({ headers, body = BODY, eol = '\r\n' } = {}) {
  const lines = headers ?? [
    'From: =?UTF-8?B?5byg5LiJ?= <zhang@example.com>',
    'To: support@curryxu.com',
    'Subject: hello',
    'MIME-Version: 1.0',
    'Content-Type: multipart/mixed; boundary="b1"',
  ];
  const head = Buffer.concat(lines.flatMap((l) => [Buffer.from(l), Buffer.from(eol)]));
  return Buffer.concat([head, Buffer.from(eol), body]);
}

// 转发信解析：只认 CRLF，顺带证明我们写出的头没有裸换行
function parse(raw) {
  const text = raw.toString('latin1');
  const at = text.indexOf('\r\n\r\n');
  const head = text.slice(0, at);
  assert.doesNotMatch(head.replace(/\r\n/g, ''), /[\r\n\0]/);
  const headers = head.replace(/\r\n(?=[ \t])/g, '').split('\r\n').map((line) => {
    const colon = line.indexOf(':');
    assert.ok(colon > 0, '每行都应当是邮件头');
    return [line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()];
  });
  const all = (name) => headers.filter(([n]) => n === name).map(([, v]) => v);
  return { headers, all, get: (name) => all(name)[0], body: raw.subarray(at + 4) };
}

function decodeWords(value) {
  return value
    .replace(/\?=\s+=\?/g, '?==?')
    .replace(/=\?UTF-8\?B\?([^?]*)\?=/g, (_, b) => Buffer.from(b, 'base64').toString('utf8'));
}

const forward = (raw) => parse(buildForward(raw, { from: CONFIG.fromAddress, to: CONFIG.forwardTo }));

function sendError(name, status) {
  const err = new Error(`rejected owner@example.com zhang@example.com`);
  err.name = name;
  if (status) err.$metadata = { httpStatusCode: status };
  return err;
}

function setup({ raw = mail(), size, sendErrors = [], slots = true, getError, buildState } = {}) {
  const records = new Map();
  const sent = [];
  const attempts = [];
  const logs = [];
  const reads = [];
  const errors = [...sendErrors];
  const state = buildState ?? {
    claim: async (id) => {
      if (records.has(id)) return records.get(id);
      records.set(id, 'claimed');
      return null;
    },
    mark: async (id, status) => { records.set(id, status); },
    release: async (id) => { records.delete(id); },
    takeSlot: async () => slots,
  };
  const deps = {
    getMail: async (key, range) => {
      reads.push([key, range]);
      if (getError) throw getError;
      const body = range ? raw.subarray(0, 65536) : raw;
      return { body, size: size ?? raw.length };
    },
    send: async (out) => {
      attempts.push(out);
      const err = errors.shift();
      if (err) throw err;
      sent.push(out);
    },
    state,
    log: (entry) => logs.push(entry),
    now: () => NOW,
  };
  return {
    handle: createHandler(deps, CONFIG),
    records, sent, attempts, logs, reads,
    alerts: () => logs.filter((l) => l.alert === 'MAIL_ALERT').map((l) => l.reason),
  };
}

function event({ recipients = ['support@curryxu.com'], source = 'zhang@example.com', spam = 'PASS', virus = 'PASS', dmarc = 'PASS', policy } = {}) {
  return {
    Records: [{
      ses: {
        mail: { messageId: 'm1', source },
        receipt: {
          recipients,
          spamVerdict: { status: spam },
          virusVerdict: { status: virus },
          dmarcVerdict: { status: dmarc },
          ...(policy && { dmarcPolicy: policy }),
        },
      },
    }],
  };
}

test('客服地址收信：读 inbound/<编号> 并转发一次（地址不分大小写）', async () => {
  const t = setup();
  await t.handle(event({ recipients: ['Support@CurryXu.com'] }));
  assert.equal(t.sent.length, 1);
  assert.equal(t.reads[0][0], 'inbound/m1');
  assert.equal(t.records.get('m1'), 'sent');
});

test('其他地址不收：不读信、不发送', async () => {
  const t = setup();
  await t.handle(event({ recipients: ['hello@curryxu.com'] }));
  assert.equal(t.sent.length, 0);
  assert.equal(t.reads.length, 0);
});

test('失败可知且可找回：收件地址对不上时告警，不无声丢弃', async () => {
  const t = setup();
  await t.handle(event({ recipients: ['hello@curryxu.com'] }));
  assert.deepEqual(t.alerts(), ['recipient_mismatch']);
  assert.deepEqual(t.logs, [{ alert: 'MAIL_ALERT', reason: 'recipient_mismatch', messageId: 'm1' }]);
  assert.equal(t.records.size, 0);
});

test('只收客服地址的来信 / 带标签的客服地址：support+标签 照常转发', async () => {
  const t = setup();
  await t.handle(event({ recipients: ['Support+Order.1@CurryXu.com'] }));
  assert.equal(t.sent.length, 1);
  for (const other of ['hello+support@curryxu.com', 'supportx+a@curryxu.com', 'support+a@example.com']) {
    const u = setup();
    await u.handle(event({ recipients: [other] }));
    assert.equal(u.reads.length, 0, other);
  }
});

test('不形成邮件循环 / 转发信又绕回来：本链路地址带标签也不转发', async () => {
  for (const from of ['support+x@curryxu.com', 'Forwarder+a+b@CurryXu.com']) {
    const t = setup({ raw: mail({ headers: [`From: ${from}`] }) });
    await t.handle(event());
    assert.equal(t.attempts.length, 0, from);
    assert.equal(t.records.get('m1'), 'held');
  }
});

test('异常邮件不丢信：邮件头里大量裸 CR 不拖慢解析', () => {
  const raw = mail({ headers: ['From: zhang@example.com', `X-A: ${'\r'.repeat(65000)}x`] });
  const started = process.hrtime.bigint();
  forward(raw);
  assert.ok(process.hrtime.bigint() - started < 500_000_000n);
});

test('带附件的信：发件人是本域名地址，回复原发件人，正文与附件逐字节一致', () => {
  const out = forward(mail());
  const from = out.get('from');
  assert.match(from, /<forwarder@curryxu\.com>$/);
  assert.equal(decodeWords(from.replace(/\s*<[^<]*$/, '')), '张三 (zhang@example.com) 经 support');
  assert.equal(out.get('reply-to'), 'zhang@example.com');
  assert.equal(out.get('to'), CONFIG.forwardTo);
  assert.equal(out.get('subject'), 'hello');
  assert.equal(out.get('x-curryxu-forwarded'), '1');
  assert.equal(out.get('content-type'), 'multipart/mixed; boundary="b1"');
  assert.equal(out.get('mime-version'), '1.0');
  assert.deepEqual(out.body, BODY);
});

test('原信带自定义回复地址：回复地址仍是原发件人，多余的头全部丢弃', () => {
  const out = forward(mail({
    headers: [
      'Return-Path: <bounce@third.example>',
      'DKIM-Signature: v=1; d=third.example',
      'From: zhang@example.com',
      'Reply-To: evil@third.example',
      'Sender: evil@third.example',
      'Date: Sat, 26 Dec 2026 10:00:00 +0800',
      'Message-ID: <1@third.example>',
      'In-Reply-To: <0@example.com>',
      'References: <0@example.com>',
    ],
  }));
  assert.deepEqual(out.all('reply-to'), ['zhang@example.com']);
  assert.deepEqual(out.headers.map(([n]) => n).sort(), [
    'date', 'from', 'in-reply-to', 'references', 'reply-to', 'subject', 'to', 'x-curryxu-forwarded',
  ]);
  assert.equal(decodeWords(out.get('subject')), '(无主题)');
});

test('原信有抄送：抄送只改名保存，不成为收件人', () => {
  const out = forward(mail({
    headers: ['From: zhang@example.com', 'To: support@curryxu.com', 'Cc: other@example.com', 'Bcc: hidden@example.com'],
  }));
  assert.equal(out.get('to'), CONFIG.forwardTo);
  assert.equal(out.get('cc'), undefined);
  assert.equal(out.get('bcc'), undefined);
});

test('收件人固定：转发信与短通知的邮件头只有 owner 一个收件地址', async () => {
  const raw = mail({
    headers: ['From: zhang@example.com', 'To: support@curryxu.com, third@example.com', 'Cc: other@example.com',
      'Content-Type: multipart/mixed; boundary="b1"'],
  });
  for (const options of [{ raw }, { raw, size: CONFIG.maxBytes + 1 }]) {
    const t = setup(options);
    await t.handle(event());
    const out = parse(t.sent[0]);
    assert.deepEqual(out.all('to'), [CONFIG.forwardTo]);
    assert.deepEqual(out.headers.filter(([n]) => n !== 'reply-to' && /(^|-)(to|cc|bcc)$/.test(n)).map(([n]) => n), ['to']);
    assert.doesNotMatch(out.headers.join('\n'), /support@|third@|other@/);
  }
});

test('邮件头注入：显示名解码后含换行和 Bcc，转发信没有 Bcc 头', () => {
  const evil = Buffer.from('张三\r\nBcc: victim@example.com\r\n\r\n').toString('base64');
  const out = forward(mail({
    headers: [`From: =?UTF-8?B?${evil}?= <zhang@example.com>`, `Subject: =?UTF-8?B?${evil}?=`],
  }));
  assert.equal(out.get('bcc'), undefined);
  assert.equal(out.get('reply-to'), 'zhang@example.com');
  assert.deepEqual(out.body, BODY);
});

test('垃圾或病毒：不发出任何邮件，不告警', async () => {
  for (const bad of [{ spam: 'FAIL' }, { virus: 'FAIL' }, { dmarc: 'FAIL', policy: 'reject' }]) {
    const t = setup();
    await t.handle(event(bad));
    assert.equal(t.attempts.length, 0);
    assert.deepEqual(t.alerts(), []);
  }
});

test('可疑邮件不转发：DMARC 校验失败但策略不是拒收的信照常转发', async () => {
  const t = setup();
  await t.handle(event({ dmarc: 'FAIL', policy: 'none' }));
  assert.equal(t.sent.length, 1);
});

test('扫描没有结论：不转发并告警', async () => {
  for (const bad of [{ spam: 'GRAY' }, { virus: 'PROCESSING_FAILED' }, { spam: 'DISABLED' }]) {
    const t = setup();
    await t.handle(event(bad));
    assert.equal(t.attempts.length, 0);
    assert.deepEqual(t.alerts(), ['verdict_unknown']);
  }
});

test('重复投递：已经转发成功的信不再发', async () => {
  const t = setup();
  await t.handle(event());
  await t.handle(event());
  assert.equal(t.sent.length, 1);
  assert.deepEqual(t.alerts(), []);
});

test('发送结果不明：超时或 5xx 后保留认领，重试不再发送并告警', async () => {
  for (const err of [sendError('TimeoutError'), sendError('InternalFailure', 500)]) {
    const t = setup({ sendErrors: [err] });
    await assert.rejects(t.handle(event()), { name: err.name });
    await t.handle(event());
    assert.equal(t.attempts.length, 1);
    assert.deepEqual(t.alerts(), ['unconfirmed']);
  }
});

test('发送失败：限流时放弃认领，重试后发出', async () => {
  for (const err of [sendError('TooManyRequestsException', 429), sendError('ThrottlingException', 400), sendError('LimitExceededException', 400)]) {
    const t = setup({ sendErrors: [err] });
    await assert.rejects(t.handle(event()), { name: err.name });
    await t.handle(event());
    assert.equal(t.sent.length, 1);
    assert.deepEqual(t.alerts(), []);
  }
});

test('超过上限：不发送、记为扣下并告警', async () => {
  const t = setup({ slots: false });
  await t.handle(event());
  assert.equal(t.attempts.length, 0);
  assert.equal(t.records.get('m1'), 'held');
  assert.deepEqual(t.alerts(), ['rate_limited']);
  await t.handle(event());
  assert.equal(t.attempts.length, 0);
});

test('退信与自动回复：不转发', async () => {
  const cases = [
    { ev: { source: '' } },
    { ev: { source: '<>' } },
    { ev: { source: 'MAILER-DAEMON@example.com' } },
    { ev: { source: 'postmaster@example.com' } },
    { header: 'Auto-Submitted: auto-replied (vacation)' },
  ];
  for (const { ev, header } of cases) {
    const t = setup({ raw: mail({ headers: ['From: zhang@example.com', ...(header ? [header] : [])] }) });
    await t.handle(event(ev));
    assert.equal(t.attempts.length, 0);
  }
  const t = setup({ raw: mail({ headers: ['From: zhang@example.com', 'Auto-Submitted: auto-generated'] }) });
  await t.handle(event());
  assert.equal(t.sent.length, 1);
});

test('转发信又绕回来：带转发标记或来自本链路地址的信不转发', async () => {
  const headers = [
    ['From: zhang@example.com', 'X-Curryxu-Forwarded: 1'],
    ['From: x <Forwarder@curryxu.com>'],
    ['From: zhang@example.com', 'From: support@curryxu.com'],
  ];
  for (const h of headers) {
    const t = setup({ raw: mail({ headers: h }) });
    await t.handle(event());
    assert.equal(t.attempts.length, 0);
  }
});

test('没有或有多个发件人：仍发一封，没有可用地址时不设回复地址', async () => {
  const none = setup({ raw: mail({ headers: ['Subject: x'] }) });
  await none.handle(event());
  assert.equal(none.sent.length, 1);
  const a = parse(none.sent[0]);
  assert.match(decodeWords(a.get('from')), /^未知发件人 经 support/);
  assert.equal(a.get('reply-to'), undefined);

  const b = forward(mail({ headers: ['From: a@example.com', 'From: b@example.com'] }));
  assert.match(decodeWords(b.get('from')), /^多个发件人/);
  assert.deepEqual(b.all('reply-to'), ['a@example.com']);
});

test('超大邮件：只读前 64 KB，发不含附件的短通知', async () => {
  const t = setup({ size: CONFIG.maxBytes + 1 });
  await t.handle(event());
  assert.deepEqual(t.reads, [['inbound/m1', 'bytes=0-65535']]);
  assert.equal(t.sent.length, 1);
  const out = parse(t.sent[0]);
  const text = Buffer.from(out.body.toString(), 'base64').toString('utf8');
  for (const part of ['张三', 'zhang@example.com', 'hello', String(CONFIG.maxBytes + 1), 's3://fake-bucket/inbound/m1']) {
    assert.ok(text.includes(part), part);
  }
  assert.doesNotMatch(text, /a\.bin/);
  assert.equal(out.get('reply-to'), 'zhang@example.com');
  assert.equal(out.get('x-curryxu-forwarded'), '1');
  assert.equal(t.records.get('m1'), 'sent');
  assert.deepEqual(t.alerts(), ['notice']);
});

test('异常邮件不丢信：超过 64 KB 但不超过上限的信读全文转发', async () => {
  const body = Buffer.alloc(100_000, 'a');
  const t = setup({ raw: mail({ body }) });
  await t.handle(event());
  assert.deepEqual(parse(t.sent[0]).body, body);
});

test('异常邮件不丢信：被发信服务拒收时改发通知', async () => {
  const t = setup({ sendErrors: [sendError('MessageRejected', 400)] });
  await t.handle(event());
  assert.equal(t.attempts.length, 2);
  assert.equal(t.sent.length, 1);
  assert.ok(Buffer.from(parse(t.sent[0]).body.toString(), 'base64').toString().includes('inbound/m1'));
  assert.equal(t.records.get('m1'), 'sent');
  assert.deepEqual(t.alerts(), ['notice']);
});

test('发送失败：通知也被明确拒收时放弃认领并抛错', async () => {
  const t = setup({ sendErrors: [sendError('MessageRejected', 400), sendError('MessageRejected', 400)] });
  await assert.rejects(t.handle(event()), { name: 'MessageRejected' });
  assert.equal(t.sent.length, 0);
  assert.equal(t.records.has('m1'), false);
});

test('发送失败：通知结果不明时保留认领，重试不再发送', async () => {
  const t = setup({ size: CONFIG.maxBytes + 1, sendErrors: [sendError('TimeoutError')] });
  await assert.rejects(t.handle(event()), { name: 'TimeoutError' });
  await t.handle(event());
  assert.equal(t.attempts.length, 1);
  assert.deepEqual(t.alerts(), ['unconfirmed']);
});

test('发送失败：读原信失败时放弃认领并抛错', async () => {
  const t = setup({ getError: sendError('NoSuchKey', 404) });
  await assert.rejects(t.handle(event()), { name: 'NoSuchKey' });
  assert.equal(t.records.has('m1'), false);
  assert.equal(t.attempts.length, 0);
});

test('日志不含个人信息：日志与抛出的错误里没有地址、主题、正文和错误消息', async () => {
  const t = setup({ sendErrors: [sendError('MessageRejected', 400), sendError('MessageRejected', 400)] });
  const err = await t.handle(event()).then(() => assert.fail('应当抛错'), (e) => e);
  const seen = JSON.stringify(t.logs) + err.message + err.stack;
  assert.doesNotMatch(seen, /@|hello|张三|你好|rejected /);
  for (const entry of t.logs) assert.equal(entry.messageId, 'm1');
});

test('原始 GBK / UTF-8 字节的头（国内邮箱常见）：主题与名字正确显示', () => {
  // 「张三」「测试」的 GBK 字节；第二个名字「乗」的尾字节是反斜杠
  const gbkName = Buffer.from([0xd5, 0xc5, 0xc8, 0xfd]);
  const gbkSubject = Buffer.from([0xb2, 0xe2, 0xca, 0xd4]);
  const cases = [
    [gbkName, gbkSubject, '张三'],
    [Buffer.from('张三'), Buffer.from('测试'), '张三'],
    [Buffer.from([0x81, 0x5c]), gbkSubject, '乗'],
  ];
  for (const [name, subject, expected] of cases) {
    const out = forward(mail({
      headers: [
        Buffer.concat([Buffer.from('From: "'), name, Buffer.from('" <zhang@example.com>')]),
        Buffer.concat([Buffer.from('Subject: '), subject]),
        Buffer.concat([Buffer.from('To: "'), name, Buffer.from('" <support@curryxu.com>')]),
      ],
    }));
    assert.equal(decodeWords(out.get('subject')), '测试');
    assert.ok(decodeWords(out.get('from')).startsWith(`${expected} (zhang@example.com)`));
    assert.equal(out.get('reply-to'), 'zhang@example.com');
  }
});

test('异常编码：GB2312 编码字、被拆开的多字节字符、未知字符集都不崩溃', () => {
  const bytes = Buffer.from('张');
  const word = (b) => `=?utf-8?B?${b.toString('base64')}?=`;
  const split = forward(mail({ headers: [`From: ${word(bytes.subarray(0, 2))} ${word(bytes.subarray(2))} <z@example.com>`] }));
  assert.match(decodeWords(split.get('from')), /^张 \(/);
  const gb = forward(mail({ headers: ['From: =?GB2312?Q?=D5=C5_=C8=FD?= <z@example.com>'] }));
  assert.match(decodeWords(gb.get('from')), /^张 三 \(/);
  const odd = forward(mail({ headers: ['From: =?x-nope?B?AAAA?= <z@example.com>', 'Subject: =?x-nope?Q?a?='] }));
  assert.equal(odd.get('reply-to'), 'z@example.com');
});

test('长的中文主题：折成多个不超长的编码字', () => {
  const subject = '很长的主题😀'.repeat(20);
  const raw = buildForward(mail({ headers: ['From: a@example.com', `Subject: ${subject}`] }), { from: CONFIG.fromAddress, to: CONFIG.forwardTo });
  for (const line of raw.toString('latin1').split('\r\n\r\n')[0].split('\r\n')) assert.ok(line.length <= 78, line);
  assert.equal(decodeWords(parse(raw).get('subject')), subject);
});

test('头部折行、只用 LF、裸 CR：不注入、不崩溃', () => {
  for (const eol of ['\r\n', '\n']) {
    const out = forward(mail({
      eol,
      headers: [
        `From: "Zhang"${eol} <zhang@example.com>`,
        `Subject: a${eol}\tb`,
        `References: <1@example.com>${eol} <2@example.com>`,
        'Date: now\rBcc: victim@example.com',
        'Content-Type: text/plain\r\r\nContent-Description: x\rBcc: victim@example.com\r\0',
      ],
    }));
    assert.equal(out.get('bcc'), undefined);
    assert.equal(out.get('reply-to'), 'zhang@example.com');
    assert.equal(out.get('subject'), 'a\tb');
    assert.equal(out.get('references'), '<1@example.com> <2@example.com>');
    assert.deepEqual(out.body, BODY);
  }
});

test('没有头体分隔空行：不注入、不崩溃，非邮件头的部分当作正文保留', () => {
  const out = forward(Buffer.from('From: zhang@example.com\r\nSubject: s\r\nthis is text\r\nBcc: victim@example.com'));
  assert.equal(out.get('bcc'), undefined);
  assert.equal(out.get('subject'), 's');
  assert.equal(out.body.toString(), 'this is text\r\nBcc: victim@example.com');
  for (const raw of ['', 'From: zhang@example.com', '\r\n', 'garbage', ' leading\r\n\r\nx']) {
    assert.doesNotThrow(() => forward(Buffer.from(raw)));
  }
});

test('发件人写法：回复地址取真实地址', () => {
  const cases = [
    ['"boss@evil.example" <real@example.com>', 'real@example.com'],
    ['"a <boss@evil.example>, x" <real@example.com>', 'real@example.com'],
    ['boss@evil.example (x) <real@example.com>', 'real@example.com'],
    ['(boss@evil.example) real@example.com', 'real@example.com'],
    ['real@example.com (Zhang (San), boss@evil.example)', 'real@example.com'],
    ['team: Zhang <real@example.com>, b@example.com;', 'real@example.com'],
  ];
  for (const [value, expected] of cases) {
    const out = forward(mail({ headers: [`From: ${value}`] }));
    assert.deepEqual(out.all('reply-to'), [expected], value);
  }
});

test('发件人写法：非 ASCII 地址、空组、不完整写法不设回复地址', () => {
  const values = [
    '张三 <张三@例子.公司>',
    'undisclosed-recipients:;',
    '"boss@evil.example"',
    '"unterminated <real@example.com>',
    '<a@example.com\r b@example.com>',
    '<>',
    '',
  ];
  for (const value of values) {
    const out = forward(mail({ headers: [`From: ${value}`] }));
    assert.equal(out.get('reply-to'), undefined, value);
  }
});

// 假 DynamoDB：只实现用到的两种条件
function fakeDynamo({ conflicts = 0 } = {}) {
  const items = new Map();
  const commands = {};
  for (const name of ['GetItemCommand', 'PutItemCommand', 'DeleteItemCommand']) {
    commands[name] = class { constructor(input) { this.name = name; this.input = input; } };
  }
  let left = conflicts;
  const fail = () => Object.assign(new Error('conflict'), { name: 'ConditionalCheckFailedException' });
  const client = {
    async send({ name, input }) {
      // 先让出事件循环，并发调用才会真的交错
      await new Promise(setImmediate);
      if (name === 'GetItemCommand') return { Item: structuredClone(items.get(input.Key.pk.S)) };
      if (name === 'DeleteItemCommand') { items.delete(input.Key.pk.S); return {}; }
      const pk = input.Item.pk.S;
      const old = items.get(pk);
      if (pk === 'window' && left > 0) { left -= 1; throw fail(); }
      if (input.ConditionExpression === 'attribute_not_exists(pk)' && old) throw fail();
      if (input.ConditionExpression === 'ver = :ver' && old?.ver.N !== input.ExpressionAttributeValues[':ver'].N) throw fail();
      items.set(pk, structuredClone(input.Item));
      return {};
    },
  };
  return { items, state: createState(client, commands, 'fake-table', 20) };
}

test('同一封信只转发一次：状态表认领、记录与放弃', async () => {
  const { items, state } = fakeDynamo();
  assert.equal(await state.claim('m1'), null);
  assert.equal(await state.claim('m1'), 'claimed');
  await state.mark('m1', 'sent');
  assert.equal(await state.claim('m1'), 'sent');
  const ttl = Number(items.get('msg#m1').ttl.N);
  assert.ok(Math.abs(ttl - (Date.now() / 1000 + 30 * 86400)) < 60);
  await state.release('m1');
  assert.equal(await state.claim('m1'), null);
});

test('超过上限 / 窗口过去后恢复：任意连续 60 分钟最多 20 封', async () => {
  const { state } = fakeDynamo();
  for (let i = 0; i < 20; i += 1) assert.equal(await state.takeSlot(NOW + i), true);
  assert.equal(await state.takeSlot(NOW + 20), false);
  assert.equal(await state.takeSlot(NOW + 3_600_000), false);
  assert.equal(await state.takeSlot(NOW + 3_600_001), true);
  assert.equal(await state.takeSlot(NOW + 7_300_000), true);
});

test('每小时转发上限：写冲突时重读重试，冲突不断则抛错', async () => {
  assert.equal(await fakeDynamo({ conflicts: 4 }).state.takeSlot(NOW), true);
  await assert.rejects(fakeDynamo({ conflicts: 100 }).state.takeSlot(NOW));
});

test('每小时转发上限：状态表冲突不断时不发送、放弃认领并抛错', async () => {
  const dynamo = fakeDynamo({ conflicts: 5 });
  const t = setup({ buildState: dynamo.state });
  await assert.rejects(t.handle(event()));
  assert.equal(t.attempts.length, 0);
  assert.equal(dynamo.items.has('msg#m1'), false);
  await t.handle(event());
  assert.equal(t.sent.length, 1);
});

const race = async (state) => (await Promise.allSettled(Array.from({ length: 30 }, () => state.takeSlot(NOW))))
  .filter((r) => r.value === true).length;

test('超过上限：空表起并发抢名额，放行数等于记录数且不超过 20', async () => {
  const { items, state } = fakeDynamo();
  const passed = await race(state);
  assert.equal(passed, items.get('window').sent.L.length);
  assert.ok(passed >= 1 && passed <= 20);
});

test('超过上限：只剩一个名额时并发抢，只放行一个', async () => {
  const { items, state } = fakeDynamo();
  for (let i = 0; i < 19; i += 1) await state.takeSlot(NOW);
  assert.equal(await race(state), 1);
  assert.equal(items.get('window').sent.L.length, 20);
});

test('异常邮件不丢信：邮件头后没有空行、后面才有，前面的正文不丢', () => {
  const out = forward(Buffer.from('From: z@example.com\r\nSubject: s\r\nI cannot log in, order 123\r\n\r\nsecond para'));
  assert.equal(out.body.toString(), 'I cannot log in, order 123\r\n\r\nsecond para');
  assert.equal(out.get('subject'), 's');
  const lead = forward(Buffer.from('junk before headers\r\nFrom: z@example.com\r\n\r\nbody'));
  assert.equal(lead.get('reply-to'), 'z@example.com');
  assert.equal(lead.body.toString(), 'body');
});

const noticeText = (raw) => Buffer.from(parse(raw).body.toString(), 'base64').toString('utf8');

test('异常邮件不丢信：邮件头超过 64 KB 时改发通知（含数 MB 的 From 与海量小头）', async () => {
  const cases = [
    [`From: ${'a@example.com, '.repeat(300_000)}`, 'Subject: s'],
    ['From: z@example.com', 'Subject: s', ...Array(200_000).fill('X-A: 1')],
  ];
  for (const headers of cases) {
    const t = setup({ raw: mail({ headers }) });
    await t.handle(event());
    assert.equal(t.sent.length, 1);
    assert.ok(t.sent[0].length < 4096);
    assert.ok(noticeText(t.sent[0]).includes('s3://fake-bucket/inbound/m1'));
    assert.deepEqual(t.alerts(), ['notice']);
    assert.equal(t.records.get('m1'), 'sent');
  }
});

test('超过上限：邮件头过大的信同样占名额', async () => {
  const t = setup({ raw: mail({ headers: ['From: z@example.com', ...Array(20_000).fill('X-A: 1')] }), slots: false });
  await t.handle(event());
  assert.equal(t.attempts.length, 0);
  assert.deepEqual(t.alerts(), ['rate_limited']);
});

test('不形成邮件循环：邮件头过大但前 64 KB 里有转发标记的信不发', async () => {
  const t = setup({ raw: mail({ headers: ['X-Curryxu-Forwarded: 1', ...Array(20_000).fill('X-A: 1')] }) });
  await t.handle(event());
  assert.equal(t.attempts.length, 0);
});

test('异常邮件不丢信：单个邮件头的值只解析前 8 KB', () => {
  const out = forward(mail({ headers: [`From: (${'a'.repeat(9000)}) z@example.com`] }));
  assert.equal(out.get('reply-to'), undefined);
});

test('发件人写法：名字里有不带引号的逗号，仍算一个发件人', () => {
  const out = forward(mail({ headers: ['From: Zhang, San <z@example.com>'] }));
  assert.equal(out.get('reply-to'), 'z@example.com');
  assert.doesNotMatch(decodeWords(out.get('from')), /多个发件人/);
});

test('异常邮件不丢信：只用裸 CR 换行的信改发通知，不发空信', async () => {
  const t = setup({ raw: Buffer.from('From: z@example.com\rSubject: s\r\rhello') });
  await t.handle(event());
  assert.equal(t.sent.length, 1);
  assert.ok(noticeText(t.sent[0]).includes('inbound/m1'));
  assert.deepEqual(t.alerts(), ['notice']);
});

test('邮件头注入：生成的文字去掉双向控制符', () => {
  const bidi = '\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069';
  const out = forward(mail({ headers: [`From: "ab${bidi}cd" <z@example.com>`, `Subject: 中${bidi}文`] }));
  assert.match(decodeWords(out.get('from')), /^abcd \(/);
  assert.equal(decodeWords(out.get('subject')), '中文');
});

// 用假 SDK 装载一份全新的 exports.handler
async function runLambda(t, extraEnv = {}) {
  const calls = [];
  const clients = {};
  const raw = mail();
  const sdk = (clientName, commandNames, reply) => {
    const module = {};
    for (const name of commandNames) {
      module[name] = class { constructor(input) { this.name = name; this.input = input; } };
    }
    module[clientName] = class {
      constructor(options) { clients[clientName] = options; }
      async send(command) { calls.push(command); return reply(command); }
    };
    return module;
  };
  const stubs = {
    '@aws-sdk/client-s3': sdk('S3Client', ['GetObjectCommand'], () => ({
      Body: { transformToByteArray: async () => raw },
      ContentRange: `bytes 0-${raw.length - 1}/${raw.length}`,
    })),
    '@aws-sdk/client-sesv2': sdk('SESv2Client', ['SendEmailCommand'], () => ({})),
    '@aws-sdk/client-dynamodb': sdk('DynamoDBClient', ['GetItemCommand', 'PutItemCommand', 'DeleteItemCommand'], () => ({})),
  };
  const load = Module._load;
  t.mock.method(Module, '_load', function stubbed(request, ...rest) {
    return stubs[request] ?? load.call(this, request, ...rest);
  });
  t.mock.method(console, 'log', () => {});
  const env = {
    BUCKET: 'fake-bucket', TABLE: 'fake-table', FORWARD_TO: 'owner@example.com',
    FROM_ADDRESS: 'forwarder@curryxu.com', CONFIG_SET: 'fake-set', ...extraEnv,
  };
  const before = { ...process.env };
  Object.assign(process.env, env);
  const path = require.resolve('../mail/index.js');
  delete require.cache[path];
  try {
    await require(path).handler(event());
  } finally {
    process.env = before;
    delete require.cache[path];
  }
  const sends = calls.filter((c) => c.name === 'SendEmailCommand').map((c) => c.input);
  const gets = calls.filter((c) => c.name === 'GetObjectCommand').map((c) => c.input);
  return { clients, sends, gets };
}

test('收件人固定：Lambda 入口只发给 FORWARD_TO，SDK 不自行重发', async (t) => {
  const { clients, sends, gets } = await runLambda(t);
  assert.equal(sends.length, 1);
  assert.deepEqual(sends[0].Destination, { ToAddresses: ['owner@example.com'] });
  assert.equal(sends[0].FromEmailAddress, 'forwarder@curryxu.com');
  assert.equal(sends[0].ConfigurationSetName, 'fake-set');
  assert.deepEqual(sends[0].EmailTags, [{ Name: 'mail-flow', Value: 'forward' }]);
  assert.equal(clients.SESv2Client.maxAttempts, 1);
  assert.deepEqual(parse(sends[0].Content.Raw.Data).all('to'), ['owner@example.com']);
  assert.deepEqual(gets.map((g) => [g.Bucket, g.Key, g.Range]), [['fake-bucket', 'inbound/m1', 'bytes=0-65535']]);
});

test('每小时转发上限：MAX_PER_HOUR=0 表示一封也不发', async (t) => {
  assert.equal((await runLambda(t, { MAX_PER_HOUR: '0' })).sends.length, 0);
});

test('每小时转发上限：MAX_PER_HOUR 为空或不是数字时按默认值', async (t) => {
  for (const value of ['', 'abc']) {
    assert.equal((await runLambda(t, { MAX_PER_HOUR: value })).sends.length, 1);
    t.mock.restoreAll();
  }
});
