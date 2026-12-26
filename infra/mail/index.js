'use strict';
// 客服来信转发。部署时整个文件内联进模板，所以只用内置模块和运行时自带的 SDK。

const SUPPORT = 'support@curryxu.com';
const MARKER = 'X-Curryxu-Forwarded';
// 邮件头再大就不解析了：512 MB 的函数扛不住数 MB 的地址列表
const HEAD_BYTES = 65536;
const HEAD_RANGE = `bytes=0-${HEAD_BYTES - 1}`;
const MAX_VALUE = 8192;
const HOUR = 3_600_000;
const KEEP_SECONDS = 30 * 86400;
const ASCII = /^[\x00-\x7f]*$/;
const ADDRESS = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

// 收信规则的 support@ 条件也匹配 support+标签@，判定前要先去掉标签
const unlabel = (address) => address.toLowerCase().replace(/^([^+@]*)\+[^@]*(@curryxu\.com)$/, '$1$2');

// 正则 [\r\n]+$ 遇到长串裸 CR 会平方级回溯
function stripEol(line) {
  let end = line.length;
  while (end && (line[end - 1] === '\r' || line[end - 1] === '\n')) end -= 1;
  return line.slice(0, end);
}

// 邮件头按 latin1 处理，字节原样进出
function splitMail(raw) {
  const cut = raw.length >= HEAD_BYTES;
  const text = raw.subarray(0, HEAD_BYTES).toString('latin1');
  const fields = [];
  let field = null;
  let end = null;
  for (let at = 0; at < text.length && end === null;) {
    const newline = text.indexOf('\n', at);
    // 被上限截断的半行不能当邮件头解析
    if (newline < 0 && cut) break;
    const next = newline < 0 ? text.length : newline + 1;
    const line = stripEol(text.slice(at, next));
    const start = /^([!-9;-~]+)[ \t]*:([\s\S]*)$/.exec(line);
    if (line === '') {
      end = next;
    } else if (start) {
      field = { name: start[1], key: start[1].toLowerCase(), lines: [start[2]] };
      fields.push(field);
    } else if (field && /^[ \t]/.test(line)) {
      field.lines.push(line);
    } else if (field) {
      // 漏了空行：从这里起就是正文，继续当邮件头解析会把它丢掉
      end = at;
    }
    at = next;
  }
  const body = raw.subarray(end ?? (fields.length ? raw.length : 0));
  // opaque：分不出完整的头和正文，原样转发会丢内容
  return { fields, body, opaque: end === null && (cut || body.length === 0) };
}

// 国内邮箱常直接写 GBK 字节
function decodeRaw(latin1) {
  const bytes = Buffer.from(latin1, 'latin1');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('gb18030').decode(bytes);
  }
}

const unfold = (field) => decodeRaw(field.lines.join('')).slice(0, MAX_VALUE).trim();

function decodeWords(text) {
  let out = '';
  let last = 0;
  let run = null;
  const flush = () => {
    if (!run) return;
    try {
      out += new TextDecoder(run.charset).decode(Buffer.concat(run.parts));
    } catch {
      out += run.source;
    }
    run = null;
  };
  for (const match of text.matchAll(/=\?([^?\s]+)\?([bBqQ])\?([^?]*)\?=/g)) {
    const [source, label, encoding, data] = match;
    const charset = label.split('*')[0].toLowerCase();
    const bytes = encoding.toLowerCase() === 'b'
      ? Buffer.from(data, 'base64')
      : Buffer.from(data.replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1');
    const gap = text.slice(last, match.index);
    const adjacent = run && /^\s*$/.test(gap);
    // 同一个多字节字符可能被拆进两个编码字，要拼好字节再解码
    if (adjacent && run.charset === charset) {
      run.parts.push(bytes);
      run.source += gap + source;
    } else {
      flush();
      if (!adjacent) out += gap;
      run = { charset, parts: [bytes], source };
    }
    last = match.index + source.length;
  }
  flush();
  return out + text.slice(last);
}

const BIDI = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const clean = (text, max) => Array.from(text.replace(BIDI, '').replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]+/g, ' ').trim()).slice(0, max).join('');

function encodeWords(text) {
  const chunks = [''];
  for (const char of text) {
    if (Buffer.byteLength(chunks.at(-1) + char) > 42) chunks.push('');
    chunks[chunks.length - 1] += char;
  }
  return chunks.map((c) => `=?UTF-8?B?${Buffer.from(c).toString('base64')}?=`).join('\r\n ');
}

