// Production: a static export (web/out) that the Python server serves, so running the project needs no Node.
// Development: `pnpm dev` proxies /api to the Python server on port 8000.
const dev = process.env.NODE_ENV !== "production";

/** @type {import('next').NextConfig} */
const config = {
  ...(dev
    ? { async rewrites() { return [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" }]; } }
    : { output: "export", images: { unoptimized: true } }),
};
export default config;
