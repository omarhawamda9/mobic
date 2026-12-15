/** @type {import('next').NextConfig} */
const nextConfig = {
  // the dev-only badge sat over the sidebar and the mobile tab bar, which made dev screenshots misleading
  devIndicators: false,
  webpack(config) {
    // revision notes are plain Markdown files under /content/notes, imported as text
    config.module.rules.push({ test: /\.md$/, type: "asset/source" });
    return config;
  },
};
export default nextConfig;