// 只挑出地址和名字；引号、注释里的地址不能被当成发件地址
function parseAddresses(value) {
  const found = [];
  let phrase = '';
  let bare = '';
  let comment = '';
  let angle = null;
  let quoted = false;
  let depth = 0;
  const reset = () => {
    phrase = bare = comment = '';
    angle = null;
  };
  const flush = () => {
    if (angle !== null || bare.trim()) {
      found.push({ address: (angle ?? bare).trim(), name: (angle !== null && phrase.trim()) || comment.trim() });
    }
    reset();
  };
  for (let i = 0; i < value.length; i += 1) {
    const c = value[i];
    if (c === '\\' && (quoted || depth)) {
      const next = value[i += 1] ?? '';
      if (depth) comment += next;
      else {
        phrase += next;
        bare += c + next;
      }
    } else if (quoted) {
      bare += c;
      if (c === '"') quoted = false;
      else phrase += c;
    } else if (depth) {
      if (c === '(') depth += 1;
      if (c === ')') depth -= 1;
      if (depth) comment += c;
    } else if (c === '"') {
      quoted = true;
      bare += c;
    } else if (c === '(') {
      depth = 1;
    } else if (c === '<') {
      const end = value.indexOf('>', i + 1);
      const inside = value.slice(i + 1, end < 0 ? value.length : end);
      angle ??= inside;
      i = end < 0 ? value.length : end;
    } else if (c === ':' && angle === null) {
      reset();
    } else if (c === ',' || c === ';') {
      flush();
    } else {
      phrase += c;
      bare += c;
    }
  }
  flush();
  return found;
}

function describe(fields) {
  const parsed = fields.filter((f) => f.key === 'from').flatMap((f) => parseAddresses(unfold(f)));
  // 不带引号的「Zhang, San <…>」会多拆出一段没有地址的名字
  const addressed = parsed.filter((s) => s.address.includes('@'));
  const senders = addressed.length ? addressed : parsed;
  const address = senders[0]?.address ?? '';
  const name = senders.length > 1 ? '多个发件人' : clean(decodeWords(senders[0]?.name ?? ''), 100);
  const shown = clean(address, 254);
  const subjectField = fields.find((f) => f.key === 'subject');
  return {
    senders,
    label: name && shown ? `${name} (${shown})` : name || shown || '未知发件人',
    replyTo: address.length <= 254 && ADDRESS.test(address) ? address : null,
    subjectField,
    subject: (subjectField && clean(decodeWords(unfold(subjectField)), 300)) || '(无主题)',
  };
}

// 裸 CR 之类会被某些收件方当成换行，从而多出邮件头
function passThrough(name, field) {
  const [first, ...rest] = field.lines.map((l) => l.replace(/[\x00-\x08\x0a-\x1f\x7f]/g, ' '));
  return [`${name}:${first}`, ...rest.filter((l) => l.trim())].join('\r\n');
}

function commonHeaders(info, { from, to }, display) {
  return [
    `From: ${encodeWords(display)}\r\n <${from}>`,
    `To: ${to}`,
    ...(info.replyTo ? [`Reply-To: ${info.replyTo}`] : []),
    `${MARKER}: 1`,
  ];
}

const assemble = (headers, body) => Buffer.concat([Buffer.from(`${headers.join('\r\n')}\r\n\r\n`, 'latin1'), body]);

function buildForward(raw, addresses) {
  const { fields, body } = splitMail(raw);
  const info = describe(fields);
  const headers = commonHeaders(info, addresses, `${info.label} 经 support`);
  const { subjectField } = info;
  headers.push(subjectField && unfold(subjectField) && ASCII.test(subjectField.lines.join(''))
    ? passThrough('Subject', subjectField)
    : `Subject: ${encodeWords(info.subject)}`);
  const seen = new Set();
  for (const field of fields) {
    const { key } = field;
    if (key === 'to' || key === 'cc') {
      const name = `X-Original-${key === 'to' ? 'To' : 'Cc'}`;
      headers.push(ASCII.test(field.lines.join(''))
        ? passThrough(name, field)
        : `${name}: ${encodeWords(clean(decodeWords(unfold(field)), 1000))}`);
    } else if ((['date', 'in-reply-to', 'references', 'mime-version'].includes(key) || key.startsWith('content-')) && !seen.has(key)) {
      seen.add(key);
      headers.push(passThrough(field.name, field));
    }
  }
  return assemble(headers, body);
}

