const express = require("express");
const multer  = require("multer");
const ExcelJS = require("exceljs");
const cors    = require("cors");
const fs      = require("fs");
const path    = require("path");
const crypto  = require("crypto");
const { DatabaseSync } = require("node:sqlite");
const { Readable } = require("stream");

const app  = express();
const PORT = process.env.PORT || 3001;
const AUTH_USERNAME = process.env.AUTH_USERNAME || "admin";
const AUTH_PASSWORD = process.env.AUTH_PASSWORD || "change-me";
const AUTH_TOKEN_SECRET = process.env.AUTH_TOKEN_SECRET || "change-this-secret";
const AUTH_TOKEN_TTL_MS = 1000 * 60 * 60 * 12;
const AUTH_IS_CONFIGURED = Boolean(
  process.env.AUTH_USERNAME &&
  process.env.AUTH_PASSWORD &&
  process.env.AUTH_TOKEN_SECRET
);
const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "stock-manager.db");

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS process_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    processed_at TEXT NOT NULL,
    order_date TEXT NOT NULL,
    stock_file_name TEXT NOT NULL,
    orders_file_name TEXT NOT NULL,
    orders_processed INTEGER NOT NULL,
    skus_updated INTEGER NOT NULL,
    warnings_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id INTEGER NOT NULL,
    sku TEXT NOT NULL,
    previous_stock REAL NOT NULL,
    ordered_qty REAL NOT NULL,
    updated_stock REAL NOT NULL,
    changed_at TEXT NOT NULL,
    FOREIGN KEY (run_id) REFERENCES process_runs(id)
  );

  CREATE TABLE IF NOT EXISTS current_inventory (
    sku TEXT PRIMARY KEY,
    stock REAL NOT NULL,
    updated_at TEXT NOT NULL,
    source_run_id INTEGER,
    FOREIGN KEY (source_run_id) REFERENCES process_runs(id)
  );
`);

app.use(cors({
  exposedHeaders: [
    "Content-Disposition",
    "X-Warnings",
    "X-Orders-Processed",
    "X-SKUs-Updated",
    "X-Stock-Changes",
    "X-Stock-Changes-Truncated",
  ],
}));
app.use(express.json());

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function signTokenPayload(payload) {
  return crypto
    .createHmac("sha256", AUTH_TOKEN_SECRET)
    .update(payload)
    .digest("base64url");
}

function createAuthToken(username) {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      exp: Date.now() + AUTH_TOKEN_TTL_MS,
    })
  ).toString("base64url");
  return `${payload}.${signTokenPayload(payload)}`;
}

function verifyAuthToken(token) {
  if (!token || !token.includes(".")) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;

  const expectedSignature = signTokenPayload(payload);
  if (!safeEqual(signature, expectedSignature)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!decoded?.sub || !decoded?.exp || decoded.exp < Date.now()) return null;
    return { username: decoded.sub };
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Authentication required." });
  }

  const session = verifyAuthToken(token);
  if (!session) {
    return res.status(401).json({ error: "Invalid or expired session." });
  }

  req.auth = session;
  next();
}

app.post("/auth/login", (req, res) => {
  if (process.env.NODE_ENV === "production" && !AUTH_IS_CONFIGURED) {
    return res.status(503).json({ error: "Authentication is not configured on the server." });
  }

  const username = String(req.body?.username || "").trim();
  const password = String(req.body?.password || "");

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  if (!safeEqual(username, AUTH_USERNAME) || !safeEqual(password, AUTH_PASSWORD)) {
    return res.status(401).json({ error: "Invalid username or password." });
  }

  res.json({
    token: createAuthToken(username),
    user: { username },
  });
});

app.get("/auth/me", requireAuth, (req, res) => {
  res.json({ user: { username: req.auth.username } });
});

// ─── Multer (memory storage) ────────────────────────────────────────────────
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === ".xlsx" || ext === ".xls") {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type: "${file.originalname}". Only .xlsx / .xls are accepted.`));
    }
  },
});

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Read an ExcelJS workbook from a Buffer. */
async function readWorkbook(buffer) {
  const wb = new ExcelJS.Workbook();
  const stream = Readable.from(buffer);
  await wb.xlsx.read(stream);
  return wb;
}

/**
 * Convert the first sheet of a workbook into an array of plain objects.
 * Row 1 is treated as headers; all values are kept as-is (ExcelJS returns
 * Date objects for date cells automatically — no extra config needed).
 */
