"use strict";
(() => {
  // src/queries.ts
  var GQL_USER_INFO = "query userInfoQuery {\n  userInfo {\n    id\n    name\n    avatar\n    eid\n    userId\n    __typename\n  }\n}";
  var GQL_PROFILE_PHOTO_LIST = "fragment photoContent on PhotoEntity {\n  __typename\n  id\n  duration\n  caption\n  originCaption\n  likeCount\n  viewCount\n  commentCount\n  realLikeCount\n  coverUrl\n  photoUrl\n  photoH265Url\n  manifest\n  manifestH265\n  videoResource\n  coverUrls {\n    url\n    __typename\n  }\n  timestamp\n  expTag\n  animatedCoverUrl\n  distance\n  disableSensitivePhoto\n  videoRatio\n  liked\n  stereoType\n  profileUserTopPhoto\n  musicBlocked\n  riskTagContent\n  riskTagUrl\n}\n\nfragment recoPhotoFragment on recoPhotoEntity {\n  __typename\n  id\n  duration\n  caption\n  originCaption\n  likeCount\n  viewCount\n  commentCount\n  realLikeCount\n  coverUrl\n  photoUrl\n  photoH265Url\n  manifest\n  manifestH265\n  videoResource\n  coverUrls {\n    url\n    __typename\n  }\n  timestamp\n  expTag\n  animatedCoverUrl\n  distance\n  videoRatio\n  liked\n  stereoType\n  profileUserTopPhoto\n  musicBlocked\n  riskTagContent\n  riskTagUrl\n}\n\nfragment feedContentWithLiveInfo on Feed {\n  type\n  author {\n    id\n    name\n    headerUrl\n    following\n    livingInfo\n    headerUrls {\n      url\n      __typename\n    }\n    verifiedDetail {\n      description\n      iconType\n      newVerified\n      musicCompany\n      type\n      __typename\n    }\n    __typename\n  }\n  photo {\n    ...photoContent\n    ...recoPhotoFragment\n    __typename\n  }\n  canAddComment\n  llsid\n  status\n  authorStatement {\n    content\n    type\n    riskStyleType\n    __typename\n  }\n  currentPcursor\n  tags {\n    type\n    name\n    __typename\n  }\n  __typename\n}\n\nquery visionProfilePhotoList($pcursor: String, $userId: String, $page: String, $webPageArea: String, $profile_referer: String) {\n  visionProfilePhotoList(pcursor: $pcursor, userId: $userId, page: $page, webPageArea: $webPageArea, profile_referer: $profile_referer) {\n    result\n    llsid\n    webPageArea\n    feeds {\n      ...feedContentWithLiveInfo\n      __typename\n    }\n    hostName\n    pcursor\n    __typename\n  }\n}\n";
  var GQL_VIDEO_DETAIL = "fragment detailPhoto on PhotoEntity {\n  id\n  duration\n  caption\n  likeCount\n  viewCount\n  commentCount\n  coverUrl\n  photoUrl\n  photoH265Url\n  manifest\n  manifestH265\n  coverUrls { url }\n  timestamp\n}\nquery visionVideoDetail($photoId: String, $type: String, $page: String, $webPageArea: String) {\n  visionVideoDetail(photoId: $photoId, type: $type, page: $page, webPageArea: $webPageArea) {\n    status\n    author { id name headerUrl headerUrls { url } }\n    photo { ...detailPhoto }\n  }\n}";
  var GQL_COMMENT_LIST = "query commentListQuery($photoId: String, $pcursor: String) {\n  visionCommentList(photoId: $photoId, pcursor: $pcursor) {\n    commentCount\n    pcursor\n    rootComments {\n      commentId\n      authorId\n      authorName\n      content\n      headurl\n      timestamp\n      likedCount\n      subCommentCount\n      subComments {\n        commentId\n        authorId\n        authorName\n        content\n        headurl\n        timestamp\n        replyToUserName\n      }\n    }\n  }\n}";
  var GQL_SEARCH_USER = "query visionSearchUserList($keyword: String, $pcursor: String) {\n  visionSearchUserList(keyword: $keyword, pcursor: $pcursor) {\n    result\n    pcursor\n    users { id name description avatar followerCount }\n  }\n}";
  var GQL_SEARCH_PHOTO = "fragment searchFeed on Feed {\n  type\n  author { id name headerUrl headerUrls { url } }\n  photo {\n    id\n    duration\n    caption\n    likeCount\n    viewCount\n    commentCount\n    coverUrl\n    photoUrl\n    photoH265Url\n    manifest\n    manifestH265\n    coverUrls { url }\n    timestamp\n  }\n}\nquery visionSearchPhoto($keyword: String, $pcursor: String) {\n  visionSearchPhoto(keyword: $keyword, pcursor: $pcursor) {\n    result\n    pcursor\n    feeds { ...searchFeed }\n  }\n}";
  var GQL_CHECK_LOGIN = "query checkLoginQuery {\n  checkLogin\n}";

  // src/plugin.ts
  var ORIGIN = "https://www.kuaishou.com";
  var HOST = "www.kuaishou.com";
  var UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
  var CAPABILITIES = {
    "flare.datasource.timeline/v1": ["page"],
    "flare.datasource.profile/v1": ["byId", "byHandle", "timeline"],
    "flare.datasource.post/v1": ["detail", "context"],
    "flare.datasource.relation/v1": ["state", "mutate"],
    "flare.datasource.search/v1": ["searchPage"]
  };
  var STORE = "kuaishouFollowing";
  function fail(code, key, message) {
    void key;
    throw flare.error({ code, message: { value: message } });
  }
  function asObj(v) {
    return typeof v === "object" && v !== null && !Array.isArray(v) ? v : void 0;
  }
  function arr(v) {
    return Array.isArray(v) ? v : [];
  }
  function str(v) {
    return typeof v === "string" ? v : v == null ? "" : String(v);
  }
  function numeric(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : void 0;
  }
  function https(v) {
    const s = str(v);
    return s.startsWith("https://") ? s : s.startsWith("//") ? "https:" + s : void 0;
  }
  function cookiesFromCredential(raw) {
    const obj = asObj(raw);
    return arr(obj?.cookies).map(asObj).filter(Boolean).map((c) => ({ name: str(c.name), value: str(c.value) })).filter((c) => c.name && c.value);
  }
  function cookieValue(cookies, name) {
    return cookies.find((c) => c.name === name)?.value || "";
  }
  function parseCookieString(raw) {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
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
  async function readSession(context) {
    if (context.scope !== "account" || !context.credentialAvailable) return [];
    try {
      return cookiesFromCredential(await flare.credential.read());
    } catch {
      return [];
    }
  }
  async function updateCookies(headers, context) {
    if (context.scope !== "account" || !context.credentialAvailable) return;
    try {
      const updates = [];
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
    } catch {
    }
  }
  var ENRICH_COOKIE_NAMES = /* @__PURE__ */ new Set([
    "kuaishou.server.web_st",
    "kuaishou.server.web_ph",
    "kuaishou.server.webday7_st",
    "kuaishou.server.webday7_ph",
    "kwssectoken",
    "kwscode",
    "kuaishou.web.cp.api_ph",
    "kuaishou.web.cp.api_st",
    "kuaishou.web.api_ph",
    "kuaishou.web.api_st",
    "kuaishou.server.web.at",
    "passToken",
    "userId",
    "kwfv1",
    "kpf",
    "clientid",
    "did",
    "ttwid",
    "kpn",
    "kst",
    "ks_st",
    "kuaishou.web.st"
  ]);
  function mergeSetCookies(map, headers) {
    for (const [k, vals] of Object.entries(headers || {})) {
      if (k.toLowerCase() !== "set-cookie") continue;
      const lines = Array.isArray(vals) ? vals : [vals];
      for (const line of lines) {
        const m = /^([^=;\s]+)=([^;]*)/.exec(String(line));
        if (!m || !m[1] || !m[2]) continue;
        if (!ENRICH_COOKIE_NAMES.has(m[1])) continue;
        if (!/^[\x21\x23-\x2b\x2d-\x3a\x3c-\x7e]+$/.test(m[2])) continue;
        map.set(m[1], m[2]);
      }
    }
  }
  function mapToCookies(map) {
    return [...map.entries()].filter(([, v]) => Boolean(v)).map(([name, value]) => ({ name, value }));
  }
  function sanitizeCookies(cookies) {
    return [...new Map(cookies.filter((c) => Boolean(c.value) && /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/.test(c.name) && /^[\x21\x23-\x2b\x2d-\x3a\x3c-\x7e]*$/.test(c.value) && c.value.length <= 16384).map((c) => [c.name, c.value])).entries()].map(([name, value]) => ({ name, value }));
  }
  function diagCookies(cookies) {
    const names = cookies.map((c) => c.name);
    const kww = cookieValue(cookies, "kwfv1") ? "yes" : "no";
    const pass = cookieValue(cookies, "passToken") ? "yes" : "no";
    const web = cookieValue(cookies, "kuaishou.server.webday7_st") ? "yes" : "no";
    return `kww=${kww},passToken=${pass},webday7=${web},cookies=${names.join(",")}`;
  }
  async function enrichLoginCookies(cookieMap) {
    for (const path of ["/", "/new-reco"]) {
      try {
        const res = await flare.http.request({
          method: "GET",
          url: ORIGIN + path,
          cookies: mapToCookies(cookieMap),
          headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", "Accept-Language": "zh-CN,zh;q=0.9" },
          timeoutMillis: 15e3
        });
        mergeSetCookies(cookieMap, res?.headers);
      } catch {
      }
    }
    for (const [op, vars, q] of [
      ["checkLoginQuery", {}, GQL_CHECK_LOGIN],
      ["userInfoQuery", {}, GQL_USER_INFO]
    ]) {
      try {
        const raw = await graphqlRequest(op, vars, q, mapToCookies(cookieMap), ORIGIN + "/myFollow");
        mergeSetCookies(cookieMap, raw.headers);
      } catch {
      }
    }
  }
  async function graphqlRequest(operationName, variables, query, cookies, referer) {
    const uniqueCookies = sanitizeCookies(cookies);
    const kww = cookieValue(uniqueCookies, "kwfv1") || "";
    const res = await flare.http.request({
      method: "POST",
      url: ORIGIN + "/graphql",
      cookies: uniqueCookies,
      headers: {
        "User-Agent": UA,
        Accept: "application/json",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8,zh-TW;q=0.7,ja;q=0.6",
        "Content-Type": "application/json",
        Origin: ORIGIN,
        Referer: referer,
        ...kww ? { kww } : {}
      },
      body: { type: "json", value: { operationName, variables, query } },
      timeoutMillis: 25e3
    });
    return { status: res.status, body: res.body, headers: res.headers || {}, cookies: uniqueCookies };
  }
  async function graphql(operationName, variables, query, cookies, referer = ORIGIN + "/myFollow", context) {
    const raw = await graphqlRequest(operationName, variables, query, cookies, referer);
    if (context) await updateCookies(raw.headers, context);
    if (raw.status < 200 || raw.status >= 300) fail("Remote", "error.http", `\u5FEB\u624B\u8BF7\u6C42\u5931\u8D25\uFF08HTTP ${raw.status}\uFF09`);
    if (!raw.body.trim()) fail("Remote", "error.empty", "\u5FEB\u624B\u8FD4\u56DE\u7A7A\u5185\u5BB9\uFF0C\u767B\u5F55\u6001\u53EF\u80FD\u5DF2\u5931\u6548");
    let parsed;
    try {
      parsed = asObj(JSON.parse(raw.body)) || {};
    } catch {
      fail("InvalidResponse", "error.json", "\u5FEB\u624B\u54CD\u5E94\u4E0D\u662F\u6709\u6548 JSON");
    }
    const errors = arr(parsed.errors);
    if (errors.length) {
      const msg = str(asObj(errors[0])?.message || "GraphQL error");
      if (/login|登录/i.test(msg)) fail("AuthenticationRequired", "error.sessionExpired", "\u5FEB\u624B\u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
      fail("Remote", "error.graphql", `\u5FEB\u624B GraphQL \u9519\u8BEF\uFF1A${msg}`);
    }
    const data = asObj(parsed.data);
    if (!data || data[operationName] === void 0) {
      const result = parsed.result;
      const msg = str(parsed.error_msg || parsed.message || parsed.error);
      if (result === 109 || /no login|未登录|请登录/i.test(msg)) fail("AuthenticationRequired", "error.sessionExpired", "\u5FEB\u624B\u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
      const loginDomains = (await readLoginDomains().catch(() => [])).join(",");
      fail("Remote", "error.graphql", `\u5FEB\u624B\u7F51\u9875\u767B\u5F55\u6001\u65E0\u6548\uFF08${msg || `result=${str(result) || "missing"}`}\uFF0C${diagCookies(raw.cookies)}\uFF0C\u767B\u5F55\u57DF=${loginDomains || "-"}\uFF0Cbody=${raw.body.slice(0, 160)}\uFF09`);
    }
    return data;
  }
  function mapProfile(user) {
    const id = str(user.eid || user.id || user.userId);
    return {
      key: { id, host: HOST },
      handle: str(user.userId || id),
      displayName: str(user.name || "\u5FEB\u624B\u7528\u6237"),
      avatarUrl: https(user.avatar),
      url: `${ORIGIN}/profile/${id}`
    };
  }
  async function fetchSelf(cookies, context) {
    try {
      const data = await graphql("userInfoQuery", {}, GQL_USER_INFO, cookies, ORIGIN + "/myFollow", context);
      const user = asObj(data.userInfo);
      if (!user || !str(user.eid || user.id || user.userId)) return void 0;
      return mapProfile(user);
    } catch {
      return void 0;
    }
  }
  async function fetchFollowingFeedPage(cursor, cookies, context) {
    const data = await graphql(
      "visionProfilePhotoList",
      { pcursor: cursor, page: "follow", profile_referer: "" },
      GQL_PROFILE_PHOTO_LIST,
      cookies,
      ORIGIN + "/myFollow",
      context
    );
    const box = asObj(data.visionProfilePhotoList) || {};
    if (box.result !== void 0 && numeric(box.result) !== 1) {
      fail("AuthenticationRequired", "error.sessionExpired", "\u5FEB\u624B\u767B\u5F55\u5DF2\u5931\u6548\uFF0C\u8BF7\u91CD\u65B0\u767B\u5F55");
    }
    const feeds = arr(box.feeds).map(asObj).filter(Boolean);
    const posts = [];
    const seen = /* @__PURE__ */ new Set();
    for (const feed of feeds) {
      const post = mapPost(feed);
      if (post && !seen.has(post.key.id)) {
        seen.add(post.key.id);
        posts.push(post);
      }
    }
    const next = str(box.pcursor);
    const hasMore = Boolean(next) && next !== "no_more" && next !== cursor && feeds.length > 0;
    return { posts, cursor: next, hasMore };
  }
  function authorsFromPosts(posts) {
    const users = [];
    const seen = /* @__PURE__ */ new Set();
    for (const post of posts) {
      const author = post.author;
      if (!author?.key?.id) continue;
      const id = str(author.key.id);
      if (seen.has(id)) continue;
      seen.add(id);
      users.push({ id, name: str(author.displayName || id), avatar: author.avatarUrl });
    }
    return users;
  }
  async function fetchFollowing(cookies) {
    const users = [];
    const seen = /* @__PURE__ */ new Set();
    let pcursor = "";
    for (let page = 0; page < 10; page++) {
      const result = await fetchFollowingFeedPage(pcursor, cookies);
      for (const u of authorsFromPosts(result.posts)) {
        if (seen.has(u.id)) continue;
        seen.add(u.id);
        users.push(u);
      }
      if (!result.hasMore) break;
      pcursor = result.cursor;
    }
    return users;
  }
  async function saveFollowing(owner, users, updatedAt) {
    if (!flare.storage?.open) return;
    await flare.storage.open(STORE).write({ set: { [owner]: { users, updatedAt } } });
  }
  async function readFollowing(owner) {
    if (!flare.storage?.open) return [];
    try {
      const snap = await flare.storage.open(STORE).read();
      const entry = asObj(snap.values?.[owner]);
      return arr(entry?.users).map(asObj).filter(Boolean).map((u) => ({ id: str(u.id), name: str(u.name), avatar: str(u.avatar) || void 0 })).filter((u) => u.id);
    } catch {
      return [];
    }
  }
  async function saveLoginDomains(domains) {
    if (!flare.storage?.open) return;
    try {
      await flare.storage.open(STORE).write({ set: { "login:domains": { domains, at: Date.now() } } });
    } catch {
    }
  }
  async function readLoginDomains() {
    if (!flare.storage?.open) return [];
    try {
      const snap = await flare.storage.open(STORE).read();
      return arr(asObj(snap.values?.["login:domains"])?.domains).map(str).filter(Boolean);
    } catch {
      return [];
    }
  }
  async function saveSelfProfile(profile) {
    if (!flare.storage?.open) return;
    try {
      await flare.storage.open(STORE).write({ set: { ["self:" + profile.key.id]: profile } });
    } catch {
    }
  }
  async function readSelfProfile(id) {
    if (!flare.storage?.open) return void 0;
    try {
      const snap = await flare.storage.open(STORE).read();
      const value = asObj(snap.values?.["self:" + id]);
      if (!value) return void 0;
      const key = asObj(value.key);
      if (!key || !str(key.id)) return void 0;
      return value;
    } catch {
      return void 0;
    }
  }
  function pickVideoUrl(photo) {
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
    return void 0;
  }
  function mapPost(rawFeed) {
    const feed = asObj(rawFeed) || {};
    const photo = asObj(feed.photo);
    if (!photo) return void 0;
    const id = str(photo.id);
    if (!id) return void 0;
    const author = asObj(feed.author) || {};
    const cover = https(photo.coverUrl) || https(arr(photo.coverUrls)[0]?.url);
    const video = pickVideoUrl(photo);
    const ts = numeric(photo.timestamp) || 0;
    const media = [];
    if (video) media.push({ id, type: "video", url: video, previewUrl: cover, width: numeric(photo.width), height: numeric(photo.height), durationMillis: numeric(photo.duration) });
    else if (cover) media.push({ id, type: "image", url: cover, previewUrl: cover });
    return {
      key: { id, host: HOST },
      author: mapProfile(author),
      createdAt: new Date(ts > 1e12 ? ts : ts * 1e3 || Date.now()).toISOString(),
      content: { format: "plain", value: str(photo.caption) || "\uFF08\u65E0\u6B63\u6587\uFF09" },
      url: `${ORIGIN}/short-video/${id}`,
      media: media.length ? media : void 0,
      repliesCount: numeric(photo.commentCount),
      favouritesCount: numeric(photo.likeCount),
      repostsCount: void 0
    };
  }
  async function fetchAuthorPosts(user, cookies) {
    try {
      const data = await graphql("visionProfilePhotoList", { userId: user.id, pcursor: "", page: "profile" }, GQL_PROFILE_PHOTO_LIST, cookies, `${ORIGIN}/profile/${user.id}`);
      const page = asObj(data.visionProfilePhotoList) || {};
      return arr(page.feeds).slice(0, 3).map(mapPost).filter((p) => Boolean(p));
    } catch {
      return [];
    }
  }
  async function timelinePage(page, context) {
    const owner = context.accountId || "local";
    const cookies = await readSession(context);
    const feedCursor = page.direction === "refresh" ? "" : str(page.cursor);
    let feedError;
    try {
      const feed = await fetchFollowingFeedPage(feedCursor, cookies, context);
      const authors = authorsFromPosts(feed.posts);
      if (authors.length) {
        const known = await readFollowing(owner);
        const map = new Map(known.map((u) => [u.id, u]));
        for (const u of authors) map.set(u.id, u);
        await saveFollowing(owner, [...map.values()], Date.now()).catch(() => void 0);
      }
      return {
        items: feed.posts.map((post) => ({ type: "post", post })),
        olderCursor: feed.hasMore ? feed.cursor : void 0,
        endReached: !feed.hasMore
      };
    } catch (e) {
      feedError = e;
    }
    let users = await readFollowing(owner);
    if (!users.length) {
      try {
        users = await fetchFollowing(cookies);
        if (users.length) await saveFollowing(owner, users, Date.now()).catch(() => void 0);
      } catch {
      }
    }
    if (!users.length) {
      if (feedError) throw feedError;
      return { items: [], endReached: true };
    }
    const batch = Math.max(1, Math.min(page.limit || 8, 10));
    const start = page.direction === "older" ? Math.max(0, parseInt(page.cursor || "0", 10) || 0) : 0;
    const slice = users.slice(start, start + batch);
    const posts = [];
    for (const user of slice) posts.push(...await fetchAuthorPosts(user, cookies));
    posts.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const next = start + slice.length;
    return { items: posts.map((post) => ({ type: "post", post })), olderCursor: next < users.length ? String(next) : void 0, endReached: next >= users.length };
  }
  async function fetchProfileById(id, cookies, context) {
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
    } catch {
    }
    const users = await readFollowing(context?.accountId || "local");
    const hit = users.find((u) => u.id === id || u.name === id);
    if (hit) {
      return { key: { id, host: HOST }, handle: id, displayName: hit.name || "\u5FEB\u624B\u7528\u6237", avatarUrl: hit.avatar, url: `${ORIGIN}/profile/${id}` };
    }
    if (context) {
      const self = await fetchSelf(cookies, context);
      if (self && (self.key.id === id || self.handle === id)) return self;
    }
    fail("NotFound", "error.userNotFound", "\u5FEB\u624B\u7528\u6237\u4E0D\u5B58\u5728\u6216\u6682\u65F6\u65E0\u6CD5\u8BBF\u95EE");
  }
  async function profileTimelinePage(request, context) {
    const cookies = await readSession(context);
    const cursor = request.page.direction === "refresh" ? "" : str(request.page.cursor);
    const data = await graphql(
      "visionProfilePhotoList",
      { userId: request.profile.id, pcursor: cursor, page: "profile" },
      GQL_PROFILE_PHOTO_LIST,
      cookies,
      `${ORIGIN}/profile/${request.profile.id}`,
      context
    );
    const page = asObj(data.visionProfilePhotoList) || {};
    const posts = arr(page.feeds).map(mapPost).filter((p) => Boolean(p));
    const next = str(page.pcursor);
    const more = Boolean(next) && next !== "no_more" && next !== cursor;
    return {
      items: posts.map((post) => ({ type: "post", post })),
      olderCursor: more ? next : void 0,
      endReached: !more
    };
  }
  function mapComment(photoId, raw, parentId) {
    const c = asObj(raw);
    if (!c) return void 0;
    const cid = str(c.commentId || c.id);
    if (!cid) return void 0;
    const authorId = str(c.authorId || c.author?.id);
    const ts = numeric(c.timestamp) || 0;
    return {
      key: { id: `${photoId}-c${cid}`, host: HOST },
      author: authorId ? {
        key: { id: authorId, host: HOST },
        handle: authorId,
        displayName: str(c.authorName || "\u5FEB\u624B\u7528\u6237"),
        avatarUrl: https(c.headurl) || https(asObj(c.author)?.headerUrl),
        url: `${ORIGIN}/profile/${authorId}`
      } : void 0,
      createdAt: new Date(ts > 1e12 ? ts : ts * 1e3 || Date.now()).toISOString(),
      content: { format: "plain", value: str(c.content) || "\uFF08\u65E0\u5185\u5BB9\uFF09" },
      replyTo: { id: parentId || photoId, host: HOST }
    };
  }
  async function fetchComments(photoId, cursor, cookies, context) {
    try {
      const data = await graphql(
        "commentListQuery",
        { photoId, pcursor: cursor },
        GQL_COMMENT_LIST,
        cookies,
        `${ORIGIN}/short-video/${photoId}`,
        context
      );
      const box = asObj(data.visionCommentList) || {};
      const items = [];
      for (const raw of arr(box.rootComments)) {
        const root = mapComment(photoId, raw);
        if (root) items.push(root);
        const rootId = str(asObj(raw)?.commentId);
        for (const sub of arr(asObj(raw)?.subComments)) {
          const mapped = mapComment(photoId, sub, `${photoId}-c${rootId}`);
          if (mapped) items.push(mapped);
        }
      }
      const next = str(box.pcursor);
      const hasMore = Boolean(next) && next !== "no_more" && next !== cursor && items.length > 0;
      return { items, cursor: next, hasMore, total: numeric(box.commentCount) };
    } catch {
      return { items: [], cursor: "", hasMore: false };
    }
  }
  async function postDetailPage(id, context) {
    const cookies = await readSession(context);
    const data = await graphql("visionVideoDetail", { photoId: id, page: "detail" }, GQL_VIDEO_DETAIL, cookies, `${ORIGIN}/short-video/${id}`, context);
    const detail = asObj(data.visionVideoDetail) || {};
    const photo = asObj(detail.photo);
    const author = asObj(detail.author);
    const post = photo ? mapPost({ photo, author }) : void 0;
    if (!post) fail("NotFound", "error.postNotFound", "\u5FEB\u624B\u4F5C\u54C1\u4E0D\u5B58\u5728\u6216\u6682\u65F6\u65E0\u6CD5\u8BBF\u95EE");
    let preview;
    if ((numeric(photo?.commentCount) || 0) > 0) {
      const comments = await fetchComments(id, "", cookies, context);
      if (comments.items.length) preview = { items: comments.items.slice(0, 8), totalCount: comments.total || comments.items.length };
    }
    return { post, presentation: preview ? { replyPreview: preview } : void 0 };
  }
  async function postContextPage(id, page, context) {
    const cookies = await readSession(context);
    const cursor = page.direction === "refresh" ? "" : str(page.cursor);
    const result = await fetchComments(id, cursor, cookies, context);
    return {
      items: result.items.map((post) => ({ type: "post", post })),
      olderCursor: result.hasMore ? result.cursor : void 0,
      endReached: !result.hasMore
    };
  }
  async function relationState(key, context) {
    const users = await readFollowing(context.accountId || "local");
    return { profileKey: key, following: users.some((u) => u.id === key.id) };
  }
  async function relationMutate(request, context) {
    const key = request.key;
    if (request.action !== "Follow" && request.action !== "Unfollow") fail("Unsupported", "error.unsupported", "\u6682\u4E0D\u652F\u6301\u8BE5\u64CD\u4F5C");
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
  async function searchPage(request, context) {
    const cookies = await readSession(context);
    const keyword = str(request.query).trim();
    if (!keyword) return { items: [], endReached: true };
    const cursor = request.page.direction === "refresh" ? "" : str(request.page.cursor);
    if (request.tabId === "users") {
      try {
        const data = await graphql(
          "visionSearchUserList",
          { keyword, pcursor: cursor },
          GQL_SEARCH_USER,
          cookies,
          `${ORIGIN}/search/user?searchKey=${encodeURIComponent(keyword)}`,
          context
        );
        const box = asObj(data.visionSearchUserList) || {};
        const seen = /* @__PURE__ */ new Set();
        const items = arr(box.users).map(asObj).filter(Boolean).map((u) => {
          const mapped = mapProfile(u);
          return {
            ...mapped,
            avatarUrl: https(u.avatar) || mapped.avatarUrl,
            description: u.description ? { format: "plain", value: str(u.description) } : void 0,
            followersCount: numeric(u.followerCount)
          };
        }).filter((p) => p.key.id && !seen.has(p.key.id) && seen.add(p.key.id));
        const next = str(box.pcursor);
        const more = Boolean(next) && next !== "no_more" && next !== cursor && items.length > 0;
        return { items, olderCursor: more ? next : void 0, endReached: !more };
      } catch {
        return { items: [], endReached: true };
      }
    }
    try {
      const data = await graphql(
        "visionSearchPhoto",
        { keyword, pcursor: cursor },
        GQL_SEARCH_PHOTO,
        cookies,
        `${ORIGIN}/search/video?searchKey=${encodeURIComponent(keyword)}`,
        context
      );
      const box = asObj(data.visionSearchPhoto) || {};
      const posts = arr(box.feeds).map(mapPost).filter((p) => Boolean(p));
      const next = str(box.pcursor);
      const more = Boolean(next) && next !== "no_more" && next !== cursor && posts.length > 0;
      return {
        items: posts.map((post) => ({ type: "post", post })),
        olderCursor: more ? next : void 0,
        endReached: !more
      };
    } catch {
      return { items: [], endReached: true };
    }
  }
  defineFlareSocialPlugin({
    login: {
      browser: {
        begin() {
          return { type: "webCookie", startUrl: "https://passport.kuaishou.com/pc/account/login/?sid=kuaishou.web.athena&callback=https%3A%2F%2Fwww.kuaishou.com%2F" };
        },
        async check(request, context) {
          const cookies = request.cookies.cookies.filter((c) => Boolean(c.value)).map(({ name, value }) => ({ name, value }));
          const domains = [...new Set(request.cookies.cookies.map((c) => {
            const m = /^[a-z][a-z0-9+.-]*:\/\/([^/:?#]+)/i.exec(String(c.sourceUrl));
            return m ? m[1] : String(c.sourceUrl);
          }).filter(Boolean))];
          if (domains.length) await saveLoginDomains(domains).catch(() => void 0);
          if (!cookies.length) return { type: "pending" };
          const apiToken = cookieValue(cookies, "kuaishou.web.athena_ph") || cookieValue(cookies, "kuaishou.web.cp.api_ph") || cookieValue(cookies, "kuaishou.web.api_ph");
          const hasLoginCookie = Boolean(cookieValue(cookies, "passToken")) && Boolean(cookieValue(cookies, "userId") || apiToken || cookieValue(cookies, "kuaishou.server.web_st") || cookieValue(cookies, "kuaishou.server.webday7_st")) || Boolean(apiToken) && Boolean(cookieValue(cookies, "userId") || cookieValue(cookies, "kuaishou.web.athena_st") || cookieValue(cookies, "kuaishou.web.api_st") || cookieValue(cookies, "kuaishou.web.cp.api_st") || cookieValue(cookies, "kuaishou.server.web_st"));
          if (!hasLoginCookie) return { type: "pending" };
          const map = /* @__PURE__ */ new Map();
          for (const c of cookies) map.set(c.name, c.value);
          await enrichLoginCookies(map);
          const enriched = [...map.entries()].map(([name, value]) => ({ name, value }));
          const fetched = await fetchSelf(enriched, context);
          const uid = cookieValue(enriched, "userId") || cookieValue(enriched, "kuaishou.web.cp.api_ph") || cookieValue(enriched, "kuaishou.web.api_ph") || "kuaishou-local";
          const profile = fetched || {
            key: { id: uid, host: HOST },
            handle: uid,
            displayName: "\u5FEB\u624B\u7528\u6237",
            url: `${ORIGIN}/profile/${uid}`
          };
          await saveSelfProfile(profile);
          try {
            const following = await fetchFollowing(enriched);
            if (following.length) await saveFollowing(profile.key.id, following, Date.now());
          } catch {
          }
          return {
            type: "success",
            value: {
              accountId: profile.key.id,
              origin: context.origin,
              credential: { cookies: [...map.entries()].map(([name, value]) => ({ name, value })) },
              profile,
              capabilities: CAPABILITIES
            }
          };
        }
      },
      // 手动导入浏览器 Cookie：在电脑浏览器登录 www.kuaishou.com 后，从 DevTools 复制完整 Cookie 粘贴，
      // 可绕开 WebView 里 passport 登录被风控拒绝（[201796964]）以及 HttpOnly webday7 捕获不到的问题。
      import: {
        async begin(request, context) {
          const raw = str(request.values.cookie);
          if (!raw.trim()) fail("InvalidArgument", "error.cookieRequired", "\u8BF7\u5148\u7C98\u8D34\u6D4F\u89C8\u5668 Cookie");
          const cookies = parseCookieString(raw);
          if (!cookies.length) fail("InvalidArgument", "error.cookieInvalid", "\u672A\u4ECE\u7C98\u8D34\u5185\u5BB9\u89E3\u6790\u5230\u6709\u6548 Cookie");
          const hasKey = cookieValue(cookies, "webday7_st") || cookieValue(cookies, "kuaishou.server.webday7_st") || cookieValue(cookies, "passToken") || cookieValue(cookies, "kuaishou.web.cp.api_ph") || cookieValue(cookies, "kuaishou.web.athena_ph") || cookieValue(cookies, "kuaishou.web.api_ph");
          if (!hasKey) fail("AuthenticationRequired", "error.cookieInvalid", "Cookie \u7F3A\u5C11\u767B\u5F55\u51ED\u636E\uFF08\u9700\u542B webday7_st / passToken / *api_ph \u4E4B\u4E00\uFF09");
          const fetched = await fetchSelf(cookies, context);
          if (!fetched) fail("AuthenticationRequired", "error.cookieInvalid", "Cookie \u6821\u9A8C\u5931\u8D25\uFF1A\u65E0\u6CD5\u7528\u5176\u83B7\u53D6\u5F53\u524D\u767B\u5F55\u7528\u6237\uFF0C\u8BF7\u786E\u8BA4\u5DF2\u767B\u5F55 www.kuaishou.com \u4E14 Cookie \u5B8C\u6574");
          const profile = fetched;
          await saveSelfProfile(profile);
          try {
            const following = await fetchFollowing(cookies);
            if (following.length) await saveFollowing(profile.key.id, following, Date.now());
          } catch {
          }
          return {
            type: "success",
            value: {
              accountId: profile.key.id,
              origin: context.origin,
              credential: { cookies },
              profile,
              capabilities: CAPABILITIES
            }
          };
        }
      }
    },
    capabilities: {
      accountCapabilities: { negotiate: () => ({ capabilities: CAPABILITIES }) },
      timeline: { async page({ page }, context) {
        return timelinePage(page, context);
      } },
      profile: {
        async byId(request, context) {
          return fetchProfileById(request.key.id, await readSession(context), context);
        },
        async byHandle(request, context) {
          const cookies = await readSession(context);
          const users = await readFollowing(context.accountId || "local");
          const hit = users.find((u) => u.id === request.handle || u.name === request.handle);
          return fetchProfileById(hit?.id || request.handle, cookies, context);
        },
        async timeline(request, context) {
          return profileTimelinePage(request, context);
        }
      },
      post: {
        async detail(request, context) {
          return postDetailPage(request.key.id, context);
        },
        async context(request, context) {
          return postContextPage(request.key.id, request.page, context);
        }
      },
      relation: {
        async state(request, context) {
          return relationState(request.key, context);
        },
        async mutate(request, context) {
          return relationMutate(request, context);
        }
      },
      search: {
        async searchPage(request, context) {
          return searchPage(request, context);
        }
      }
    }
  });
})();
