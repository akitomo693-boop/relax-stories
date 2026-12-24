import {
  LIMITS,
  STORY_LIMITS,
  blockedByWords,
  isUserStoryId,
  parsePost,
  parseUserStory,
  parseUserStoryDelete,
  parseVote,
} from './validate.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (
    req.headers.get('cf-connecting-ip')
    ?? req.headers.get('x-real-ip')
    ?? forwarded
    ?? 'unknown'
  );
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

const REST_LOG_BODY_LIMIT = 2000;

function restResource(path: string): string {
  return path.split('?')[0] ?? path;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function logRestFailure(path: string, method: string, response: Response): Promise<void> {
  let body = '';
  try {
    body = await response.clone().text();
  } catch (error) {
    console.error(JSON.stringify({
      event: 'community_post_rest_body_read_failed',
      method,
      resource: restResource(path),
      status: response.status,
      message: errorMessage(error),
    }));
    return;
  }
  if (body.length > REST_LOG_BODY_LIMIT) {
    body = `${body.slice(0, REST_LOG_BODY_LIMIT)}…`;
  }
  console.error(JSON.stringify({
    event: 'community_post_rest_failed',
    method,
    resource: restResource(path),
    status: response.status,
    body,
  }));
}

async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  const base = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!base || !key) throw new Error('missing supabase env');
  const method = (init.method ?? 'GET').toUpperCase();
  const response = await fetch(`${base}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) await logRestFailure(path, method, response);
  return response;
}

async function verifyTurnstile(token: string, ip: string): Promise<boolean> {
  const secret = Deno.env.get('TURNSTILE_SECRET_KEY');
  if (!secret || !token) return false;
  const body = new URLSearchParams({ secret, response: token, remoteip: ip });
  const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
  });
  if (!response.ok) return false;
  const result = await response.json();
  return result.success === true;
}

async function countSince(table: string, ipHash: string, since: string): Promise<number> {
  const response = await rest(
    `${table}?ip_hash=eq.${ipHash}&created_at=gte.${encodeURIComponent(since)}&select=id&limit=120`,
  );
  if (!response.ok) throw new Error('rate lookup failed');
  const rows = await response.json();
  return Array.isArray(rows) ? rows.length : 0;
}

async function voteCounts(
  targetType: string,
  targetId: string,
): Promise<{ good: number; bad: number; good24h: number }> {
  const response = await rest(
    `vote_counts_public?target_type=eq.${targetType}&target_id=eq.${encodeURIComponent(targetId)}&select=good_count,bad_count,good_count_24h&limit=1`,
  );
  if (!response.ok) throw new Error('count lookup failed');
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  return {
    good: row?.good_count ?? 0,
    bad: row?.bad_count ?? 0,
    good24h: row?.good_count_24h ?? 0,
  };
}

async function targetExists(targetType: string, targetId: string): Promise<boolean> {
  if (targetType === 'story') {
    if (!isUserStoryId(targetId)) return true;
    const response = await rest(`user_stories?id=eq.${encodeURIComponent(targetId)}&select=id&limit=1`);
    if (!response.ok) throw new Error('target lookup failed');
    const rows = await response.json();
    return Array.isArray(rows) && rows.length > 0;
  }
  const table = targetType === 'thread' ? 'threads' : targetType === 'reply' ? 'replies' : 'story_comments';
  const response = await rest(`${table}?id=eq.${targetId}&select=id&limit=1`);
  if (!response.ok) throw new Error('target lookup failed');
  const rows = await response.json();
  return Array.isArray(rows) && rows.length > 0;
}

function hashesMatch(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function randomToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function handleUserStoryDelete(payload: Record<string, unknown>): Promise<Response> {
  const parsed = parseUserStoryDelete(payload);
  if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400);
  const salt = Deno.env.get('IP_HASH_SALT');
  if (!salt) return json({ ok: false, error: 'サーバーの設定がまだ終わっていません。' }, 500);

  const lookup = await rest(
    `user_stories?id=eq.${encodeURIComponent(parsed.value.storyId)}&select=id,delete_token_hash&limit=1`,
  );
  if (!lookup.ok) throw new Error('story lookup failed');
  const rows = await lookup.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || typeof row.delete_token_hash !== 'string') {
    return json({ ok: false, error: '作品が見つかりません。' }, 404);
  }
  const tokenHash = await sha256(`${salt}:delete:${parsed.value.deleteToken}`);
  if (!hashesMatch(tokenHash, row.delete_token_hash)) {
    return json({ ok: false, error: 'このブラウザからは削除できません。' }, 403);
  }

  const storyId = encodeURIComponent(parsed.value.storyId);
  const commentsResponse = await rest(`story_comments?story_id=eq.${storyId}&select=id&limit=200`);
  if (commentsResponse.ok) {
    const comments = await commentsResponse.json();
    const commentIds = Array.isArray(comments)
      ? comments.map((row: { id?: string }) => row.id).filter((id: string | undefined): id is string => Boolean(id))
      : [];
    if (commentIds.length > 0) {
      await rest(`votes?target_type=eq.story_comment&target_id=in.(${commentIds.join(',')})`, {
        method: 'DELETE',
        headers: { Prefer: 'return=minimal' },
      });
    }
  }
  await rest(`story_comments?story_id=eq.${storyId}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  await rest(`votes?target_type=eq.story&target_id=eq.${storyId}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
  const removed = await rest(`user_stories?id=eq.${storyId}`, {
    method: 'DELETE',
    headers: { Prefer: 'return=minimal' },
  });
  if (!removed.ok) throw new Error('story delete failed');
  return json({ ok: true, id: parsed.value.storyId });
}

async function handleUserStory(req: Request, payload: Record<string, unknown>): Promise<Response> {
  const salt = Deno.env.get('IP_HASH_SALT');
  if (!salt || !Deno.env.get('TURNSTILE_SECRET_KEY')) {
    return json({ ok: false, error: 'サーバーの設定がまだ終わっていません。' }, 500);
  }
  const parsed = parseUserStory(payload);
  if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400);

  const token = typeof payload.turnstileToken === 'string' ? payload.turnstileToken : '';
  const ip = clientIp(req);
  if (!(await verifyTurnstile(token, ip))) {
    return json({ ok: false, error: '確認ができませんでした。もう一度お試しください。' }, 403);
  }

  const wordsResponse = await rest('ng_words?select=word');
  if (!wordsResponse.ok) throw new Error('ng lookup failed');
  const words = ((await wordsResponse.json()) as { word: string }[]).map((row) => row.word);
  const story = parsed.value;
  const blocked = blockedByWords([story.author, story.title, story.summary, story.body], words);
  if (blocked) return json({ ok: false, error: '使えない言葉が含まれています。' }, 400);

  const ipHash = await sha256(`${salt}:${ip}`);
  const now = Date.now();
  const recent = await countSince('post_log', ipHash, new Date(now - STORY_LIMITS.minIntervalMs).toISOString());
  if (recent > 0) {
    return json({ ok: false, error: '送信が続いています。少し待ってからもう一度どうぞ。' }, 429);
  }
  const dailyStories = await rest(
    `user_stories?ip_hash=eq.${ipHash}&created_at=gte.${encodeURIComponent(new Date(now - 86_400_000).toISOString())}&select=id&limit=20`,
  );
  if (!dailyStories.ok) throw new Error('story rate lookup failed');
  const dailyRows = await dailyStories.json();
  if (Array.isArray(dailyRows) && dailyRows.length >= STORY_LIMITS.maxPerDay) {
    return json({ ok: false, error: '今日はこれ以上投稿できません。明日またどうぞ。' }, 429);
  }

  const logged = await rest('post_log', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ ip_hash: ipHash }),
  });
  if (!logged.ok) throw new Error('log insert failed');

  const id = `u-${crypto.randomUUID()}`;
  const deleteToken = randomToken();
  const deleteTokenHash = await sha256(`${salt}:delete:${deleteToken}`);
  const created = await rest('user_stories', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      id,
      title: story.title,
      author: story.author,
      summary: story.summary,
      body: story.body,
      genre: story.genre,
      tags: story.tags,
      ip_hash: ipHash,
      delete_token_hash: deleteTokenHash,
    }),
  });
  if (!created.ok) throw new Error('story insert failed');
  const rows = await created.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  return json({
    ok: true,
    id: row?.id ?? id,
    title: row?.title ?? story.title,
    author: row?.author ?? story.author,
    created_at: row?.created_at ?? new Date().toISOString(),
    delete_token: deleteToken,
  });
}

async function handleVote(req: Request, payload: Record<string, unknown>): Promise<Response> {
  const salt = Deno.env.get('IP_HASH_SALT');
  if (!salt) return json({ ok: false, error: 'サーバーの設定がまだ終わっていません。' }, 500);
  const parsed = parseVote(payload);
  if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400);
  const vote = parsed.value;
  if (!(await targetExists(vote.targetType, vote.targetId))) {
    return json({ ok: false, error: '投票先が見つかりません。' }, 404);
  }

  const ip = clientIp(req);
  const ipHash = await sha256(`${salt}:ip:${ip}`);
  const visitorHash = await sha256(`${salt}:visitor:${vote.visitorId}`);
  const now = Date.now();
  const burst = await countSince('vote_log', ipHash, new Date(now - LIMITS.voteBurstMs).toISOString());
  if (burst >= LIMITS.voteBurstMax) {
    return json({ ok: false, error: '投票が続いています。少し待ってからもう一度どうぞ。' }, 429);
  }
  const windowed = await countSince('vote_log', ipHash, new Date(now - LIMITS.voteWindowMs).toISOString());
  if (windowed >= LIMITS.voteWindowMax) {
    return json({ ok: false, error: '今日はこれ以上投票できません。時間をおいてどうぞ。' }, 429);
  }

  const logged = await rest('vote_log', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ ip_hash: ipHash }),
  });
  if (!logged.ok) throw new Error('vote log failed');

  const filter = `target_type=eq.${vote.targetType}&target_id=eq.${encodeURIComponent(vote.targetId)}`;
  const mineResponse = await rest(`${'votes'}?${filter}&visitor_hash=eq.${visitorHash}&select=id&limit=1`);
  if (!mineResponse.ok) throw new Error('vote lookup failed');
  const mine = await mineResponse.json();
  const mineId = Array.isArray(mine) && mine[0] ? mine[0].id : null;

  if (!mineId) {
    const ipResponse = await rest(`${'votes'}?${filter}&ip_hash=eq.${ipHash}&select=id&limit=1`);
    if (!ipResponse.ok) throw new Error('vote ip lookup failed');
    const byIp = await ipResponse.json();
    if (Array.isArray(byIp) && byIp.length > 0) {
      return json({ ok: false, error: 'この接続からは、すでに投票しています。' }, 409);
    }
  }

  if (vote.value === 0) {
    if (mineId) {
      const removed = await rest(`votes?id=eq.${mineId}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
      if (!removed.ok) throw new Error('vote delete failed');
    }
  } else if (mineId) {
    const updated = await rest(`votes?id=eq.${mineId}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ value: vote.value, ip_hash: ipHash, updated_at: new Date().toISOString() }),
    });
    if (!updated.ok) throw new Error('vote update failed');
  } else {
    const created = await rest('votes', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        target_type: vote.targetType,
        target_id: vote.targetId,
        visitor_hash: visitorHash,
        ip_hash: ipHash,
        value: vote.value,
      }),
    });
    if (!created.ok) throw new Error('vote insert failed');
  }

  const counts = await voteCounts(vote.targetType, vote.targetId);
  return json({
    ok: true,
    value: vote.value,
    good: counts.good,
    bad: counts.bad,
    good24h: counts.good24h,
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ ok: false, error: '送信方法が違います。' }, 405);

  try {
    const salt = Deno.env.get('IP_HASH_SALT');
    if (!salt || !Deno.env.get('TURNSTILE_SECRET_KEY')) {
      return json({ ok: false, error: 'サーバーの設定がまだ終わっていません。' }, 500);
    }

    const payload = await req.json() as Record<string, unknown>;
    if (payload.kind === 'vote') return await handleVote(req, payload);
    if (payload.kind === 'user_story_delete') return await handleUserStoryDelete(payload);
    if (payload.kind === 'user_story') return await handleUserStory(req, payload);
    const parsed = parsePost(payload);
    if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400);

    const token = typeof payload.turnstileToken === 'string' ? payload.turnstileToken : '';
    const ip = clientIp(req);
    if (!(await verifyTurnstile(token, ip))) {
      return json({ ok: false, error: '確認ができませんでした。もう一度お試しください。' }, 403);
    }

    const wordsResponse = await rest('ng_words?select=word');
    if (!wordsResponse.ok) throw new Error('ng lookup failed');
    const words = ((await wordsResponse.json()) as { word: string }[]).map((row) => row.word);
    const post = parsed.value;
    const blocked = blockedByWords(
      [post.nickname, post.body, post.title ?? ''],
      words,
    );
    if (blocked) return json({ ok: false, error: '使えない言葉が含まれています。' }, 400);

    const ipHash = await sha256(`${salt}:${ip}`);
    const now = Date.now();
    const recent = await countSince('post_log', ipHash, new Date(now - LIMITS.minIntervalMs).toISOString());
    if (recent > 0) {
      return json({ ok: false, error: '送信が続いています。少し待ってからもう一度どうぞ。' }, 429);
    }
    const daily = await countSince('post_log', ipHash, new Date(now - 86_400_000).toISOString());
    if (daily >= LIMITS.maxPerDay) {
      return json({ ok: false, error: '今日はこれ以上書き込めません。明日またどうぞ。' }, 429);
    }

    const logged = await rest('post_log', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ ip_hash: ipHash }),
    });
    if (!logged.ok) throw new Error('log insert failed');

    if (post.kind === 'thread') {
      const created = await rest('threads', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          title: post.title,
          nickname: post.nickname,
          body: post.body,
          ip_hash: ipHash,
        }),
      });
      if (!created.ok) throw new Error('thread insert failed');
      const rows = await created.json();
      return json({ ok: true, id: rows[0]?.id });
    }

    if (post.kind === 'reply') {
      const created = await rest('replies', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          thread_id: post.threadId,
          nickname: post.nickname,
          body: post.body,
          ip_hash: ipHash,
        }),
      });
      if (!created.ok) return json({ ok: false, error: 'スレッドが見つかりません。' }, 404);
      await rest(`threads?id=eq.${post.threadId}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ last_active_at: new Date().toISOString() }),
      });
      const rows = await created.json();
      return json({ ok: true, id: rows[0]?.id });
    }

    const created = await rest('story_comments', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        story_id: post.storyId,
        nickname: post.nickname,
        body: post.body,
        ip_hash: ipHash,
      }),
    });
    if (!created.ok) throw new Error('comment insert failed');
    const rows = await created.json();
    return json({ ok: true, id: rows[0]?.id });
  } catch (error) {
    console.error(JSON.stringify({
      event: 'community_post_unhandled_error',
      name: error instanceof Error ? error.name : typeof error,
      message: errorMessage(error),
    }));
    return json({ ok: false, error: '送信できませんでした。時間をおいてもう一度どうぞ。' }, 500);
  }
});