function buildNotice(raw, addresses, { size, location }) {
  const info = describe(splitMail(raw).fields);
  const text = [
    '这封客服来信没能原样转发（过大、格式异常，或被发信服务拒收）。原信保存 30 天。',
    '',
    `发件人：${info.label}`,
    `主题：${info.subject}`,
    `大小：${size} 字节`,
    `原信位置：${location}`,
  ].join('\r\n');
  const headers = commonHeaders(info, addresses, 'curryxu 收信通知');
  headers.push(
    `Subject: ${encodeWords(`[未直接转发] ${info.subject}`)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
  );
  return assemble(headers, Buffer.from(Buffer.from(text).toString('base64').replace(/.{76}/g, '$&\r\n')));
}

const isThrottle = (err) => /Throttl|TooManyRequests|LimitExceeded/.test(err.name) || err.$metadata?.httpStatusCode === 429;
const isClientError = (err) => err.$metadata?.httpStatusCode >= 400 && err.$metadata.httpStatusCode < 500;

function isLoop(raw, config) {
  const { fields } = splitMail(raw);
  const own = [SUPPORT, config.fromAddress.toLowerCase()];
  return fields.some((f) => f.key === MARKER.toLowerCase()
      || (f.key === 'auto-submitted' && unfold(f).toLowerCase().startsWith('auto-replied')))
    || describe(fields).senders.some((s) => own.includes(unlabel(s.address)));
}

function createHandler(deps, config) {
  async function handle({ mail, receipt }) {
    const { messageId } = mail;
    const log = (reason, extra) => deps.log({ messageId, reason, ...extra });
    const alert = (reason) => deps.log({ alert: 'MAIL_ALERT', reason, messageId });
    // 只有 support 规则会调到这里，对不上说明规则或匹配逻辑有问题，不能无声丢掉
    if (!receipt.recipients.some((r) => unlabel(r) === SUPPORT)) return alert('recipient_mismatch');

    const verdicts = {
      spam: receipt.spamVerdict?.status,
      virus: receipt.virusVerdict?.status,
      dmarc: receipt.dmarcVerdict?.status,
    };
    log('received', { verdicts });
    const scans = [verdicts.spam, verdicts.virus];
    if (scans.some((v) => v !== 'PASS')) {
      if (scans.includes('FAIL')) log('held_scan');
      else alert('verdict_unknown');
      return;
    }
    if (verdicts.dmarc === 'FAIL' && receipt.dmarcPolicy?.toLowerCase() === 'reject') return log('held_dmarc');
    const envelope = (mail.source ?? '').replace(/[<>\s]/g, '').split('@')[0].toLowerCase();
    if (['', 'mailer-daemon', 'postmaster'].includes(envelope)) return log('held_loop');

    // 认领必须在读信之前：读失败时的 release 才只会删掉自己的记录
    const existing = await deps.state.claim(messageId);
    if (existing === 'claimed') return alert('unconfirmed');
    if (existing) return log(`duplicate_${existing}`);

    const release = () => deps.state.release(messageId);
    const addresses = { from: config.fromAddress, to: SUPPORT };
    const key = `inbound/${messageId}`;
    let notice;
    let forward;
    try {
      const head = await deps.getMail(key, HEAD_RANGE);
      const oversize = head.size > config.maxBytes;
      const full = oversize || head.size <= head.body.length ? head : await deps.getMail(key);
      if (isLoop(full.body, config)) {
        await deps.state.mark(messageId, 'held');
        return log('held_loop');
      }
      if (!await deps.state.takeSlot(deps.now())) {
        alert('rate_limited');
        await deps.state.mark(messageId, 'held');
        return;
      }
      notice = () => buildNotice(head.body, addresses, { size: head.size, location: `s3://${config.bucket}/${key}` });
      forward = oversize || splitMail(full.body).opaque ? null : buildForward(full.body, addresses);
    } catch (err) {
      await release();
      throw err;
    }

    // 只有确定没发出去的错误才放弃认领；超时和 5xx 可能已经发出
    let noticed = !forward;
    try {
      await deps.send(forward ?? notice());
    } catch (err) {
      if (isThrottle(err) || (noticed && isClientError(err))) await release();
      if (noticed || isThrottle(err) || !isClientError(err)) throw err;
      log('rejected', { error: err.name });
      noticed = true;
      try {
        await deps.send(notice());
      } catch (second) {
        if (isThrottle(second) || isClientError(second)) await release();
        throw second;
      }
    }
    if (noticed) alert('notice');
    else log('forwarded');
    await deps.state.mark(messageId, 'sent');
  }

  return async (event) => {
    for (const record of event.Records ?? []) {
      try {
        await handle(record.ses);
      } catch (err) {
        deps.log({ messageId: record.ses.mail.messageId, reason: 'failed', error: err.name });
        // 运行时会把抛出的错误写进日志，而 SDK 的错误消息可能带邮箱地址
        const safe = new Error(err.name);
        safe.name = err.name;
        throw safe;
      }
    }
  };
}

