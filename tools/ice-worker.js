/* 마니또 중계(TURN) 열쇠 발급 서버 — Cloudflare Worker
   학생 태블릿과 선생님 컴퓨터가 학교망 때문에 직접 연결되지 못할 때 쓰는 「중계 서버」 접속 정보를 짧은 시간만 쓸 수 있게 만들어 줘요.
   - 비밀 값(TURN_KEY_ID, TURN_KEY_API_TOKEN)은 이 서버 안에만 있고 앱 파일에는 들어가지 않아요.
   - 학생 이름·기록은 이 서버로 오지 않아요(WebRTC가 암호화해 중계만 해요).
   - 설정 방법은 docs/TURN.md */
const ALLOW = ['https://kg4909-design.github.io'];   // 이 주소에서 연 앱만 받을 수 있어요
const TTL = 6 * 3600;                                // 발급한 정보는 6시간 동안만 써요
let cache = null, cacheAt = 0;                       // 30분 동안은 같은 정보를 다시 써서 Cloudflare 호출을 줄여요

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const ok = ALLOW.includes(origin);
    const cors = { 'Access-Control-Allow-Origin': ok ? origin : ALLOW[0], 'Vary': 'Origin', 'Cache-Control': 'no-store' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } });
    const url = new URL(request.url);
    if (url.pathname !== '/ice' || request.method !== 'GET') return new Response('not found', { status: 404, headers: cors });
    if (origin && !ok) return new Response('forbidden', { status: 403, headers: cors });   // 허용하지 않은 웹사이트
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return new Response('not configured', { status: 503, headers: cors });
    if (cache && Date.now() - cacheAt < 30 * 60 * 1000) return Response.json(cache, { headers: cors });
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL, customIdentifier: 'manitto' }),
    });
    if (!r.ok) return new Response('failed', { status: 502, headers: cors });
    const j = await r.json();
    if (!j || !Array.isArray(j.iceServers)) return new Response('failed', { status: 502, headers: cors });
    cache = { iceServers: j.iceServers }; cacheAt = Date.now();
    return Response.json(cache, { headers: cors });
  },
};
