# Trade Republic PDF Import

## Summary

Add support for importing Trade Republic position statements from PDF. The PDF contains two account sections (PEA and CTO) with position snapshots. Uses the same replacement import strategy as Boursobank.

## PDF Structure

Trade Republic statements contain one page per account:

- **PEA** — identified by "PLAN D'ÉPARGNE EN ACTIONS" header
- **CTO** — identified by "COMPTE-TITRES ORDINAIRE" header

Each page has a compte-titres number and a positions table with columns:
- TITRE(S) / NOMINAL — quantity (French decimal format: comma separator)
- NOM DU TITRE — instrument name + ISIN + registration country
- COURS PAR TITRE — unit price + date
- COURS EN EUR — total value in EUR

## Components

### 1. PDF Parser — `src/lib/csv-parsers/trade-republic.ts`

Extract text from PDF using `unpdf` (already a project dependency).

**Input:** PDF file content as `ArrayBuffer`.

**Parsing logic:**
1. Extract text from each page using `unpdf`
2. Detect account type from page header ("PLAN D'ÉPARGNE EN ACTIONS" → PEA, "COMPTE-TITRES ORDINAIRE" → CTO)
3. Extract compte-titres number from "Relevé de positions de votre compte titres XXXXXXXXXX"
4. Parse position rows: quantity, name, ISIN, unit price, total value
5. ISIN extracted from "ISIN : XXXXXXXXXXXX" line within each position block

**Output:**
```typescript
interface TradeRepublicImportResult {
  accounts: {
    accountType: "PEA" | "CTO";
    comptesTitres: string;
    positions: ParsedPosition[];
  }[];
}
```

Each `ParsedPosition` reuses the existing type: `{ isin, name, quantity, avgCostPerUnit, currency: "EUR" }`.

Note: `avgCostPerUnit` will be set to the current price from the PDF since Trade Republic statements don't include purchase price. This means P&L won't be accurate until the user has a way to input actual cost basis.

### 2. Seed Data — `src/db/seed.ts`

Add Trade Republic broker and two accounts:
- Trade Republic PEA (EUR)
- Trade Republic CTO (EUR)

### 3. Types — `src/lib/csv-parsers/types.ts`

Add `"trade_republic"` to the `BrokerType` union.

### 4. UI — `src/components/csv-upload.tsx`

Changes when broker is "Trade Republic":
- File input accepts `.pdf` instead of `.csv`
- Help text shows Trade Republic PDF export instructions
- After parsing, preview shows positions grouped by account (PEA / CTO)
- On import, calls `POST /api/import` once per account (same endpoint as Boursobank)
- Auto-matches parsed account types to DB accounts by type (PEA/CTO)

### 5. API — No changes

Reuses existing `POST /api/import` endpoint which handles:
- Position replacement for target account
- ISIN → ticker resolution via Yahoo Finance
- Price fetching after import
- Snapshot recording

## Testing

Unit tests in `src/lib/csv-parsers/trade-republic.test.ts`:
- Parse valid PDF text with both PEA and CTO sections
- Handle fractional quantities (e.g., 27,093968)
- Extract ISIN correctly from each position block
- Handle single-account PDFs gracefully

## Files Changed

| File | Change |
|------|--------|
| `src/lib/csv-parsers/trade-republic.ts` | New: PDF parser |
| `src/lib/csv-parsers/trade-republic.test.ts` | New: parser tests |
| `src/lib/csv-parsers/types.ts` | Add `"trade_republic"` to BrokerType |
| `src/db/seed.ts` | Add Trade Republic broker + accounts |
| `src/components/csv-upload.tsx` | PDF upload support, multi-account preview |

## Limitations

- No cost basis: Trade Republic statements only show current price, not purchase price. P&L will show 0% until cost basis is added separately.
- PDF layout dependent: parsing relies on Trade Republic's current PDF format. Layout changes would break the parser.
