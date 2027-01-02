import { GQL_CHECK_LOGIN, GQL_COMMENT_LIST, GQL_PROFILE_PHOTO_LIST, GQL_SEARCH_PHOTO, GQL_SEARCH_USER, GQL_USER_INFO, GQL_VIDEO_DETAIL } from "./queries";

const ORIGIN = "https://www.kuaishou.com";
const HOST = "www.kuaishou.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const CAPABILITIES = {
  "flare.datasource.timeline/v1": ["page"],
  "flare.datasource.profile/v1": ["byId", "byHandle", "timeline"],
  "flare.datasource.post/v1": ["detail", "context"],
  "flare.datasource.relation/v1": ["state", "mutate"],
  "flare.datasource.search/v1": ["searchPage"],
};
const STORE = "kuaishouFollowing";

type Cookie = { name: string; value: string };
type FollowUser = { id: string; name: string; avatar?: string };

function fail(code: string, key: string, message: string): never {
  void key;
  throw flare.error({ code: code as any, message: { value: message } } as any);
}
function asObj(v: unknown): Record<string, any> | undefined {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, any>) : undefined;
}
function arr(v: unknown): any[] { return Array.isArray(v) ? v : []; }
function str(v: unknown): string { return typeof v === "string" ? v : v == null ? "" : String(v); }
function numeric(v: any): number | undefined { const n = Number(v); return Number.isFinite(n) ? n : undefined; }
function https(v: unknown): string | undefined { const s = str(v); return s.startsWith("https://") ? s : s.startsWith("//") ? "https:" + s : undefined; }
function cookiesFromCredential(raw: unknown): Cookie[] {
  const obj = asObj(raw);
  return arr(obj?.cookies).map(asObj).filter(Boolean).map((c: any) => ({ name: str(c.name), value: str(c.value) })).filter((c) => c.name && c.value);
}
function cookieValue(cookies: Cookie[], name: string): string {
  return cookies.find((c) => c.name === name)?.value || "";
}
function parseCookieString(raw: string): Cookie[] {
  const out: Cookie[] = [];
  const seen = new Set<string>();
  for (const part of String(raw).split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!name || !value || seen.has(name)) continue;
    seen.add(name);
    out.push({ name, value });
  }
  return out;
}
async function readSession(context: PluginInvocationContextV1): Promise<Cookie[]> {
  if (context.scope !== "account" || !context.credentialAvailable) return [];
  try { return cookiesFromCredential(await flare.credential.read()); } catch { return []; }
}
async function updateCookies(headers: Record<string, string[]>, context: PluginInvocationContextV1): Promise<void> {
  if (context.scope !== "account" || !context.credentialAvailable) return;
  try {
    const updates: Cookie[] = [];
    for (const [k, vals] of Object.entries(headers || {})) {
      if (k.toLowerCase() !== "set-cookie") continue;
      for (const line of vals) {
        const m = /^([^=;\s]+)=([^;]*)/.exec(line);
        if (m && m[1] && m[2]) updates.push({ name: m[1], value: m[2] });
      }
    }
    if (!updates.length) return;
    const existing = cookiesFromCredential(await flare.credential.read());
    const map = new Map(existing.map((c) => [c.name, c.value]));
    for (const c of updates) map.set(c.name, c.value);
    await flare.credential.replace({ cookies: [...map.entries()].map(([name, value]) => ({ name, value })) });
  } catch { /* best effort */ }
}