function sheetToRows(workbook) {
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const rows = [];
  let headers = [];

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) {
      headers = row.values.slice(1).map((v) =>
        v != null ? String(v).trim() : ""
      );
      return;
    }
    const obj = {};
    headers.forEach((h, i) => {
      if (h) obj[h] = row.values[i + 1] ?? "";
    });
    rows.push(obj);
  });

  return rows;
}

/** Lower-case all keys in every row. */
function normalizeKeys(rows) {
  return rows.map((row) => {
    const out = {};
    for (const k of Object.keys(row)) {
      out[k.toLowerCase()] = row[k];
    }
    return out;
  });
}

/** Find the first key that matches any alias fragment. */
function findColumn(keys, aliases) {
  for (const alias of aliases) {
    const a = alias.toLowerCase();
    const match = keys.find((k) => k === a || k.includes(a));
    if (match) return match;
  }
  return null;
}

const STOCK_SKU_ALIASES = [
  "sku", "product", "item no", "item", "code", "product_id", "article",
  "art nr", "art. nr", "artnr", "artikel", "artikelnummer", "artikelnr",
];

const STOCK_QTY_ALIASES = [
  "stock v", "stock", "quantity", "qty", "inventory", "units", "available",
  "bestand", "lagerbestand",
];

function getNumericCellValue(value) {
  if (typeof value === "object" && value?.result != null) {
    return parseFloat(value.result) || 0;
  }
  return parseFloat(value) || 0;
}

function buildStockSnapshot(stockWb, stockRows) {
  if (stockRows.length === 0) {
    throw new Error("Stock file is empty or has no data rows.");
  }

  const stockKeys = Object.keys(stockRows[0]);
  const skuColStock = findColumn(stockKeys, STOCK_SKU_ALIASES);
  const stockCol = findColumn(stockKeys, STOCK_QTY_ALIASES);

  if (!skuColStock) throw new Error(`Stock file is missing a SKU column. Found: ${stockKeys.join(", ")}`);
  if (!stockCol) throw new Error(`Stock file is missing a Stock/Quantity column. Found: ${stockKeys.join(", ")}`);

  const stockSheet = stockWb.worksheets[0];
  if (!stockSheet) throw new Error("Stock file has no worksheets.");

  const stockHeaderCells = stockSheet
    .getRow(1)
    .values
    .slice(1)
    .map((v) => (v != null ? String(v).trim().toLowerCase() : ""));
  const skuColStockIndex = stockHeaderCells.findIndex((h) => h === skuColStock) + 1;
  const stockColIndex = stockHeaderCells.findIndex((h) => h === stockCol) + 1;

  if (skuColStockIndex <= 0 || stockColIndex <= 0) {
    throw new Error("Could not map stock headers to worksheet columns.");
  }

  const warnings = [];
  const stockMap = {};
  const products = [];
  let totalUnits = 0;
  let outOfStock = 0;
  let lowStock = 0;
  let inStock = 0;
  let negativeStock = 0;

  for (let rowNumber = 2; rowNumber <= stockSheet.rowCount; rowNumber++) {
    const row = stockSheet.getRow(rowNumber);
    const sku = String(row.getCell(skuColStockIndex).value ?? "").trim();
    if (!sku) continue;

    const currentStock = getNumericCellValue(row.getCell(stockColIndex).value);

    if (stockMap[sku]) {
      warnings.push(`Duplicate SKU "${sku}" in stock file; last row value was used.`);
    }

    stockMap[sku] = { currentStock, rowNumber };
    products.push({ sku, stock: currentStock, rowNumber });
    totalUnits += currentStock;

    if (currentStock <= 0) outOfStock += 1;
    else inStock += 1;
    if (currentStock > 0 && currentStock <= 5) lowStock += 1;
    if (currentStock < 0) negativeStock += 1;
  }

  return {
    warnings,
    stockMap,
    stockSheet,
    skuColStockIndex,
    stockColIndex,
    products,
    metrics: {
      totalProducts: products.length,
      totalUnits,
      outOfStock,
      lowStock,
      inStock,
      negativeStock,
    },
  };
}

