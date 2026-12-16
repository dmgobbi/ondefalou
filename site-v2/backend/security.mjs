// Security headers shared by the static site (_headers, written by lib/hosting.mjs) and the Pages Functions that serve HTML
// (backend/share.mjs), since Cloudflare Pages does not apply _headers to Function responses.
//   THEME_INIT          the one inline <script> every page runs in <head> (lib/shell.mjs); the CSP allows exactly it by hash
//   THEME_INIT_SHA256   base64 sha256 of THEME_INIT; lib/hosting.mjs recomputes it at build time and fails the build if it drifts
//   CSP                 Content-Security-Policy for every HTML page
//   SECURITY_HEADERS    [name, value] pairs sent on every response
export const THEME_INIT = "document.documentElement.classList.add('js');(function(){try{var t=localStorage.getItem('gigacast-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}})();";
export const THEME_INIT_SHA256 = 'TefFNpTO/wzi2fpCt7fs0vHl5HJGnXkT6rAFo/y+XMc=';
/* External origins, and why:
   www.youtube.com          iframe_api script (episode pages) and its player frame
   www.youtube-nocookie.com the embedded players (episode, floating mini player, clips)
   i.ytimg.com              video thumbnails
   cdn.jsdelivr.net         transformers.js + ONNX Runtime for on-device semantic search ('wasm-unsafe-eval' compiles its WASM; ONNX Runtime also imports a blob: module it builds itself)
   static.cloudflareinsights.com / cloudflareinsights.com   Cloudflare Web Analytics beacon (cookie-free), if enabled
   connect-src https:       the visitor's own LLM provider (Gemini, OpenAI, Anthropic, xAI, OpenRouter) and the Hugging Face model files */
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'sha256-" + THEME_INIT_SHA256 + "' 'wasm-unsafe-eval' blob: https://www.youtube.com https://cdn.jsdelivr.net https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "font-src 'self'",
  "connect-src 'self' https:",
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join('; ');
export const SECURITY_HEADERS = [
  ['Content-Security-Policy', CSP],
  ['Strict-Transport-Security', 'max-age=31536000; includeSubDomains'],
  ['X-Frame-Options', 'DENY'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  ['Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'],
];