const ENRICH_COOKIE_NAMES = new Set([
  "kuaishou.server.web_st", "kuaishou.server.web_ph", "kuaishou.server.webday7_st", "kuaishou.server.webday7_ph", "kwssectoken", "kwscode", "kuaishou.web.cp.api_ph", "kuaishou.web.cp.api_st",
  "kuaishou.web.api_ph", "kuaishou.web.api_st", "kuaishou.server.web.at", "passToken", "userId",
  "kwfv1", "kpf", "clientid", "did", "ttwid", "kpn", "kst", "ks_st", "kuaishou.web.st",
]);
function mergeSetCookies(map: Map<string, string>, headers: any): void {
  for (const [k, vals] of Object.entries(headers || {})) {
    if (k.toLowerCase() !== "set-cookie") continue;
    const lines: any[] = Array.isArray(vals) ? vals : [vals];
    for (const line of lines) {
      const m = /^([^=;\s]+)=([^;]*)/.exec(String(line));
      if (!m || !m[1] || !m[2]) continue;
      if (!ENRICH_COOKIE_NAMES.has(m[1])) continue;
      if (!/^[\x21\x23-\x2b\x2d-\x3a\x3c-\x7e]+$/.test(m[2])) continue;
      map.set(m[1], m[2]);
    }
  }
}
function mapToCookies(map: Map<string, string>): Cookie[] {
  return [...map.entries()].filter(([, v]) => Boolean(v)).map(([name, value]) => ({ name, value }));
}
function sanitizeCookies(cookies: Cookie[]): Cookie[] {
  return [...new Map(cookies
    .filter((c) => Boolean(c.value) && /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(c.name) && /^[\x21\x23-\x2b\x2d-\x3a\x3c-\x7e]*$/.test(c.value) && c.value.length <= 16384)
    .map((c) => [c.name, c.value])).entries()]
    .map(([name, value]) => ({ name, value }));
}
function diagCookies(cookies: Cookie[]): string {
  const names = cookies.map((c) => c.name);
  const kww = cookieValue(cookies, "kwfv1") ? "yes" : "no";
  const pass = cookieValue(cookies, "passToken") ? "yes" : "no";
  const web = cookieValue(cookies, "kuaishou.server.webday7_st") ? "yes" : "no";
  return `kww=${kww},passToken=${pass},webday7=${web},cookies=${names.join(",")}`;
}
async function enrichLoginCookies(cookieMap: Map<string, string>): Promise<void> {
  for (const path of ["/", "/new-reco"]) {
    try {
      const res = await flare.http.request({
        method: "GET", url: ORIGIN + path,
        cookies: mapToCookies(cookieMap),
        headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Accept-Language": "zh-CN,zh;q=0.9" },
        timeoutMillis: 15000,
      });
      mergeSetCookies(cookieMap, res?.headers);
    } catch { /* ignore */ }
  }
  // 用 passToken 走一次 GraphQL 登录校验，www 端可能在响应里下发 webday7 会话 Cookie。
  for (const [op, vars, q] of [
    ["checkLoginQuery", {}, GQL_CHECK_LOGIN],
    ["userInfoQuery", {}, GQL_USER_INFO],
  ] as const) {
    try {
      const raw = await graphqlRequest(op, vars as any, q, mapToCookies(cookieMap), ORIGIN + "/myFollow");
      mergeSetCookies(cookieMap, raw.headers);
    } catch { /* ignore */ }
  }
}
async function graphqlRequest(operationName: string, variables: Record<string, unknown>, query: string, cookies: Cookie[], referer: string): Promise<{ status: number; body: string; headers: Record<string, string[]>; cookies: Cookie[] }> {
  const uniqueCookies = sanitizeCookies(cookies);
  const kww = cookieValue(uniqueCookies, "kwfv1") || "";
  const res = await flare.http.request({
    method: "POST", url: ORIGIN + "/graphql",
    cookies: uniqueCookies,
    headers: {
      "User-Agent": UA, Accept: "application/json", "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8,zh-TW;q=0.7,ja;q=0.6",
      "Content-Type": "application/json", Origin: ORIGIN, Referer: referer,
      ...(kww ? { kww } : {}),
    },
    body: { type: "json", value: { operationName, variables: variables as any, query } },
    timeoutMillis: 25000,
  });
  return { status: res.status, body: res.body, headers: res.headers || {}, cookies: uniqueCookies };
}
async function graphql(operationName: string, variables: Record<string, unknown>, query: string, cookies: Cookie[], referer = ORIGIN + "/myFollow", context?: PluginInvocationContextV1): Promise<Record<string, any>> {
  const raw = await graphqlRequest(operationName, variables, query, cookies, referer);
  if (context) await updateCookies(raw.headers, context);
  if (raw.status < 200 || raw.status >= 300) fail("Remote", "error.http", `快手请求失败（HTTP ${raw.status}）`);
  if (!raw.body.trim()) fail("Remote", "error.empty", "快手返回空内容，登录态可能已失效");
  let parsed: Record<string, any>;
  try { parsed = asObj(JSON.parse(raw.body)) || {}; } catch { fail("InvalidResponse", "error.json", "快手响应不是有效 JSON"); }
  const errors = arr(parsed.errors);
  if (errors.length) {
    const msg = str(asObj(errors[0])?.message || "GraphQL error");
    if (/login|登录/i.test(msg)) fail("AuthenticationRequired", "error.sessionExpired", "快手登录已失效，请重新登录");
    fail("Remote", "error.graphql", `快手 GraphQL 错误：${msg}`);
  }
  const data = asObj(parsed.data);
  if (!data || data[operationName] === undefined) {
    const result = parsed.result;
    const msg = str(parsed.error_msg || parsed.message || parsed.error);
    if (result === 109 || /no login|未登录|请登录/i.test(msg)) fail("AuthenticationRequired", "error.sessionExpired", "快手登录已失效，请重新登录");
    const loginDomains = (await readLoginDomains().catch(() => [])).join(",");
    fail("Remote", "error.graphql", `快手网页登录态无效（${msg || `result=${str(result) || "missing"}`}，${diagCookies(raw.cookies)}，登录域=${loginDomains || "-"}，body=${raw.body.slice(0, 160)}）`);
  }
  return data;
}

