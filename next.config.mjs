/** @type {import('next').NextConfig} */
const config = {
  async redirects() {
    return [
      { source: '/benchmark', destination: '/', permanent: true },
      { source: '/benchmark/:path*', destination: '/:path*', permanent: true },
    ];
  },
};

export default config;