function saveProcessingRun({
  orderDate,
  stockFileName,
  ordersFileName,
  ordersProcessed,
  skusUpdated,
  warnings,
  stockChanges,
}) {
  const now = new Date().toISOString();
  const insertRun = db.prepare(`
    INSERT INTO process_runs (
      processed_at, order_date, stock_file_name, orders_file_name,
      orders_processed, skus_updated, warnings_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertMovement = db.prepare(`
    INSERT INTO stock_movements (
      run_id, sku, previous_stock, ordered_qty, updated_stock, changed_at
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  const upsertInventory = db.prepare(`
    INSERT INTO current_inventory (sku, stock, updated_at, source_run_id)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(sku) DO UPDATE SET
      stock = excluded.stock,
      updated_at = excluded.updated_at,
      source_run_id = excluded.source_run_id
  `);

  db.exec("BEGIN");
  try {
    const runResult = insertRun.run(
      now,
      orderDate,
      stockFileName,
      ordersFileName,
      ordersProcessed,
      skusUpdated,
      JSON.stringify(warnings)
    );
    const runId = Number(runResult.lastInsertRowid);

    for (const change of stockChanges) {
      insertMovement.run(
        runId,
        change.sku,
        change.previousStock,
        change.orderedQty,
        change.updatedStock,
        now
      );
      upsertInventory.run(change.sku, change.updatedStock, now, runId);
    }

    db.exec("COMMIT");
    return runId;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function getHistorySnapshot(filters = {}) {
  const skuFilter = String(filters.sku || "").trim().toLowerCase();
  const dateFilter = String(filters.date || "").trim();

  const runWhere = [];
  const runParams = [];
  const movementWhere = [];
  const movementParams = [];

  if (dateFilter) {
    runWhere.push("order_date = ?");
    runParams.push(dateFilter);
    movementWhere.push("substr(changed_at, 1, 10) = ?");
    movementParams.push(dateFilter);
  }

  if (skuFilter) {
    runWhere.push("id IN (SELECT DISTINCT run_id FROM stock_movements WHERE lower(sku) LIKE ?)");
    runParams.push(`%${skuFilter}%`);
    movementWhere.push("lower(sku) LIKE ?");
    movementParams.push(`%${skuFilter}%`);
  }

  const runWhereSql = runWhere.length ? `WHERE ${runWhere.join(" AND ")}` : "";
  const movementWhereSql = movementWhere.length ? `WHERE ${movementWhere.join(" AND ")}` : "";

  const runs = db.prepare(`
    SELECT id, processed_at, order_date, stock_file_name, orders_file_name,
           orders_processed, skus_updated, warnings_json
    FROM process_runs
    ${runWhereSql}
    ORDER BY id DESC
    LIMIT 20
  `).all(...runParams).map((row) => ({
    ...row,
    warnings: JSON.parse(row.warnings_json || "[]"),
  }));

  const recentMovements = db.prepare(`
    SELECT id, run_id, sku, previous_stock, ordered_qty, updated_stock, changed_at
    FROM stock_movements
    ${movementWhereSql}
    ORDER BY id DESC
    LIMIT 200
  `).all(...movementParams);

  const summary = db.prepare(`
    SELECT
      COUNT(*) AS tracked_products,
      COALESCE(SUM(stock), 0) AS total_units,
      SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS out_of_stock,
      SUM(CASE WHEN stock > 0 AND stock <= 5 THEN 1 ELSE 0 END) AS low_stock
    FROM current_inventory
  `).get();

  return {
    summary: {
      trackedProducts: Number(summary?.tracked_products || 0),
      totalUnits: Number(summary?.total_units || 0),
      outOfStock: Number(summary?.out_of_stock || 0),
      lowStock: Number(summary?.low_stock || 0),
      totalRuns: Number(db.prepare("SELECT COUNT(*) AS count FROM process_runs").get().count || 0),
      totalMovements: Number(db.prepare("SELECT COUNT(*) AS count FROM stock_movements").get().count || 0),
    },
    filters: {
      sku: skuFilter,
      date: dateFilter,
    },
    runs,
    recentMovements,
  };
}

/**
 * Normalise any date-ish value to "YYYY-MM-DD".
 * ExcelJS surfaces date cells as native JS Date objects automatically.
 */
function normalizeDate(val) {
  if (!val) return null;

  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  if (typeof val === "string") {
    const s = val.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

    // DD/MM/YYYY or MM/DD/YYYY
    const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (slash) {
      const [, a, b, y] = slash;
      if (parseInt(a, 10) > 12) {
        return `${y}-${b.padStart(2, "0")}-${a.padStart(2, "0")}`;
      }
      return `${y}-${a.padStart(2, "0")}-${b.padStart(2, "0")}`;
    }

    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, "0");
      const d = String(parsed.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }

  // Numeric Excel serial (rare with ExcelJS but handled for .xls edge cases)
  if (typeof val === "number") {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const date = new Date(excelEpoch.getTime() + val * 86400000);
    if (!isNaN(date.getTime())) {
      const y = date.getUTCFullYear();
      const m = String(date.getUTCMonth() + 1).padStart(2, "0");
      const d = String(date.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }

  return null;
}

// ─── POST /process ──────────────────────────────────────────────────────────
app.post(
  "/stock-dashboard",
  requireAuth,
  upload.fields([{ name: "stockFile", maxCount: 1 }]),
  async (req, res) => {
    try {
      if (!req.files?.stockFile) {
        return res.status(400).json({ error: "A stock file is required." });
      }

      let stockWb;
      let stockRows;
      try {
        stockWb = await readWorkbook(req.files.stockFile[0].buffer);
        stockRows = normalizeKeys(sheetToRows(stockWb));
      } catch (e) {
        return res.status(400).json({ error: `Failed to parse stock file: ${e.message}` });
      }

      const snapshot = buildStockSnapshot(stockWb, stockRows);
      const sortedByStockAsc = [...snapshot.products].sort((a, b) => a.stock - b.stock || a.sku.localeCompare(b.sku));
      const sortedByStockDesc = [...snapshot.products].sort((a, b) => b.stock - a.stock || a.sku.localeCompare(b.sku));

      res.json({
        metrics: snapshot.metrics,
        warnings: snapshot.warnings,
        lists: {
          outOfStock: sortedByStockAsc.filter((item) => item.stock <= 0).slice(0, 50),
          lowStock: sortedByStockAsc.filter((item) => item.stock > 0 && item.stock <= 5).slice(0, 50),
          topStock: sortedByStockDesc.slice(0, 50),
          products: sortedByStockAsc.slice(0, 200),
        },
      });
    } catch (err) {
      console.error("Unexpected dashboard error:", err);
      res.status(500).json({ error: `Internal server error: ${err.message}` });
    }
  }
);

app.post(
  "/process",
  requireAuth,
  upload.fields([
    { name: "stockFile",  maxCount: 1 },
    { name: "ordersFile", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      // ── Validate presence ──
      if (!req.files?.stockFile || !req.files?.ordersFile) {
        return res.status(400).json({ error: "Both stock file and orders file are required." });
      }
      const { date } = req.body;
      if (!date) {
        return res.status(400).json({ error: "A date must be selected." });
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ error: "Invalid date format. Expected YYYY-MM-DD." });
      }

      // ── Parse files ──
      let stockWb, stockRows, ordersRows;

      try {
        stockWb = await readWorkbook(req.files.stockFile[0].buffer);
        stockRows = normalizeKeys(sheetToRows(stockWb));
      } catch (e) {
        return res.status(400).json({ error: `Failed to parse stock file: ${e.message}` });
      }

      try {
        const wb = await readWorkbook(req.files.ordersFile[0].buffer);
        ordersRows = normalizeKeys(sheetToRows(wb));
      } catch (e) {
        return res.status(400).json({ error: `Failed to parse orders file: ${e.message}` });
      }

      if (stockRows.length === 0)  return res.status(400).json({ error: "Stock file is empty or has no data rows." });
      if (ordersRows.length === 0) return res.status(400).json({ error: "Orders file is empty or has no data rows." });

      // ── Detect columns ──
      let stockSnapshot;
      try {
        stockSnapshot = buildStockSnapshot(stockWb, stockRows);
      } catch (e) {
        return res.status(400).json({ error: e.message });
      }

      const {
        warnings,
        stockMap,
        stockSheet,
        skuColStockIndex,
        stockColIndex,
      } = stockSnapshot;

      const ordersKeys    = Object.keys(ordersRows[0]);
      const skuColOrders  = findColumn(ordersKeys, [
        // English
        "sku", "product", "item no", "item", "code", "product_id", "article",
        // German
        "art nr", "art. nr", "artnr", "artikel", "artikelnummer", "artikelnr",
      ]);
      const qtyColOrders  = findColumn(ordersKeys, [
        // English
        "quantity", "qty", "amount", "units", "ordered",
        // German
        "menge", "anzahl",
      ]);
      const dateColOrders = findColumn(ordersKeys, [
        // English
        "order date", "orderdate", "date", "order_date", "created", "created_at",
        // German
        "versand datum", "versanddatum", "bestelldatum", "datum",
      ]);
      const orderIdCol    = findColumn(ordersKeys, [
        // English
        "order id", "orderid", "order_id", "id", "order #", "order#",
        // German
        "best nr", "bestnr", "bestellnummer", "bestellung",
      ]);

      if (!skuColOrders)  return res.status(400).json({ error: `Orders file is missing a SKU column. Found: ${ordersKeys.join(", ")}` });
      if (!qtyColOrders)  return res.status(400).json({ error: `Orders file is missing a Quantity column. Found: ${ordersKeys.join(", ")}` });
      if (!dateColOrders) return res.status(400).json({ error: `Orders file is missing an Order Date column. Found: ${ordersKeys.join(", ")}` });

      // ── Build stock map: SKU → currentStock ──

      // ── Filter orders by selected date ──
      const filteredOrders = [];
      for (const row of ordersRows) {
        if (normalizeDate(row[dateColOrders]) === date) {
          filteredOrders.push(row);
        }
      }

      if (filteredOrders.length === 0) {
        return res.status(400).json({
          error: `No orders found for date: ${date}. Verify this date exists in the orders file.`,
        });
      }

      // ── Aggregate order quantities by SKU ──
      const orderedQtyMap = {};

      for (const row of filteredOrders) {
        const sku = String(row[skuColOrders] ?? "").trim();
        const qty = parseFloat(row[qtyColOrders]) || 0;
        if (!sku) continue;
        if (!(sku in stockMap)) {
          warnings.push(`SKU "${sku}" found in orders but not in stock file — skipped.`);
          continue;
        }
        orderedQtyMap[sku] = (orderedQtyMap[sku] || 0) + qty;
      }

      // Deduct from stock + update original stock worksheet
      const stockChanges = [];
      for (const sku of Object.keys(orderedQtyMap)) {
        const entry = stockMap[sku];
        const previousStock = entry.currentStock;
        const orderedQty = orderedQtyMap[sku];
        const requestedUpdatedStock = previousStock - orderedQty;
        const blocked = previousStock <= 0 || requestedUpdatedStock < 0;
        const updatedStock = blocked ? Math.max(previousStock, 0) : requestedUpdatedStock;

        if (blocked) {
          warnings.push(
            `SKU "${sku}" could not be reduced by ${orderedQty} because stock is ${previousStock}. Stock was kept at ${updatedStock}.`
          );
        }

        entry.currentStock = updatedStock;
        stockSheet.getRow(entry.rowNumber).getCell(stockColIndex).value = updatedStock;
        stockChanges.push({ sku, previousStock, orderedQty, updatedStock, blocked });
      }

      // Write updated original stock workbook and respond
      const buffer = await stockWb.xlsx.writeBuffer();
      const encodedWarnings = encodeURIComponent(JSON.stringify(warnings));
      const changesPreview = stockChanges.slice(0, 150);
      const encodedChangesPreview = encodeURIComponent(JSON.stringify(changesPreview));
      const isChangesPreviewTruncated = stockChanges.length > changesPreview.length ? "1" : "0";
      const inputStockName = req.files.stockFile[0].originalname || "updated_stock.xlsx";
      const outputFileName = inputStockName.toLowerCase().endsWith(".xlsx")
        ? inputStockName
        : `${path.parse(inputStockName).name || "updated_stock"}.xlsx`;
      const encodedOutputFileName = encodeURIComponent(outputFileName);

      saveProcessingRun({
        orderDate: date,
        stockFileName: inputStockName,
        ordersFileName: req.files.ordersFile[0].originalname || "orders.xlsx",
        ordersProcessed: filteredOrders.length,
        skusUpdated: Object.keys(orderedQtyMap).length,
        warnings,
        stockChanges,
      });

      res.setHeader("Content-Disposition", `attachment; filename="updated_stock.xlsx"; filename*=UTF-8''${encodedOutputFileName}`);
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("X-Warnings", encodedWarnings);
      res.setHeader("X-Orders-Processed", String(filteredOrders.length));
      res.setHeader("X-SKUs-Updated", String(Object.keys(orderedQtyMap).length));
      res.setHeader("X-Stock-Changes", encodedChangesPreview);
      res.setHeader("X-Stock-Changes-Truncated", isChangesPreviewTruncated);

      res.send(Buffer.from(buffer));
    } catch (err) {
      console.error("Unexpected error:", err);
      res.status(500).json({ error: `Internal server error: ${err.message}` });
    }
  }
);

// ─── Health check ───────────────────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({ status: "ok", message: "Stock Manager API is running." });
});

app.get("/history", requireAuth, (_req, res) => {
  try {
    res.json(getHistorySnapshot({
      sku: _req.query.sku,
      date: _req.query.date,
    }));
  } catch (err) {
    console.error("History error:", err);
    res.status(500).json({ error: `Internal server error: ${err.message}` });
  }
});

app.listen(PORT, () => {
  console.log(`✅  Stock Manager API → http://localhost:${PORT}`);
});