function mapProfile(user: any): ProfileV1 {
  const id = str(user.eid || user.id || user.userId);
  return {
    key: { id, host: HOST }, handle: str(user.userId || id), displayName: str(user.name || "快手用户"),
    avatarUrl: https(user.avatar), url: `${ORIGIN}/profile/${id}`,
  };
}
async function fetchSelf(cookies: Cookie[], context?: PluginInvocationContextV1): Promise<ProfileV1 | undefined> {
  try {
    const data = await graphql("userInfoQuery", {}, GQL_USER_INFO, cookies, ORIGIN + "/myFollow", context);
    const user = asObj(data.userInfo);
    if (!user || !str(user.eid || user.id || user.userId)) return undefined;
    return mapProfile(user);
  } catch { return undefined; }
}

function authToken(cookies: Cookie[]): string {
  return cookieValue(cookies, "kuaishou.web.cp.api_ph") || cookieValue(cookies, "kuaishou.web.api_ph") || cookieValue(cookies, "kuaishou.server.web_ph") || "";
}
async function fetchFollowingFeedPage(cursor: string, cookies: Cookie[], context?: PluginInvocationContextV1): Promise<{ posts: PostV1[]; cursor: string; hasMore: boolean }> {
  // 关注页真正使用的是 visionProfilePhotoList(page="follow")，不带 userId；likeData 还需要额外的像 like_token，不能用登录 Cookie 代替。
  const data = await graphql("visionProfilePhotoList", { pcursor: cursor, page: "follow", profile_referer: "" },
    GQL_PROFILE_PHOTO_LIST, cookies, ORIGIN + "/myFollow", context);
  const box = asObj(data.visionProfilePhotoList) || {};
  if (box.result !== undefined && numeric(box.result) !== 1) {
    fail("AuthenticationRequired", "error.sessionExpired", "快手登录已失效，请重新登录");
  }
  const feeds = arr(box.feeds).map(asObj).filter(Boolean);
  const posts: PostV1[] = [];
  const seen = new Set<string>();
  for (const feed of feeds) {
    const post = mapPost(feed);
    if (post && !seen.has(post.key.id)) { seen.add(post.key.id); posts.push(post); }
  }
  const next = str(box.pcursor);
  const hasMore = Boolean(next) && next !== "no_more" && next !== cursor && feeds.length > 0;
  return { posts, cursor: next, hasMore };
}
function authorsFromPosts(posts: PostV1[]): FollowUser[] {
  const users: FollowUser[] = []; const seen = new Set<string>();
  for (const post of posts) {
    const author = post.author; if (!author?.key?.id) continue;
    const id = str(author.key.id);
    if (seen.has(id)) continue; seen.add(id);
    users.push({ id, name: str(author.displayName || id), avatar: author.avatarUrl });
  }
  return users;
}
async function fetchFollowing(cookies: Cookie[]): Promise<FollowUser[]> {
  const users: FollowUser[] = []; const seen = new Set<string>();
  let pcursor = "";
  for (let page = 0; page < 10; page++) {
    const result = await fetchFollowingFeedPage(pcursor, cookies);
    for (const u of authorsFromPosts(result.posts)) {
      if (seen.has(u.id)) continue; seen.add(u.id); users.push(u);
    }
    if (!result.hasMore) break;
    pcursor = result.cursor;
  }
  return users;
}
async function saveFollowing(owner: string, users: FollowUser[], updatedAt: number): Promise<void> {
  if (!flare.storage?.open) return;
  await flare.storage.open(STORE).write({ set: { [owner]: { users, updatedAt } as JsonValue } });
}
async function readFollowing(owner: string): Promise<FollowUser[]> {
  if (!flare.storage?.open) return [];
  try {
    const snap = await flare.storage.open(STORE).read();
    const entry = asObj(snap.values?.[owner]);
    return arr(entry?.users).map(asObj).filter(Boolean).map((u: any) => ({ id: str(u.id), name: str(u.name), avatar: str(u.avatar) || undefined })).filter((u) => u.id);
  } catch { return []; }
}

