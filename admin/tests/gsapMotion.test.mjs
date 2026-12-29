import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ADMIN_ROOT = path.resolve(__dirname, "..");

test("Admin GSAP motion layer is scoped, cleans up, and respects prefers-reduced-motion", async () => {
  const motionSrc = await fs.readFile(
    path.join(ADMIN_ROOT, "src/components/motion/AdminMotion.tsx"),
    "utf8"
  );
  assert.match(motionSrc, /useGSAP/);
  assert.match(motionSrc, /gsap\.registerPlugin\(useGSAP\)/);
  assert.match(motionSrc, /prefers-reduced-motion/);
  assert.match(motionSrc, /scope:\s*containerRef/);
  assert.match(motionSrc, /mm\.revert\(\)/);
  assert.match(motionSrc, /clearProps/);
});

test("All 4 Admin workspaces and shared UI components wire GSAP animations", async () => {
  const files = await Promise.all([
    fs.readFile(path.join(ADMIN_ROOT, "src/app/owner/layout.tsx"), "utf8"),
    fs.readFile(path.join(ADMIN_ROOT, "src/app/manager/layout.tsx"), "utf8"),
    fs.readFile(path.join(ADMIN_ROOT, "src/app/operations/layout.tsx"), "utf8"),
    fs.readFile(path.join(ADMIN_ROOT, "src/app/kitchen/layout.tsx"), "utf8"),
    fs.readFile(path.join(ADMIN_ROOT, "src/components/ui/MetricCard.tsx"), "utf8"),
    fs.readFile(path.join(ADMIN_ROOT, "src/components/ui/SurfaceCard.tsx"), "utf8"),
    fs.readFile(path.join(ADMIN_ROOT, "src/components/ui/ToastProvider.tsx"), "utf8"),
  ]);

  const [owner, manager, ops, kitchen, metric, surface, toast] = files;
  for (const layout of [owner, manager, ops, kitchen]) {
    assert.match(layout, /AdminMotionScope/);
    assert.match(layout, /AdminPageTransition/);
    assert.match(layout, /data-gsap-nav/);
  }
  assert.match(metric, /AdminAnimatedNumber/);
  assert.match(surface, /data-gsap-stagger/);
  assert.match(toast, /useGSAP/);
  assert.match(toast, /prefers-reduced-motion/);
});
