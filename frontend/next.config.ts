import type { NextConfig } from 'next';
import path from 'path';
import dotenv from 'dotenv';

// Load environment variables from root
dotenv.config({ path: path.resolve(process.cwd(), '../.env.frontend') });

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001',
    NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001',
  },
};

export default nextConfig;