async function saveLoginDomains(domains: string[]): Promise<void> {
  if (!flare.storage?.open) return;
  try { await flare.storage.open(STORE).write({ set: { "login:domains": { domains, at: Date.now() } as JsonValue } }); } catch { /* best effort */ }
}
async function readLoginDomains(): Promise<string[]> {
  if (!flare.storage?.open) return [];
  try {
    const snap = await flare.storage.open(STORE).read();
    return arr(asObj(snap.values?.["login:domains"])?.domains).map(str).filter(Boolean);
  } catch { return []; }
}
async function saveSelfProfile(profile: ProfileV1): Promise<void> {
  if (!flare.storage?.open) return;
  try { await flare.storage.open(STORE).write({ set: { ["self:" + profile.key.id]: profile as unknown as JsonValue } }); } catch { /* best effort */ }
}
async function readSelfProfile(id: string): Promise<ProfileV1 | undefined> {
  if (!flare.storage?.open) return undefined;
  try {
    const snap = await flare.storage.open(STORE).read();
    const value = asObj(snap.values?.["self:" + id]);
    if (!value) return undefined;
    const key = asObj(value.key);
    if (!key || !str(key.id)) return undefined;
    return value as unknown as ProfileV1;
  } catch { return undefined; }
}

function pickVideoUrl(photo: any): string | undefined {
  const direct = https(photo.photoUrl) || https(photo.photoH265Url);
  if (direct) return direct;
  for (const manifest of [photo.manifest, photo.manifestH265]) {
    for (const set of arr(asObj(manifest)?.adaptationSet)) {
      const reps = arr(asObj(set)?.representation);
      for (const rep of reps) {
        const u = https(asObj(rep)?.url) || https(arr(asObj(rep)?.backupUrl)[0]);
        if (u) return u;
      }
    }
  }
  return undefined;
}
function mapPost(rawFeed: any): PostV1 | undefined {
  const feed = asObj(rawFeed) || {};
  const photo = asObj(feed.photo); if (!photo) return undefined;
  const id = str(photo.id); if (!id) return undefined;
  const author = asObj(feed.author) || {};
  const cover = https(photo.coverUrl) || https(arr(photo.coverUrls)[0]?.url);
  const video = pickVideoUrl(photo);
  const ts = numeric(photo.timestamp) || 0;
  const media: MediaV1[] = [];
  if (video) media.push({ id, type: "video", url: video, previewUrl: cover, width: numeric(photo.width), height: numeric(photo.height), durationMillis: numeric(photo.duration) });
  else if (cover) media.push({ id, type: "image", url: cover, previewUrl: cover });
  return {
    key: { id, host: HOST }, author: mapProfile(author), createdAt: new Date(ts > 1e12 ? ts : ts * 1000 || Date.now()).toISOString(),
    content: { format: "plain", value: str(photo.caption) || "（无正文）" },
    url: `${ORIGIN}/short-video/${id}`, media: media.length ? media : undefined,
    repliesCount: numeric(photo.commentCount), favouritesCount: numeric(photo.likeCount), repostsCount: undefined,
  };
}

async function fetchAuthorPosts(user: FollowUser, cookies: Cookie[]): Promise<PostV1[]> {
  try {
    const data = await graphql("visionProfilePhotoList", { userId: user.id, pcursor: "", page: "profile" }, GQL_PROFILE_PHOTO_LIST, cookies, `${ORIGIN}/profile/${user.id}`);
    const page = asObj(data.visionProfilePhotoList) || {};
    return arr(page.feeds).slice(0, 3).map(mapPost).filter((p): p is PostV1 => Boolean(p));
  } catch { return []; }
}

