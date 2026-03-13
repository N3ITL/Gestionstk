# 📦 Stock Manager

A full-stack web application to manage product stock using Excel files.

---

## Project Structure

```
stock-manager/
├── backend/
│   ├── server.js       ← Express API
│   └── package.json
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.js      ← React UI
│   │   └── index.js
│   └── package.json
└── README.md
```

---

## Prerequisites

- **Node.js** v16 or later
- **npm** v7 or later

---

## Installation

### 1. Backend

```bash
cd backend
npm install
```

### 2. Frontend

```bash
cd frontend
npm install
```

---

## Running the Application

### Start the backend (runs on port 3001)

```bash
cd backend
npm start
```

For development with auto-reload:

```bash
cd backend
npm run dev
```

### Start the frontend (runs on port 3000)

```bash
cd frontend
npm start
```

Open your browser at: **http://localhost:3000**

---

## How to Use

1. **Upload Stock File** — your Excel file with current inventory
2. **Upload Orders File** — your Excel file with all orders for the month
3. **Select a Date** — the app will filter orders for that specific day
4. **Click "Process Orders"** — the updated stock file is downloaded automatically

---

## Excel File Formats

### Stock File

| SKU  | Stock |
|------|-------|
| A101 | 50    |
| A102 | 100   |
| A103 | 35    |

- Column named `SKU` (or similar: Product, Item, Code)
- Column named `Stock` (or similar: Quantity, Inventory, Units)

---

### Orders File

| Order ID | SKU  | Quantity | Order Date | Customer | Country | Status |
|----------|------|----------|------------|----------|---------|--------|
| ORD001   | A101 | 3        | 2024-01-15 | John Doe | US      | shipped |
| ORD002   | A101 | 2        | 2024-01-15 | Jane Smith | UK   | pending |
| ORD003   | A102 | 4        | 2024-01-15 | Bob Jones | FR   | shipped |

- Required columns: `SKU`, `Quantity`, `Order Date`
- All other columns are ignored
- Supported date formats: `YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY`, or Excel date serials

---

## Output File: `updated_stock.xlsx`

### Sheet 1 — Updated Stock

| SKU  | Stock |
|------|-------|
| A101 | 45    |
| A102 | 96    |
| A103 | 35    |

### Sheet 2 — Orders Processed

| Order ID | SKU  | Quantity | Order Date |
|----------|------|----------|------------|
| ORD001   | A101 | 3        | 2024-01-15 |
| ORD002   | A101 | 2        | 2024-01-15 |
| ORD003   | A102 | 4        | 2024-01-15 |

---

## Processing Logic

1. Load both Excel files
2. Filter orders where `Order Date == selected date`
3. Group filtered orders by SKU, summing quantities
4. For each SKU: `newStock = currentStock - orderedQuantity`
5. Export updated stock + processed orders to a new Excel file

---

## Error Handling

| Scenario | Behavior |
|---|---|
| SKU in orders but not in stock | Skipped with a warning shown in the UI |
| Empty file | Error message shown |
| Missing required columns | Error message with found column names |
| No orders for selected date | Error message indicating no matches found |
| Invalid file type | Upload rejected |

---

## API Endpoint

```
POST http://localhost:3001/process
Content-Type: multipart/form-data

Fields:
  stockFile  → Excel file (.xlsx or .xls)
  ordersFile → Excel file (.xlsx or .xls)
  date       → string in YYYY-MM-DD format

Response:
  200 OK → updated_stock.xlsx (binary)
  400 Bad Request → { "error": "..." }
  500 Internal Server Error → { "error": "..." }

Response Headers:
  X-Orders-Processed → number of orders processed
  X-SKUs-Updated     → number of SKUs with stock changes
  X-Warnings         → JSON array of warning strings
```
