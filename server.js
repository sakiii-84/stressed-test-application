const express = require("express");
const path = require("path");
const os = require("os");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());

// ── Track active loads ──────────────────────────────────────────────
let memoryStore = [];
let cpuActive = false;
let cpuTimeout = null;

// ── Status endpoint ─────────────────────────────────────────────────
app.get("/api/status", (req, res) => {
  const memUsage = process.memoryUsage();
  const cpuUsage = process.cpuUsage();

  res.json({
    memory: {
      rss: (memUsage.rss / 1024 / 1024).toFixed(2),
      heapUsed: (memUsage.heapUsed / 1024 / 1024).toFixed(2),
      heapTotal: (memUsage.heapTotal / 1024 / 1024).toFixed(2),
      external: (memUsage.external / 1024 / 1024).toFixed(2),
    },
    cpu: {
      user: (cpuUsage.user / 1000).toFixed(2),
      system: (cpuUsage.system / 1000).toFixed(2),
    },
    system: {
      platform: os.platform(),
      arch: os.arch(),
      totalMem: (os.totalmem() / 1024 / 1024 / 1024).toFixed(2),
      freeMem: (os.freemem() / 1024 / 1024 / 1024).toFixed(2),
      cpus: os.cpus().length,
      uptime: process.uptime().toFixed(0),
    },
    loads: {
      memoryActive: memoryStore.length > 0,
      cpuActive: cpuActive,
      memoryChunks: memoryStore.length,
    },
  });
});

// ── Load Memory (allocate ~50MB chunks, safe for demo) ──────────────
app.post("/api/load/memory", (req, res) => {
  try {
    // Allocate a 50MB buffer
    const chunk = Buffer.alloc(50 * 1024 * 1024, "x");
    memoryStore.push(chunk);

    res.json({
      success: true,
      message: `Memory chunk #${memoryStore.length} allocated (50 MB)`,
      totalAllocated: `${memoryStore.length * 50} MB`,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to allocate memory" });
  }
});

// ── Release Memory ──────────────────────────────────────────────────
app.post("/api/release/memory", (req, res) => {
  const count = memoryStore.length;
  memoryStore = [];

  // Hint GC if available
  if (global.gc) global.gc();

  res.json({
    success: true,
    message: `Released ${count} memory chunk(s)`,
  });
});

// ── Load CPU (busy-loop for 10 seconds) ─────────────────────────────
app.post("/api/load/cpu", (req, res) => {
  if (cpuActive) {
    return res.json({ success: false, message: "CPU load already running" });
  }

  cpuActive = true;
  const duration = 10000; // 10 seconds
  const end = Date.now() + duration;

  function burnCPU() {
    const batchEnd = Date.now() + 100; // burn in 100ms batches
    while (Date.now() < batchEnd) {
      Math.sqrt(Math.random() * 999999);
    }
    if (Date.now() < end) {
      cpuTimeout = setImmediate(burnCPU);
    } else {
      cpuActive = false;
      cpuTimeout = null;
    }
  }

  burnCPU();
  res.json({
    success: true,
    message: "CPU load started (10 seconds)",
  });
});

// ── Stop CPU ────────────────────────────────────────────────────────
app.post("/api/release/cpu", (req, res) => {
  if (cpuTimeout) {
    clearImmediate(cpuTimeout);
  }
  cpuActive = false;
  cpuTimeout = null;

  res.json({ success: true, message: "CPU load stopped" });
});

// ── Load Both ───────────────────────────────────────────────────────
app.post("/api/load/both", (req, res) => {
  // Memory
  const chunk = Buffer.alloc(50 * 1024 * 1024, "x");
  memoryStore.push(chunk);

  // CPU
  if (!cpuActive) {
    cpuActive = true;
    const end = Date.now() + 10000;

    function burnCPU() {
      const batchEnd = Date.now() + 100;
      while (Date.now() < batchEnd) {
        Math.sqrt(Math.random() * 999999);
      }
      if (Date.now() < end) {
        cpuTimeout = setImmediate(burnCPU);
      } else {
        cpuActive = false;
        cpuTimeout = null;
      }
    }

    burnCPU();
  }

  res.json({
    success: true,
    message: "Memory + CPU load applied",
    memoryAllocated: `${memoryStore.length * 50} MB`,
  });
});

// ── Release All ─────────────────────────────────────────────────────
app.post("/api/release/all", (req, res) => {
  memoryStore = [];
  if (cpuTimeout) clearImmediate(cpuTimeout);
  cpuActive = false;
  cpuTimeout = null;
  if (global.gc) global.gc();

  res.json({ success: true, message: "All loads released" });
});

// ── Start Server ────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`⚡ Load Test App running on http://localhost:${PORT}`);
});