async function timelinePage(page: PageRequestV1, context: PluginInvocationContextV1): Promise<PageV1<TimelineItemV1>> {
  const owner = context.accountId || "local";
  const cookies = await readSession(context);
  const feedCursor = page.direction === "refresh" ? "" : str(page.cursor);
  // 快手网页版关注流本身直接返回已关注作者的视频，优先使用该接口，避免再把作者拆出来逐个请求主页。
  let feedError: unknown;
  try {
    const feed = await fetchFollowingFeedPage(feedCursor, cookies, context);
    const authors = authorsFromPosts(feed.posts);
    if (authors.length) {
      const known = await readFollowing(owner);
      const map = new Map(known.map((u) => [u.id, u]));
      for (const u of authors) map.set(u.id, u);
      await saveFollowing(owner, [...map.values()], Date.now()).catch(() => undefined);
    }
    return {
      items: feed.posts.map((post) => ({ type: "post", post } as TimelineItemV1)),
      olderCursor: feed.hasMore ? feed.cursor : undefined,
      endReached: !feed.hasMore,
    };
  } catch (e) { feedError = e; /* 关注流接口失败时再尝试本地作者回退，最终仍失败则把原始错误抛给宿主 */ }
  let users = await readFollowing(owner);
  if (!users.length) {
    try {
      users = await fetchFollowing(cookies);
      if (users.length) await saveFollowing(owner, users, Date.now()).catch(() => undefined);
    } catch { /* keep empty */ }
  }
  if (!users.length) {
    if (feedError) throw feedError;
    return { items: [], endReached: true };
  }
  const batch = Math.max(1, Math.min(page.limit || 8, 10));
  const start = page.direction === "older" ? Math.max(0, parseInt(page.cursor || "0", 10) || 0) : 0;
  const slice = users.slice(start, start + batch);
  const posts: PostV1[] = [];
  for (const user of slice) posts.push(...await fetchAuthorPosts(user, cookies));
  posts.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const next = start + slice.length;
  return { items: posts.map((post) => ({ type: "post", post } as TimelineItemV1)), olderCursor: next < users.length ? String(next) : undefined, endReached: next >= users.length };
}

async function fetchProfileById(id: string, cookies: Cookie[], context?: PluginInvocationContextV1): Promise<ProfileV1> {
  const cachedSelf = await readSelfProfile(id);
  if (cachedSelf) return cachedSelf;
  try {
    const data = await graphql("visionProfilePhotoList", { userId: id, pcursor: "", page: "profile" }, GQL_PROFILE_PHOTO_LIST, cookies, `${ORIGIN}/profile/${id}`, context);
    const page = asObj(data.visionProfilePhotoList) || {};
    const author = asObj(asObj(arr(page.feeds)[0])?.author);
    if (author) {
      const mapped = mapProfile(author);
      return { ...mapped, key: { id, host: HOST }, url: `${ORIGIN}/profile/${id}` };
    }
  } catch { /* fall through to local cache */ }
  const users = await readFollowing(context?.accountId || "local");
  const hit = users.find((u) => u.id === id || u.name === id);
  if (hit) {
    return { key: { id, host: HOST }, handle: id, displayName: hit.name || "快手用户", avatarUrl: hit.avatar, url: `${ORIGIN}/profile/${id}` };
  }
  if (context) {
    const self = await fetchSelf(cookies, context);
    if (self && (self.key.id === id || self.handle === id)) return self;
  }
  fail("NotFound", "error.userNotFound", "快手用户不存在或暂时无法访问");
}

async function profileTimelinePage(request: ProfileTimelineRequestV1, context: PluginInvocationContextV1): Promise<PageV1<TimelineItemV1>> {
  const cookies = await readSession(context);
  const cursor = request.page.direction === "refresh" ? "" : str(request.page.cursor);
  const data = await graphql("visionProfilePhotoList", { userId: request.profile.id, pcursor: cursor, page: "profile" },
    GQL_PROFILE_PHOTO_LIST, cookies, `${ORIGIN}/profile/${request.profile.id}`, context);
  const page = asObj(data.visionProfilePhotoList) || {};
  const posts = arr(page.feeds).map(mapPost).filter((p): p is PostV1 => Boolean(p));
  const next = str(page.pcursor);
  const more = Boolean(next) && next !== "no_more" && next !== cursor;
  return {
    items: posts.map((post) => ({ type: "post", post } as TimelineItemV1)),
    olderCursor: more ? next : undefined,
    endReached: !more,
  };
}