function createState(client, commands, table, maxPerHour) {
  const { GetItemCommand, PutItemCommand, DeleteItemCommand } = commands;
  const ttl = () => ({ N: String(Math.floor(Date.now() / 1000) + KEEP_SECONDS) });
  const key = (pk) => ({ pk: { S: pk } });
  const get = async (pk) => (await client.send(new GetItemCommand({ TableName: table, Key: key(pk), ConsistentRead: true }))).Item;
  const put = (item, condition) => client.send(new PutItemCommand({ TableName: table, Item: { ...item, ttl: ttl() }, ...condition }));
  const conflict = (err) => {
    if (err.name !== 'ConditionalCheckFailedException') throw err;
  };
  const busy = () => Object.assign(new Error('state_conflict'), { name: 'StateConflict' });
  const record = (id, status) => ({ ...key(`msg#${id}`), status: { S: status } });

  return {
    async claim(id) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await put(record(id, 'claimed'), { ConditionExpression: 'attribute_not_exists(pk)' });
          return null;
        } catch (err) {
          conflict(err);
        }
        const item = await get(`msg#${id}`);
        if (item) return item.status.S;
      }
      throw busy();
    },
    async mark(id, status) {
      await put(record(id, status));
    },
    async release(id) {
      await client.send(new DeleteItemCommand({ TableName: table, Key: key(`msg#${id}`) }));
    },
    async takeSlot(now) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const item = await get('window');
        const recent = (item?.sent.L ?? []).filter((t) => Number(t.N) >= now - HOUR);
        if (recent.length >= maxPerHour) return false;
        const next = { ...key('window'), sent: { L: [...recent, { N: String(now) }] }, ver: { N: String(Number(item?.ver.N ?? 0) + 1) } };
        try {
          await put(next, item
            ? { ConditionExpression: 'ver = :ver', ExpressionAttributeValues: { ':ver': item.ver } }
            : { ConditionExpression: 'attribute_not_exists(pk)' });
          return true;
        } catch (err) {
          conflict(err);
        }
      }
      throw busy();
    },
  };
}

function awsHandler(env) {
  const s3Sdk = require('@aws-sdk/client-s3');
  const sesSdk = require('@aws-sdk/client-sesv2');
  const dynamo = require('@aws-sdk/client-dynamodb');
  const options = { requestHandler: { connectionTimeout: 3000, requestTimeout: 15000, throwOnRequestTimeout: true, socketTimeout: 15000 } };
  const s3 = new s3Sdk.S3Client(options);
  // SDK 自己重试发信可能发出两封
  const ses = new sesSdk.SESv2Client({ ...options, maxAttempts: 1 });
  // 0 是有效值（停发），只有没填或不是数字才用默认值
  const number = (value, fallback) => (value?.trim() && Number.isFinite(Number(value)) ? Number(value) : fallback);
  const deps = {
    async getMail(key, range) {
      const res = await s3.send(new s3Sdk.GetObjectCommand({ Bucket: env.BUCKET, Key: key, Range: range }));
      const body = Buffer.from(await res.Body.transformToByteArray());
      return { body, size: res.ContentRange ? Number(res.ContentRange.split('/')[1]) : res.ContentLength };
    },
    async send(raw) {
      await ses.send(new sesSdk.SendEmailCommand({
        FromEmailAddress: env.FROM_ADDRESS,
        Destination: { ToAddresses: [env.FORWARD_TO] },
        Content: { Raw: { Data: raw } },
        ConfigurationSetName: env.CONFIG_SET,
        EmailTags: [{ Name: 'mail-flow', Value: 'forward' }],
      }));
    },
    state: createState(new dynamo.DynamoDBClient(options), dynamo, env.TABLE, number(env.MAX_PER_HOUR, 20)),
    log: (entry) => console.log(JSON.stringify(entry)),
    now: Date.now,
  };
  return createHandler(deps, {
    bucket: env.BUCKET,
    fromAddress: env.FROM_ADDRESS,
    maxBytes: number(env.MAX_FORWARD_BYTES, 10485760),
  });
}

let cached;
exports.handler = async (event) => {
  cached ??= awsHandler(process.env);
  await cached(event);
};
exports.buildForward = buildForward;
exports.createHandler = createHandler;
exports.createState = createState;
