export async function onRequest(context) {
  const url = new URL(context.request.url);
  const backendOrigin = context.env.BACKEND_ORIGIN;

  if (!backendOrigin) {
    return new Response("Missing BACKEND_ORIGIN environment variable", { status: 500 });
  }

  // 1. 静态资源由 Cloudflare Pages 直接提供
  if (url.pathname.startsWith("/assets/")) {
    return context.next();
  }

  // 2. 管理后台路由直接由 Cloudflare Pages 提供，子路径刷新回退到后台入口
  if (url.pathname === "/admin" || url.pathname.startsWith("/admin/")) {
    const adminRes = await context.next();
    if (adminRes.status !== 404) {
      return adminRes;
    }
    return context.env.ASSETS.fetch(new URL("/admin/index.html", url.origin));
  }

  // 3. 其余非接口路径先尝试匹配 public 静态文件（如 favicon 等）
  const isBackendRoute =
    url.pathname === "/" ||
    url.pathname.startsWith("/api/") ||
    url.pathname === "/healthz" ||
    url.pathname === "/readyz" ||
    url.pathname === "/rss.xml" ||
    url.pathname === "/sitemap.xml";

  if (!isBackendRoute) {
    const assetRes = await context.next();
    if (assetRes.status !== 404) {
      return assetRes;
    }
  }

  // 4. 页面壳与后端接口反向代理到 Render Go 后端
  const targetUrl = new URL(url.pathname + url.search, backendOrigin);
  const headers = new Headers(context.request.headers);
  headers.set("X-Forwarded-Host", url.host);
  headers.set("X-Forwarded-Proto", url.protocol.replace(":", ""));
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