function mapComment(photoId: string, raw: any, parentId?: string): PostV1 | undefined {
  const c = asObj(raw); if (!c) return undefined;
  const cid = str(c.commentId || c.id); if (!cid) return undefined;
  const authorId = str(c.authorId || c.author?.id);
  const ts = numeric(c.timestamp) || 0;
  return {
    key: { id: `${photoId}-c${cid}`, host: HOST },
    author: authorId ? {
      key: { id: authorId, host: HOST }, handle: authorId, displayName: str(c.authorName || "快手用户"),
      avatarUrl: https(c.headurl) || https(asObj(c.author)?.headerUrl), url: `${ORIGIN}/profile/${authorId}`,
    } : undefined,
    createdAt: new Date(ts > 1e12 ? ts : ts * 1000 || Date.now()).toISOString(),
    content: { format: "plain", value: str(c.content) || "（无内容）" },
    replyTo: { id: parentId || photoId, host: HOST },
  };
}
async function fetchComments(photoId: string, cursor: string, cookies: Cookie[], context?: PluginInvocationContextV1): Promise<{ items: PostV1[]; cursor: string; hasMore: boolean; total?: number }> {
  try {
    const data = await graphql("commentListQuery", { photoId, pcursor: cursor }, GQL_COMMENT_LIST, cookies,
      `${ORIGIN}/short-video/${photoId}`, context);
    const box = asObj(data.visionCommentList) || {};
    const items: PostV1[] = [];
    for (const raw of arr(box.rootComments)) {
      const root = mapComment(photoId, raw); if (root) items.push(root);
      const rootId = str(asObj(raw)?.commentId);
      for (const sub of arr(asObj(raw)?.subComments)) {
        const mapped = mapComment(photoId, sub, `${photoId}-c${rootId}`); if (mapped) items.push(mapped);
      }
    }
    const next = str(box.pcursor);
    const hasMore = Boolean(next) && next !== "no_more" && next !== cursor && items.length > 0;
    return { items, cursor: next, hasMore, total: numeric(box.commentCount) };
  } catch { return { items: [], cursor: "", hasMore: false }; }
}
async function postDetailPage(id: string, context: PluginInvocationContextV1): Promise<TimelinePostV1> {
  const cookies = await readSession(context);
  const data = await graphql("visionVideoDetail", { photoId: id, page: "detail" }, GQL_VIDEO_DETAIL, cookies, `${ORIGIN}/short-video/${id}`, context);
  const detail = asObj(data.visionVideoDetail) || {};
  const photo = asObj(detail.photo);
  const author = asObj(detail.author);
  const post = photo ? mapPost({ photo, author }) : undefined;
  if (!post) fail("NotFound", "error.postNotFound", "快手作品不存在或暂时无法访问");
  let preview: ReplyPreviewV1 | undefined;
  if ((numeric(photo?.commentCount) || 0) > 0) {
    const comments = await fetchComments(id, "", cookies, context);
    if (comments.items.length) preview = { items: comments.items.slice(0, 8), totalCount: comments.total || comments.items.length };
  }
  return { post, presentation: preview ? { replyPreview: preview } : undefined };
}
async function postContextPage(id: string, page: PageRequestV1, context: PluginInvocationContextV1): Promise<PageV1<TimelineItemV1>> {
  const cookies = await readSession(context);
  const cursor = page.direction === "refresh" ? "" : str(page.cursor);
  const result = await fetchComments(id, cursor, cookies, context);
  return {
    items: result.items.map((post) => ({ type: "post", post } as TimelineItemV1)),
    olderCursor: result.hasMore ? result.cursor : undefined,
    endReached: !result.hasMore,
  };
}
async function relationState(key: EntityKeyV1, context: PluginInvocationContextV1): Promise<RelationV1> {
  const users = await readFollowing(context.accountId || "local");
  return { profileKey: key, following: users.some((u) => u.id === key.id) };
}
async function relationMutate(request: MutationRequestV1, context: PluginInvocationContextV1): Promise<RelationMutationResultV1> {
  const key = request.key;
  if (request.action !== "Follow" && request.action !== "Unfollow") fail("Unsupported", "error.unsupported", "暂不支持该操作");
  const owner = context.accountId || "local";
  const users = await readFollowing(owner);
  const exists = users.some((u) => u.id === key.id);
  if (request.action === "Follow") {
    if (!exists) await saveFollowing(owner, [...users, { id: key.id, name: key.id }], Date.now());
  } else if (exists) {
    await saveFollowing(owner, users.filter((u) => u.id !== key.id), Date.now());
  }
  return { type: "updatedRelation", relation: { profileKey: key, following: request.action === "Follow" } };
}
async function searchPage(request: SearchPageRequestV1, context: PluginInvocationContextV1): Promise<PageV1<TimelineItemV1 | ProfileV1>> {
  const cookies = await readSession(context);
  const keyword = str(request.query).trim();
  if (!keyword) return { items: [], endReached: true };
  const cursor = request.page.direction === "refresh" ? "" : str(request.page.cursor);
  if (request.tabId === "users") {
    try {
      const data = await graphql("visionSearchUserList", { keyword, pcursor: cursor }, GQL_SEARCH_USER, cookies,
        `${ORIGIN}/search/user?searchKey=${encodeURIComponent(keyword)}`, context);
      const box = asObj(data.visionSearchUserList) || {};
      const seen = new Set<string>();
      const items = arr(box.users).map(asObj).filter(Boolean).map((u: any) => {
        const mapped = mapProfile(u);
        return {
          ...mapped,
          avatarUrl: https(u.avatar) || mapped.avatarUrl,
          description: u.description ? { format: "plain" as const, value: str(u.description) } : undefined,
          followersCount: numeric(u.followerCount),
        };
      }).filter((p) => p.key.id && !seen.has(p.key.id) && seen.add(p.key.id));
      const next = str(box.pcursor);
      const more = Boolean(next) && next !== "no_more" && next !== cursor && items.length > 0;
      return { items, olderCursor: more ? next : undefined, endReached: !more };
    } catch { return { items: [], endReached: true }; }
  }
  try {
    const data = await graphql("visionSearchPhoto", { keyword, pcursor: cursor }, GQL_SEARCH_PHOTO, cookies,
      `${ORIGIN}/search/video?searchKey=${encodeURIComponent(keyword)}`, context);
    const box = asObj(data.visionSearchPhoto) || {};
    const posts = arr(box.feeds).map(mapPost).filter((p): p is PostV1 => Boolean(p));
    const next = str(box.pcursor);
    const more = Boolean(next) && next !== "no_more" && next !== cursor && posts.length > 0;
    return {
      items: posts.map((post) => ({ type: "post", post } as TimelineItemV1)),
      olderCursor: more ? next : undefined, endReached: !more,
    };
  } catch { return { items: [], endReached: true }; }
}

