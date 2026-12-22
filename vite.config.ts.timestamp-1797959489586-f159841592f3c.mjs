// vite.config.ts
import { defineConfig } from "file:///D:/smart-employee-system/node_modules/vite/dist/node/index.js";
import react from "file:///D:/smart-employee-system/node_modules/@vitejs/plugin-react/dist/index.js";
import path from "path";
import fs from "fs";
import { VitePWA } from "file:///D:/smart-employee-system/node_modules/vite-plugin-pwa/dist/index.js";
var currentBuildTime = (/* @__PURE__ */ new Date()).toISOString();
function versionPlugin() {
  return {
    name: "version-generator",
    buildStart() {
      try {
        const payload = JSON.stringify({
          buildTime: currentBuildTime,
          timestamp: Date.now(),
          version: "1.2.0"
        }, null, 2);
        if (!fs.existsSync("public")) fs.mkdirSync("public", { recursive: true });
        fs.writeFileSync("public/version.json", payload);
      } catch (e) {
      }
    },
    generateBundle() {
      if (typeof this?.emitFile === "function") {
        this.emitFile({
          type: "asset",
          fileName: "version.json",
          source: JSON.stringify({
            buildTime: currentBuildTime,
            timestamp: Date.now(),
            version: "1.2.0"
          }, null, 2)
        });
      }
    }
  };
}
var vite_config_default = defineConfig({
  define: {
    __APP_BUILD_TIME__: JSON.stringify(currentBuildTime),
    "process.env": {}
  },
  server: {
    port: 3e3,
    host: "0.0.0.0",
    allowedHosts: true
  },
  resolve: {
    alias: {
      "@": path.resolve("./src")
    }
  },
  plugins: [
    react(),
    versionPlugin(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.ico", "apple-touch-icon.png", "mask-icon.svg", "sw-push-handler.js"],
      devOptions: {
        enabled: false
      },
      workbox: {
        importScripts: ["/sw-push-handler.js"],
        globPatterns: ["**/*.{js,css,html,png,svg,json}"],
        globIgnores: ["**/version.json"],
        navigateFallbackDenylist: [/^\/version\.json/, /^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cdn\.tailwindcss\.com\/.*/i,
            handler: "CacheFirst",
            options: { cacheName: "tailwind-cache", expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 } }
          },
          {
            urlPattern: /^https:\/\/cdnjs\.cloudflare\.com\/.*/i,
            handler: "CacheFirst",
            options: { cacheName: "icons-cache" }
          }
        ]
      },
      manifest: {
        id: "/",
        name: "\u0646\u0638\u0627\u0645 \u0627\u0644\u0645\u0648\u0638\u0641\u064A\u0646 \u0627\u0644\u0630\u0643\u064A",
        short_name: "\u0646\u0638\u0627\u0645 \u0627\u0644\u0645\u0648\u0638\u0641\u064A\u0646",
        description: "\u0646\u0638\u0627\u0645 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0648\u0638\u0641\u064A\u0646 \u0648\u0627\u0644\u0645\u0646\u0627\u0648\u0628\u0627\u062A \u0648\u0627\u0644\u062F\u0631\u062F\u0634\u0629 \u0627\u0644\u0641\u0648\u0631\u064A\u0629 \u0648\u0627\u0644\u0645\u0647\u0627\u0645 \u0627\u0644\u0637\u0628\u064A\u0629",
        theme_color: "#1e293b",
        background_color: "#0f172a",
        display: "standalone",
        start_url: "/",
        scope: "/",
        launch_handler: {
          client_mode: ["navigate-new", "navigate-existing"]
        },
        icons: [
          {
            src: "/app-icon-3d.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/app-icon-3d.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/app-icon-3d.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          }
        ]
      }
    })
  ],
  build: {
    outDir: "dist",
    rollupOptions: {
      output: {
        manualChunks: void 0
      }
    }
  }
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCJEOlxcXFxzbWFydC1lbXBsb3llZS1zeXN0ZW1cIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfZmlsZW5hbWUgPSBcIkQ6XFxcXHNtYXJ0LWVtcGxveWVlLXN5c3RlbVxcXFx2aXRlLmNvbmZpZy50c1wiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9pbXBvcnRfbWV0YV91cmwgPSBcImZpbGU6Ly8vRDovc21hcnQtZW1wbG95ZWUtc3lzdGVtL3ZpdGUuY29uZmlnLnRzXCI7XG5pbXBvcnQgeyBkZWZpbmVDb25maWcgfSBmcm9tICd2aXRlJztcbmltcG9ydCByZWFjdCBmcm9tICdAdml0ZWpzL3BsdWdpbi1yZWFjdCc7XG5pbXBvcnQgcGF0aCBmcm9tICdwYXRoJztcbmltcG9ydCBmcyBmcm9tICdmcyc7XG5pbXBvcnQgeyBWaXRlUFdBIH0gZnJvbSAndml0ZS1wbHVnaW4tcHdhJztcblxuY29uc3QgY3VycmVudEJ1aWxkVGltZSA9IG5ldyBEYXRlKCkudG9JU09TdHJpbmcoKTtcblxuZnVuY3Rpb24gdmVyc2lvblBsdWdpbigpOiBhbnkge1xuICByZXR1cm4ge1xuICAgIG5hbWU6ICd2ZXJzaW9uLWdlbmVyYXRvcicsXG4gICAgYnVpbGRTdGFydCgpIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHBheWxvYWQgPSBKU09OLnN0cmluZ2lmeSh7XG4gICAgICAgICAgYnVpbGRUaW1lOiBjdXJyZW50QnVpbGRUaW1lLFxuICAgICAgICAgIHRpbWVzdGFtcDogRGF0ZS5ub3coKSxcbiAgICAgICAgICB2ZXJzaW9uOiAnMS4yLjAnXG4gICAgICAgIH0sIG51bGwsIDIpO1xuICAgICAgICBpZiAoIWZzLmV4aXN0c1N5bmMoJ3B1YmxpYycpKSBmcy5ta2RpclN5bmMoJ3B1YmxpYycsIHsgcmVjdXJzaXZlOiB0cnVlIH0pO1xuICAgICAgICBmcy53cml0ZUZpbGVTeW5jKCdwdWJsaWMvdmVyc2lvbi5qc29uJywgcGF5bG9hZCk7XG4gICAgICB9IGNhdGNoIChlKSB7fVxuICAgIH0sXG4gICAgZ2VuZXJhdGVCdW5kbGUodGhpczogYW55KSB7XG4gICAgICBpZiAodHlwZW9mIHRoaXM/LmVtaXRGaWxlID09PSAnZnVuY3Rpb24nKSB7XG4gICAgICAgIHRoaXMuZW1pdEZpbGUoe1xuICAgICAgICAgIHR5cGU6ICdhc3NldCcsXG4gICAgICAgICAgZmlsZU5hbWU6ICd2ZXJzaW9uLmpzb24nLFxuICAgICAgICAgIHNvdXJjZTogSlNPTi5zdHJpbmdpZnkoe1xuICAgICAgICAgICAgYnVpbGRUaW1lOiBjdXJyZW50QnVpbGRUaW1lLFxuICAgICAgICAgICAgdGltZXN0YW1wOiBEYXRlLm5vdygpLFxuICAgICAgICAgICAgdmVyc2lvbjogJzEuMi4wJ1xuICAgICAgICAgIH0sIG51bGwsIDIpXG4gICAgICAgIH0pO1xuICAgICAgfVxuICAgIH1cbiAgfTtcbn1cblxuZXhwb3J0IGRlZmF1bHQgZGVmaW5lQ29uZmlnKHtcbiAgZGVmaW5lOiB7XG4gICAgX19BUFBfQlVJTERfVElNRV9fOiBKU09OLnN0cmluZ2lmeShjdXJyZW50QnVpbGRUaW1lKSxcbiAgICAncHJvY2Vzcy5lbnYnOiB7fSxcbiAgfSxcbiAgc2VydmVyOiB7XG4gICAgcG9ydDogMzAwMCxcbiAgICBob3N0OiAnMC4wLjAuMCcsXG4gICAgYWxsb3dlZEhvc3RzOiB0cnVlLFxuICB9LFxuICByZXNvbHZlOiB7XG4gICAgYWxpYXM6IHtcbiAgICAgICdAJzogcGF0aC5yZXNvbHZlKCcuL3NyYycpLFxuICAgIH1cbiAgfSxcbiAgcGx1Z2luczogW1xuICAgIHJlYWN0KCksXG4gICAgdmVyc2lvblBsdWdpbigpLFxuICAgIFZpdGVQV0Eoe1xuICAgICAgcmVnaXN0ZXJUeXBlOiAncHJvbXB0JyxcbiAgICAgIGluY2x1ZGVBc3NldHM6IFsnZmF2aWNvbi5pY28nLCAnYXBwbGUtdG91Y2gtaWNvbi5wbmcnLCAnbWFzay1pY29uLnN2ZycsICdzdy1wdXNoLWhhbmRsZXIuanMnXSxcbiAgICAgIGRldk9wdGlvbnM6IHtcbiAgICAgICAgZW5hYmxlZDogZmFsc2VcbiAgICAgIH0sXG4gICAgICB3b3JrYm94OiB7XG4gICAgICAgIGltcG9ydFNjcmlwdHM6IFsnL3N3LXB1c2gtaGFuZGxlci5qcyddLFxuICAgICAgICBnbG9iUGF0dGVybnM6IFsnKiovKi57anMsY3NzLGh0bWwscG5nLHN2Zyxqc29ufSddLFxuICAgICAgICBnbG9iSWdub3JlczogWycqKi92ZXJzaW9uLmpzb24nXSxcbiAgICAgICAgbmF2aWdhdGVGYWxsYmFja0RlbnlsaXN0OiBbL15cXC92ZXJzaW9uXFwuanNvbi8sIC9eXFwvYXBpXFwvL10sXG4gICAgICAgIHJ1bnRpbWVDYWNoaW5nOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgdXJsUGF0dGVybjogL15odHRwczpcXC9cXC9jZG5cXC50YWlsd2luZGNzc1xcLmNvbVxcLy4qL2ksXG4gICAgICAgICAgICBoYW5kbGVyOiAnQ2FjaGVGaXJzdCcsXG4gICAgICAgICAgICBvcHRpb25zOiB7IGNhY2hlTmFtZTogJ3RhaWx3aW5kLWNhY2hlJywgZXhwaXJhdGlvbjogeyBtYXhFbnRyaWVzOiAxMCwgbWF4QWdlU2Vjb25kczogNjAgKiA2MCAqIDI0ICogMzY1IH0gfVxuICAgICAgICAgIH0sXG4gICAgICAgICAge1xuICAgICAgICAgICAgdXJsUGF0dGVybjogL15odHRwczpcXC9cXC9jZG5qc1xcLmNsb3VkZmxhcmVcXC5jb21cXC8uKi9pLFxuICAgICAgICAgICAgaGFuZGxlcjogJ0NhY2hlRmlyc3QnLFxuICAgICAgICAgICAgb3B0aW9uczogeyBjYWNoZU5hbWU6ICdpY29ucy1jYWNoZScgfVxuICAgICAgICAgIH1cbiAgICAgICAgXVxuICAgICAgfSxcbiAgICAgIG1hbmlmZXN0OiB7XG4gICAgICAgIGlkOiAnLycsXG4gICAgICAgIG5hbWU6IFwiXHUwNjQ2XHUwNjM4XHUwNjI3XHUwNjQ1IFx1MDYyN1x1MDY0NFx1MDY0NVx1MDY0OFx1MDYzOFx1MDY0MVx1MDY0QVx1MDY0NiBcdTA2MjdcdTA2NDRcdTA2MzBcdTA2NDNcdTA2NEFcIixcbiAgICAgICAgc2hvcnRfbmFtZTogXCJcdTA2NDZcdTA2MzhcdTA2MjdcdTA2NDUgXHUwNjI3XHUwNjQ0XHUwNjQ1XHUwNjQ4XHUwNjM4XHUwNjQxXHUwNjRBXHUwNjQ2XCIsXG4gICAgICAgIGRlc2NyaXB0aW9uOiBcIlx1MDY0Nlx1MDYzOFx1MDYyN1x1MDY0NSBcdTA2MjVcdTA2MkZcdTA2MjdcdTA2MzFcdTA2MjkgXHUwNjI3XHUwNjQ0XHUwNjQ1XHUwNjQ4XHUwNjM4XHUwNjQxXHUwNjRBXHUwNjQ2IFx1MDY0OFx1MDYyN1x1MDY0NFx1MDY0NVx1MDY0Nlx1MDYyN1x1MDY0OFx1MDYyOFx1MDYyN1x1MDYyQSBcdTA2NDhcdTA2MjdcdTA2NDRcdTA2MkZcdTA2MzFcdTA2MkZcdTA2MzRcdTA2MjkgXHUwNjI3XHUwNjQ0XHUwNjQxXHUwNjQ4XHUwNjMxXHUwNjRBXHUwNjI5IFx1MDY0OFx1MDYyN1x1MDY0NFx1MDY0NVx1MDY0N1x1MDYyN1x1MDY0NSBcdTA2MjdcdTA2NDRcdTA2MzdcdTA2MjhcdTA2NEFcdTA2MjlcIixcbiAgICAgICAgdGhlbWVfY29sb3I6IFwiIzFlMjkzYlwiLFxuICAgICAgICBiYWNrZ3JvdW5kX2NvbG9yOiBcIiMwZjE3MmFcIixcbiAgICAgICAgZGlzcGxheTogXCJzdGFuZGFsb25lXCIsXG4gICAgICAgIHN0YXJ0X3VybDogXCIvXCIsXG4gICAgICAgIHNjb3BlOiBcIi9cIixcbiAgICAgICAgbGF1bmNoX2hhbmRsZXI6IHtcbiAgICAgICAgICBjbGllbnRfbW9kZTogW1wibmF2aWdhdGUtbmV3XCIsIFwibmF2aWdhdGUtZXhpc3RpbmdcIl1cbiAgICAgICAgfSBhcyBhbnksXG4gICAgICAgIGljb25zOiBbXG4gICAgICAgICAge1xuICAgICAgICAgICAgc3JjOiBcIi9hcHAtaWNvbi0zZC5wbmdcIixcbiAgICAgICAgICAgIHNpemVzOiBcIjE5MngxOTJcIixcbiAgICAgICAgICAgIHR5cGU6IFwiaW1hZ2UvcG5nXCIsXG4gICAgICAgICAgICBwdXJwb3NlOiBcImFueVwiXG4gICAgICAgICAgfSxcbiAgICAgICAgICB7XG4gICAgICAgICAgICBzcmM6IFwiL2FwcC1pY29uLTNkLnBuZ1wiLFxuICAgICAgICAgICAgc2l6ZXM6IFwiNTEyeDUxMlwiLFxuICAgICAgICAgICAgdHlwZTogXCJpbWFnZS9wbmdcIixcbiAgICAgICAgICAgIHB1cnBvc2U6IFwiYW55XCJcbiAgICAgICAgICB9LFxuICAgICAgICAgIHtcbiAgICAgICAgICAgIHNyYzogXCIvYXBwLWljb24tM2QucG5nXCIsXG4gICAgICAgICAgICBzaXplczogXCI1MTJ4NTEyXCIsXG4gICAgICAgICAgICB0eXBlOiBcImltYWdlL3BuZ1wiLFxuICAgICAgICAgICAgcHVycG9zZTogXCJtYXNrYWJsZVwiXG4gICAgICAgICAgfVxuICAgICAgICBdXG4gICAgICB9XG4gICAgfSlcbiAgXSxcbiAgYnVpbGQ6IHtcbiAgICBvdXREaXI6ICdkaXN0JyxcbiAgICByb2xsdXBPcHRpb25zOiB7XG4gICAgICBvdXRwdXQ6IHtcbiAgICAgICAgbWFudWFsQ2h1bmtzOiB1bmRlZmluZWRcbiAgICAgIH1cbiAgICB9XG4gIH1cbn0pO1xuIl0sCiAgIm1hcHBpbmdzIjogIjtBQUNBLFNBQVMsb0JBQW9CO0FBQzdCLE9BQU8sV0FBVztBQUNsQixPQUFPLFVBQVU7QUFDakIsT0FBTyxRQUFRO0FBQ2YsU0FBUyxlQUFlO0FBRXhCLElBQU0sb0JBQW1CLG9CQUFJLEtBQUssR0FBRSxZQUFZO0FBRWhELFNBQVMsZ0JBQXFCO0FBQzVCLFNBQU87QUFBQSxJQUNMLE1BQU07QUFBQSxJQUNOLGFBQWE7QUFDWCxVQUFJO0FBQ0YsY0FBTSxVQUFVLEtBQUssVUFBVTtBQUFBLFVBQzdCLFdBQVc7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
