/** @type {import('next').NextConfig} */
// Keep production builds from replacing stylesheets served by next dev.
const nextConfig = {
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
}
module.exports = nextConfig