defineFlareSocialPlugin({
  login: {
    browser: {
      begin() { return { type: "webCookie", startUrl: "https://passport.kuaishou.com/pc/account/login/?sid=kuaishou.web.athena&callback=https%3A%2F%2Fwww.kuaishou.com%2F" }; },
      async check(request, context) {
        const cookies = request.cookies.cookies
          .filter((c) => Boolean(c.value))
          .map(({ name, value }) => ({ name, value }));
        // 记录登录 Cookie 的来源域名：若仍拿不到 webday7，可据此判断登录实际落到了哪个域名（如充值页）。
        const domains = [...new Set(request.cookies.cookies.map((c) => {
          const m = /^[a-z][a-z0-9+.-]*:\/\/([^/:?#]+)/i.exec(String(c.sourceUrl));
          return m ? m[1] : String(c.sourceUrl);
        }).filter(Boolean))];
        if (domains.length) await saveLoginDomains(domains).catch(() => undefined);
        if (!cookies.length) return { type: "pending" };
        // 游客态也会写入 did/kwfv1 等 Cookie，必须等到真正的登录凭据（passToken）出现才返回，
        // 否则登录页刚打开就会误判成功并自动退回账号列表。
        // 短信登录成功后可能只下发 web.api 会话 Cookie（没有 passToken），需同时识别 API token 与 userId。
        const apiToken = cookieValue(cookies, "kuaishou.web.athena_ph") || cookieValue(cookies, "kuaishou.web.cp.api_ph") || cookieValue(cookies, "kuaishou.web.api_ph");
        const hasLoginCookie =
          (Boolean(cookieValue(cookies, "passToken")) &&
            Boolean(cookieValue(cookies, "userId") || apiToken || cookieValue(cookies, "kuaishou.server.web_st") || cookieValue(cookies, "kuaishou.server.webday7_st"))) ||
          (Boolean(apiToken) &&
            Boolean(cookieValue(cookies, "userId") || cookieValue(cookies, "kuaishou.web.athena_st") || cookieValue(cookies, "kuaishou.web.api_st") || cookieValue(cookies, "kuaishou.web.cp.api_st") || cookieValue(cookies, "kuaishou.server.web_st")));
        if (!hasLoginCookie) return { type: "pending" };
        const map = new Map<string, string>(); for (const c of cookies) map.set(c.name, c.value);
        // 短信登录会话先落到 passport/web.api，补一次主站首页请求，把 server.web_st / kwfv1 / cp.api 等网页端 Cookie 写入账号。
        await enrichLoginCookies(map);
        const enriched = [...map.entries()].map(([name, value]) => ({ name, value }));
        const fetched = await fetchSelf(enriched, context);
        const uid = cookieValue(enriched, "userId") || cookieValue(enriched, "kuaishou.web.cp.api_ph") || cookieValue(enriched, "kuaishou.web.api_ph") || "kuaishou-local";
        const profile: ProfileV1 = fetched || {
          key: { id: uid, host: HOST }, handle: uid, displayName: "快手用户",
          url: `${ORIGIN}/profile/${uid}`,
        };
        await saveSelfProfile(profile);
        try {
          const following = await fetchFollowing(enriched);
          if (following.length) await saveFollowing(profile.key.id, following, Date.now());
        } catch { /* 登录已成功，关注列表留待首次刷新补拉 */ }
        return {
          type: "success",
          value: {
            accountId: profile.key.id, origin: context.origin,
            credential: { cookies: [...map.entries()].map(([name, value]) => ({ name, value })) },
            profile, capabilities: CAPABILITIES,
          },
        };
      },
    },
    // 手动导入浏览器 Cookie：在电脑浏览器登录 www.kuaishou.com 后，从 DevTools 复制完整 Cookie 粘贴，
    // 可绕开 WebView 里 passport 登录被风控拒绝（[201796964]）以及 HttpOnly webday7 捕获不到的问题。
    import: {
      async begin(request, context) {
        const raw = str(request.values.cookie);
        if (!raw.trim()) fail("InvalidArgument", "error.cookieRequired", "请先粘贴浏览器 Cookie");
        const cookies = parseCookieString(raw);
        if (!cookies.length) fail("InvalidArgument", "error.cookieInvalid", "未从粘贴内容解析到有效 Cookie");
        const hasKey =
          cookieValue(cookies, "webday7_st") || cookieValue(cookies, "kuaishou.server.webday7_st") ||
          cookieValue(cookies, "passToken") || cookieValue(cookies, "kuaishou.web.cp.api_ph") ||
          cookieValue(cookies, "kuaishou.web.athena_ph") || cookieValue(cookies, "kuaishou.web.api_ph");
        if (!hasKey) fail("AuthenticationRequired", "error.cookieInvalid", "Cookie 缺少登录凭据（需含 webday7_st / passToken / *api_ph 之一）");
        const fetched = await fetchSelf(cookies, context);
        if (!fetched) fail("AuthenticationRequired", "error.cookieInvalid", "Cookie 校验失败：无法用其获取当前登录用户，请确认已登录 www.kuaishou.com 且 Cookie 完整");
        const profile = fetched;
        await saveSelfProfile(profile);
        try {
          const following = await fetchFollowing(cookies);
          if (following.length) await saveFollowing(profile.key.id, following, Date.now());
        } catch { /* 关注列表留待首次刷新补拉 */ }
        return {
          type: "success",
          value: {
            accountId: profile.key.id, origin: context.origin,
            credential: { cookies },
            profile, capabilities: CAPABILITIES,
          },
        };
      },
    },
  },
  capabilities: {
    accountCapabilities: { negotiate: () => ({ capabilities: CAPABILITIES }) },
    timeline: { async page({ page }, context) { return timelinePage(page, context); } },
    profile: {
      async byId(request, context) { return fetchProfileById(request.key.id, await readSession(context), context); },
      async byHandle(request, context) {
        const cookies = await readSession(context);
        const users = await readFollowing(context.accountId || "local");
        const hit = users.find((u) => u.id === request.handle || u.name === request.handle);
        return fetchProfileById(hit?.id || request.handle, cookies, context);
      },
      async timeline(request, context) { return profileTimelinePage(request, context); },
    },
    post: {
      async detail(request, context) { return postDetailPage(request.key.id, context); },
      async context(request, context) { return postContextPage(request.key.id, request.page, context); },
    },
    relation: {
      async state(request, context) { return relationState(request.key, context); },
      async mutate(request, context) { return relationMutate(request, context); },
    },
    search: {
      async searchPage(request, context) { return searchPage(request, context); },
    },
  },
});
