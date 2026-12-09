export async function onRequest(context) {
  const url = new URL(context.request.url);
  const backendOrigin = context.env.BACKEND_ORIGIN;

  if (!backendOrigin) {
    return new Response("Missing BACKEND_ORIGIN environment variable", { status: 500 });
  }

  // 1. 静态资源优先由 Cloudflare Pages 边缘提供；若边缘构建落后或失败导致缺失（404 或回退 text/html），自动回源后端取同次构建资源
  if (url.pathname.startsWith("/assets/")) {
    const assetRes = await context.next();
    const ct = (assetRes.headers.get("content-type") || "").toLowerCase();
    if (assetRes.status !== 404 && !ct.includes("text/html")) {
      return assetRes;
    }
  }

  // 2. /admin 308 规范化跳转到 /admin/
  if (url.pathname === "/admin") {
    return Response.redirect(new URL("/admin/", url.origin).toString(), 308);
  }

  // 3. 管理后台 SPA：静态文件优先，子路径刷新回退到 /admin/index.html
  if (url.pathname.startsWith("/admin/")) {
    const adminRes = await context.next();
    if (adminRes.status !== 404) {
      return adminRes;
    }
    return context.env.ASSETS.fetch(new URL("/admin/index.html", url.origin));
  }

  // 3.5 公开的 Spotify PKCE Client ID（非密钥，允许在 Cloudflare Pages 环境变量中按需配置）
  if (url.pathname === "/api/spotify-config" && context.request.method === "GET") {
    const clientId = (context.env.SPOTIFY_CLIENT_ID || context.env.VITE_SPOTIFY_CLIENT_ID || "").trim();
    return new Response(JSON.stringify({ clientId }), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  // 4. Connect RPC：剥离 /rpc 前缀后转发至 Go 后端，其余路径原样转发
  const targetPath = url.pathname.startsWith("/rpc/")
    ? url.pathname.slice(4)
    : url.pathname;
  const targetUrl = new URL(targetPath + url.search, backendOrigin);

  const headers = new Headers(context.request.headers);
  headers.set("X-Forwarded-Host", url.host);
  headers.set("X-Forwarded-Proto", url.protocol.replace(":", ""));
  const clientIp = context.request.headers.get("CF-Connecting-IP");
  if (clientIp && !headers.has("X-Forwarded-For")) {
    headers.set("X-Forwarded-For", clientIp);
  }
  headers.delete("host");

  const init = {
    method: context.request.method,
    headers,
    redirect: "manual",
  };

  if (context.request.method !== "GET" && context.request.method !== "HEAD") {
    init.body = context.request.body;
  }

  return fetch(targetUrl.toString(), init);
}
