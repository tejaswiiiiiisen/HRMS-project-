import type { NextConfig } from "next";
import fs from "fs";
import path from "path";

// Auto-delete the deprecated middleware.ts file if it exists to avoid Next.js startup conflict
const middlewarePath = path.join(process.cwd(), "src", "middleware.ts");
if (fs.existsSync(middlewarePath)) {
  try {
    fs.unlinkSync(middlewarePath);
    console.log("Successfully removed deprecated src/middleware.ts to resolve proxy conflict.");
  } catch (err) {
    console.error("Failed to auto-remove deprecated src/middleware.ts:", err);
  }
}

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: false,
  devIndicators: false,
  compress: true,
  poweredByHeader: false,
  allowedDevOrigins: ["192.168.1.6", "192.168.43.68", "localhost"],
  experimental: {
    optimizePackageImports: [
      "lucide-react",
      "recharts",
      "@tabler/icons-react",
      "date-fns",
      "lodash",
      "framer-motion",
      "sonner",
      "clsx",
      "tailwind-merge"
    ]
  }
};

export default nextConfig;
