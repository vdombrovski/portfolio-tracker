# Trade Republic PDF Import — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import Trade Republic position statements from PDF, auto-detecting PEA and CTO accounts and replacing positions (same strategy as Boursobank).

**Architecture:** New PDF parser extracts text via `unpdf`, splits by account section, parses position rows. Reuses existing `POST /api/import` endpoint for position replacement + ISIN resolution. UI updated to accept PDF when Trade Republic broker selected, with multi-account import.

**Tech Stack:** `unpdf` (existing dependency), Vitest for tests, Next.js App Router.

**Spec:** `docs/superpowers/specs/2026-03-13-trade-republic-import-design.md`

---

## Chunk 1: PDF Parser + Tests

### Task 1: Add Trade Republic to BrokerType

**Files:**
- Modify: `src/lib/csv-parsers/types.ts:23`

- [ ] **Step 1: Update BrokerType union**

In `src/lib/csv-parsers/types.ts`, change line 23 from:

```typescript
export type BrokerType = "boursobank" | "ibkr";
```

to:

```typescript
export type BrokerType = "boursobank" | "ibkr" | "trade_republic";
```

- [ ] **Step 2: Commit**

```bash
git add src/lib/csv-parsers/types.ts
git commit -m "feat: add trade_republic to BrokerType"
```

---

### Task 2: Write Trade Republic PDF parser tests

**Files:**
- Create: `src/lib/csv-parsers/trade-republic.test.ts`

- [ ] **Step 1: Write failing tests**

Create `src/lib/csv-parsers/trade-republic.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { parseTradeRepublicPDF } from "./trade-republic";

// Simulated extracted text from the two-page Trade Republic PDF.
// Page 1: PEA with 2 positions. Page 2: CTO with 6 positions.
const MOCK_PDF_PAGES = [
  [
    "TRADE REPUBLIC",
    "TRADE REPUBLIC BANK GMBH, BRANCH FRANCE 75 BOULEVARD HAUSSMANN 75008 PARIS",
    "VLADIMIR DOMBROVSKI PAGE 1 de 1",
    "DATE 13.03.2026",
    "COMPTE-TITRES 0946572203",
    "",
    "PLAN D'ÉPARGNE EN ACTIONS",
    "jusqu'au 13/03/2026",
    "",
    "POSITIONS",
    "Relevé de positions de votre compte titres 0946572203 au 13/03/2026 .",
    "",
    "TITRE(S) / NOMINAL NOM DU TITRE COURS PAR TITRE COURS EN EUR",
    "",
    "296,00 titre(s) BNPP.E.FR-S&P 500 UCITS ETF 29,26 8660,96",
    "Actions au Port. EUR C o.N. 13/03/2026",
    "ISIN : FR0011550185",
    "Pays d'enregistrement: France",
    "",
    "2438,00 titre(s) IShs VI-IShs MSCI Wid Sw.P.ETF 6,08 14818,16",
    "Reg.Shs EUR Acc. oN 13/03/2026",
    "ISIN : IE000XZSHO1",  // Note: truncated in PDF, real ISIN is IE0002XZSHO1
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Irlande",
    "",
    "NOMBRE DE POSITIONS: 2 23479,12 EUR",
  ].join("\n"),
  [
    "TRADE REPUBLIC",
    "TRADE REPUBLIC BANK GMBH, BRANCH FRANCE 75 BOULEVARD HAUSSMANN 75008 PARIS",
    "VLADIMIR DOMBROVSKI PAGE 1 de 1",
    "DATE 13.03.2026",
    "COMPTE-TITRES 0946572201",
    "",
    "COMPTE-TITRES ORDINAIRE",
    "jusqu'au 13/03/2026",
    "",
    "POSITIONS",
    "Relevé de positions de votre compte titres 0946572201 au 13/03/2026 .",
    "",
    "TITRE(S) / NOMINAL NOM DU TITRE COURS PAR TITRE COURS EN EUR",
    "",
    "27,093968 titre(s) Am.ETF-A.Core MSCI World U.ETF 140,17 3797,76",
    "Registered Shs Acc. o.N. 13/03/2026",
    "ISIN : IE000BI8OT95",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Royaume-Uni",
    "",
    "0,180718 titre(s) IShs VII-Core S&P 500 U.ETF 622,94 112,58",
    "Reg. Shares USD (Acc) o.N. 13/03/2026",
    "ISIN : IE00B5BMR087",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Irlande",
    "",
    "6,804572 titre(s) IShsIV-MSCI EMU Mid Cap U.ETF 70,79 481,70",
    "Registered Shares EUR (Acc)o.N 13/03/2026",
    "ISIN : IE00BCLWRD08",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Irlande",
    "",
    "5,229073 titre(s) Vanguard S&P 500 UCITS ETF 111,64 583,77",
    "Reg. Shs USD Acc. oN 13/03/2026",
    "ISIN : IE00BFMXXD54",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Royaume-Uni",
    "",
    "99,428058 titre(s) Vanguard FTSE Dev.Europe U.ETF 53,98 5367,13",
    "Registered Shares (EUR)Acc. oN 13/03/2026",
    "ISIN : IE00BK5BQX27",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Royaume-Uni",
    "",
    "73,913431 titre(s) Vanguard FTSE Em.Markets U.ETF 68,57 5068,24",
    "Registered Shares USD Acc.oN 13/03/2026",
    "ISIN : IE00BK5BR733",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Royaume-Uni",
    "",
    "NOMBRE DE POSITIONS: 6 15411,18 EUR",
  ].join("\n"),
];

describe("parseTradeRepublicPDF", () => {
  it("parses both PEA and CTO accounts from PDF pages", () => {
    const result = parseTradeRepublicPDF(MOCK_PDF_PAGES);

    expect(result.accounts).toHaveLength(2);
    expect(result.accounts[0].accountType).toBe("PEA");
    expect(result.accounts[1].accountType).toBe("CTO");
  });

  it("extracts PEA positions correctly", () => {
    const result = parseTradeRepublicPDF(MOCK_PDF_PAGES);
    const pea = result.accounts.find((a) => a.accountType === "PEA")!;

    expect(pea.positions).toHaveLength(2);
    expect(pea.positions[0]).toEqual({
      isin: "FR0011550185",
      name: "BNPP.E.FR-S&P 500 UCITS ETF",
      quantity: 296,
      avgCostPerUnit: 29.26,
      currency: "EUR",
    });
    expect(pea.positions[1]).toEqual({
      isin: "IE000XZSHO1",
      name: "IShs VI-IShs MSCI Wid Sw.P.ETF",
      quantity: 2438,
      avgCostPerUnit: 6.08,
      currency: "EUR",
    });
  });

  it("extracts CTO positions with fractional quantities", () => {
    const result = parseTradeRepublicPDF(MOCK_PDF_PAGES);
    const cto = result.accounts.find((a) => a.accountType === "CTO")!;

    expect(cto.positions).toHaveLength(6);
    expect(cto.positions[0]).toEqual({
      isin: "IE000BI8OT95",
      name: "Am.ETF-A.Core MSCI World U.ETF",
      quantity: 27.093968,
      avgCostPerUnit: 140.17,
      currency: "EUR",
    });
  });

  it("handles single-account PDF", () => {
    const result = parseTradeRepublicPDF([MOCK_PDF_PAGES[0]]);

    expect(result.accounts).toHaveLength(1);
    expect(result.accounts[0].accountType).toBe("PEA");
    expect(result.accounts[0].positions).toHaveLength(2);
  });

  it("skips pages without recognized account type", () => {
    const unknownPage = "Some random PDF content\nNo account headers here";
    const result = parseTradeRepublicPDF([unknownPage, MOCK_PDF_PAGES[0]]);

    expect(result.accounts).toHaveLength(1);
    expect(result.accounts[0].accountType).toBe("PEA");
  });

  it("returns empty accounts for empty pages", () => {
    const result = parseTradeRepublicPDF([]);
    expect(result.accounts).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test src/lib/csv-parsers/trade-republic.test.ts`
Expected: FAIL — module `./trade-republic` not found.

- [ ] **Step 3: Commit failing tests**

```bash
git add src/lib/csv-parsers/trade-republic.test.ts
git commit -m "test: add Trade Republic PDF parser tests (red)"
```

---

### Task 3: Implement Trade Republic PDF parser

**Files:**
- Create: `src/lib/csv-parsers/trade-republic.ts`

- [ ] **Step 1: Implement the parser**

Create `src/lib/csv-parsers/trade-republic.ts`:

```typescript
import type { ParsedPosition } from "./types";

export interface TradeRepublicAccount {
  accountType: "PEA" | "CTO";
  positions: ParsedPosition[];
}

export interface TradeRepublicImportResult {
  accounts: TradeRepublicAccount[];
}

function detectAccountType(pageText: string): "PEA" | "CTO" | null {
  if (/PLAN D'ÉPARGNE EN ACTIONS/i.test(pageText)) return "PEA";
  if (/COMPTE-TITRES ORDINAIRE/i.test(pageText)) return "CTO";
  return null;
}

function parseFrenchNumber(str: string): number {
  // French format: "1 234,56" or "29,26" — strip spaces, replace comma with dot
  return parseFloat(str.replace(/\s/g, "").replace(",", "."));
}

function parsePositionsFromPage(pageText: string): ParsedPosition[] {
  const lines = pageText.split("\n");
  const positions: ParsedPosition[] = [];

  for (let i = 0; i < lines.length; i++) {
    // Position rows match: "296,00 titre(s)" or "27,093968 titre(s)"
    const titleMatch = lines[i].match(
      /^([\d\s,.]+)\s+titre\(s\)\s+(.+?)\s+([\d\s,.]+)\s+([\d\s,.]+)$/
    );
    if (!titleMatch) continue;

    const quantity = parseFrenchNumber(titleMatch[1]);
    const name = titleMatch[2].trim();
    const unitPrice = parseFrenchNumber(titleMatch[3]);

    if (isNaN(quantity) || isNaN(unitPrice)) continue;

    // Look ahead for ISIN in subsequent lines (within 5 lines)
    let isin: string | undefined;
    for (let j = i + 1; j < Math.min(i + 6, lines.length); j++) {
      const isinMatch = lines[j].match(/ISIN\s*:\s*([A-Z0-9]+)/);
      if (isinMatch) {
        isin = isinMatch[1];
        break;
      }
    }

    positions.push({
      isin,
      name,
      quantity,
      avgCostPerUnit: unitPrice,
      currency: "EUR",
    });
  }

  return positions;
}

export function parseTradeRepublicPDF(
  pages: string[]
): TradeRepublicImportResult {
  const accounts: TradeRepublicAccount[] = [];

  for (const pageText of pages) {
    const accountType = detectAccountType(pageText);
    if (!accountType) continue;

    const positions = parsePositionsFromPage(pageText);
    accounts.push({ accountType, positions });
  }

  return { accounts };
}
```

- [ ] **Step 2: Run tests to verify they pass**

Run: `pnpm test src/lib/csv-parsers/trade-republic.test.ts`
Expected: All 6 tests PASS.

- [ ] **Step 3: Commit**

```bash
git add src/lib/csv-parsers/trade-republic.ts
git commit -m "feat: implement Trade Republic PDF parser"
```

---

## Chunk 2: Seed Data + UI Integration

### Task 4: Add Trade Republic broker and accounts to seed

**Files:**
- Modify: `src/db/seed.ts`

- [ ] **Step 1: Add Trade Republic to seed**

In `src/db/seed.ts`, add after the IBKR broker insert (after line 12) and add two accounts to the `accounts.values` array:

```typescript
const trBroker = await db
  .insert(brokers)
  .values({ name: "Trade Republic" })
  .returning();
```

And append two entries to the existing `db.insert(accounts).values([...])` array:

```typescript
    {
      brokerId: trBroker[0].id,
      name: "PEA",
      type: "PEA",
      currency: "EUR",
    },
    {
      brokerId: trBroker[0].id,
      name: "CTO",
      type: "CTO",
      currency: "EUR",
    },
```

- [ ] **Step 2: Commit**

```bash
git add src/db/seed.ts
git commit -m "feat: add Trade Republic broker and accounts to seed"
```

---

### Task 5: Update import page title

**Files:**
- Modify: `src/app/import/page.tsx:21`

- [ ] **Step 1: Update page heading**

In `src/app/import/page.tsx`, change the `<h1>` text from:

```
Importer des positions depuis CSV
```

to:

```
Importer des positions
```

Since the page now supports PDF too, the title shouldn't mention CSV specifically.

- [ ] **Step 2: Commit**

```bash
git add src/app/import/page.tsx
git commit -m "feat: update import page title for PDF support"
```

---

### Task 6: Update CSVUpload component for Trade Republic PDF support

**Files:**
- Modify: `src/components/csv-upload.tsx`

This is the main UI change. The component needs to:
1. Detect Trade Republic broker and set `brokerType` to `"trade_republic"`
2. Accept `.pdf` files for Trade Republic
3. Parse PDF using `unpdf` + `parseTradeRepublicPDF`
4. Handle multi-account import (call `/api/import` once per account)

- [ ] **Step 1: Add imports**

At the top of `src/components/csv-upload.tsx`, add these imports after the existing parser imports:

```typescript
import { parseTradeRepublicPDF } from "@/lib/csv-parsers/trade-republic";
import type { TradeRepublicAccount } from "@/lib/csv-parsers/trade-republic";
import { extractText } from "unpdf";
```

- [ ] **Step 2: Update broker type detection**

Replace the `brokerType` computation (lines 50-54):

```typescript
  const brokerType: BrokerType | "" = selectedAccount
    ? selectedAccount.brokerName === "Boursobank"
      ? "boursobank"
      : "ibkr"
    : "";
```

with:

```typescript
  const brokerType: BrokerType | "" = selectedAccount
    ? selectedAccount.brokerName === "Boursobank"
      ? "boursobank"
      : selectedAccount.brokerName === "Trade Republic"
        ? "trade_republic"
        : "ibkr"
    : "";
```

- [ ] **Step 3: Add Trade Republic state and parsing**

Add a new state variable after `parsedTransactions` (after line 43):

```typescript
  const [trAccounts, setTrAccounts] = useState<TradeRepublicAccount[]>([]);
```

In `handleFileUpload`, add a Trade Republic branch. Replace the entire function (lines 56-89) with:

```typescript
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !brokerType || !accountId) return;

    try {
      if (brokerType === "trade_republic") {
        const buffer = await file.arrayBuffer();
        const result = await extractText(new Uint8Array(buffer));
        const pages = Array.isArray(result.text) ? result.text : [result.text];
        const parsed = parseTradeRepublicPDF(pages);
        if (parsed.accounts.length === 0) {
          toast.error("Aucun compte reconnu dans le PDF");
          return;
        }
        const allPositions = parsed.accounts.flatMap((a) => a.positions);
        if (allPositions.length === 0) {
          toast.error("Aucune position trouvée dans le PDF");
          return;
        }
        setTrAccounts(parsed.accounts);
        setParsedPositions(allPositions);
        setParsedTransactions([]);
      } else {
        const content = await file.text();
        if (brokerType === "boursobank") {
          const positions = parseBoursobankCSV(content);
          if (positions.length === 0) {
            toast.error("Aucune position trouvée dans le fichier");
            return;
          }
          setParsedPositions(positions);
          setParsedTransactions([]);
          setTrAccounts([]);
        } else if (brokerType === "ibkr") {
          const txns = parseIBKRTransactions(content);
          if (txns.length === 0) {
            toast.error("Aucune transaction trouvée dans le fichier");
            return;
          }
          const positions = computePositionsFromTransactions(txns);
          setParsedTransactions(txns);
          setParsedPositions(positions);
          setTrAccounts([]);
        } else {
          throw new Error("Unknown broker type");
        }
      }

      setStep(2);
    } catch (error) {
      console.error(error);
      toast.error("Erreur lors de l'analyse du fichier");
    }
  };
```

- [ ] **Step 4: Update import handler for multi-account**

Replace the entire `handleImport` function (lines 91-141) with:

```typescript
  const handleImport = async () => {
    if (parsedPositions.length === 0) return;

    setLoading(true);

    try {
      if (brokerType === "trade_republic" && trAccounts.length > 0) {
        // Multi-account import: find matching DB accounts for each parsed account
        const trDbAccounts = accounts.filter(
          (a) => a.brokerName === "Trade Republic"
        );

        let totalImported = 0;
        const allErrors: string[] = [];

        for (const trAccount of trAccounts) {
          const dbAccount = trDbAccounts.find(
            (a) => a.type === trAccount.accountType
          );
          if (!dbAccount) {
            allErrors.push(
              `Compte ${trAccount.accountType} Trade Republic non trouvé en base`
            );
            continue;
          }

          const response = await fetch("/api/import", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId: dbAccount.id,
              positions: trAccount.positions,
            }),
          });

          if (!response.ok) {
            const error = await response.json();
            allErrors.push(
              `${trAccount.accountType}: ${error.error || "Échec de l'import"}`
            );
            continue;
          }

          const data = await response.json();
          totalImported += data.count || 0;
          if (data.errors) allErrors.push(...data.errors);
        }

        if (totalImported === 0 && allErrors.length > 0) {
          toast.error("Échec de l'import: " + allErrors.join("; "));
          return;
        }

        if (allErrors.length > 0) {
          toast.warning(
            `${totalImported} positions importées (${allErrors.length} erreurs)`
          );
        } else {
          toast.success(`${totalImported} positions importées`);
        }

        router.push("/");
        router.refresh();
      } else {
        // Single-account import (Boursobank / IBKR)
        if (!accountId) return;

        const isTransactionImport =
          brokerType === "ibkr" && parsedTransactions.length > 0;

        const url = isTransactionImport
          ? "/api/import-transactions"
          : "/api/import";
        const payload = isTransactionImport
          ? { accountId: parseInt(accountId), transactions: parsedTransactions }
          : { accountId: parseInt(accountId), positions: parsedPositions };

        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const error = await response.json();
          if (error.details && Array.isArray(error.details)) {
            console.error("Import errors:", error.details);
            toast.error(error.error + ": " + error.details.join("; "));
          } else {
            toast.error(error.error || "Failed to import positions");
          }
          return;
        }

        const data = await response.json();

        if (data.errors && data.errors.length > 0) {
          console.warn("Import warnings:", data.errors);
          toast.warning(data.message);
        } else {
          toast.success(data.message);
        }

        router.push("/");
        router.refresh();
      }
    } catch (error) {
      console.error("Import error:", error);
      toast.error(
        error instanceof Error ? error.message : "Failed to import positions"
      );
    } finally {
      setLoading(false);
    }
  };
```

- [ ] **Step 5: Update file input accept attribute and help text**

In the JSX, update the file input (around line 169). Replace:

```tsx
              <Label htmlFor="file">Fichier CSV</Label>
              <Input
                id="file"
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                disabled={!accountId}
              />
```

with:

```tsx
              <Label htmlFor="file">
                {brokerType === "trade_republic" ? "Relevé PDF" : "Fichier CSV"}
              </Label>
              <Input
                id="file"
                type="file"
                accept={brokerType === "trade_republic" ? ".pdf" : ".csv"}
                onChange={handleFileUpload}
                disabled={!accountId}
              />
```

- [ ] **Step 6: Update warning text for Trade Republic**

Replace the warning `<p>` text (around lines 183-185):

```tsx
                {brokerType === "ibkr"
                  ? "Les nouvelles transactions seront ajoutées (les doublons sont ignorés). Les positions seront recalculées."
                  : "L'import remplacera toutes les positions existantes pour ce compte."}
```

with:

```tsx
                {brokerType === "ibkr"
                  ? "Les nouvelles transactions seront ajoutées (les doublons sont ignorés). Les positions seront recalculées."
                  : brokerType === "trade_republic"
                    ? "L'import remplacera toutes les positions existantes pour les comptes PEA et CTO Trade Republic."
                    : "L'import remplacera toutes les positions existantes pour ce compte."}
```

- [ ] **Step 7: Add Trade Republic help instructions**

In the help instructions section (around lines 189-205), add a Trade Republic branch. Replace the entire `{brokerType && (...)}` block with:

```tsx
            {brokerType && (
              <div className="p-4 bg-muted/50 border rounded-md space-y-2">
                <p className="text-sm font-semibold">
                  {brokerType === "trade_republic"
                    ? "Comment obtenir le relevé PDF ?"
                    : "Comment obtenir le fichier CSV ?"}
                </p>
                {brokerType === "boursobank" ? (
                  <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
                    <li>Se connecter sur <span className="font-medium">boursobank.com</span></li>
                    <li>Aller dans <span className="font-medium">Patrimoine &gt; {selectedAccount?.name === "PEA" ? "PEA" : "Compte-Titres"}</span></li>
                    <li>Cliquer sur <span className="font-medium">Exporter en CSV</span> (icône en haut à droite du tableau des positions)</li>
                  </ol>
                ) : brokerType === "trade_republic" ? (
                  <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
                    <li>Se connecter sur l'app <span className="font-medium">Trade Republic</span></li>
                    <li>Aller dans <span className="font-medium">Profil &gt; Documents &gt; Relevé des titres</span></li>
                    <li>Télécharger le <span className="font-medium">relevé PDF</span> le plus récent</li>
                  </ol>
                ) : (
                  <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
                    <li>Se connecter sur <span className="font-medium">IBKR Portal</span></li>
                    <li>Aller dans <span className="font-medium">Performance & Reports &gt; Flex Queries</span></li>
                    <li>Lancer la Flex Query <span className="font-medium">Transaction History</span> au format CSV</li>
                  </ol>
                )}
              </div>
            )}
```

- [ ] **Step 8: Update preview for multi-account display**

In the step 2 preview section, add account group headers for Trade Republic. Replace the transaction count paragraph and table (around lines 217-253) with:

```tsx
            {parsedTransactions.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {parsedTransactions.length} transactions analysées — {parsedPositions.length} position{parsedPositions.length > 1 ? "s" : ""} calculée{parsedPositions.length > 1 ? "s" : ""}
              </p>
            )}
            {trAccounts.length > 0 ? (
              trAccounts.map((trAccount) => (
                <div key={trAccount.accountType} className="space-y-2">
                  <h3 className="text-sm font-semibold">
                    {trAccount.accountType} — {trAccount.positions.length} position{trAccount.positions.length > 1 ? "s" : ""}
                  </h3>
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Nom</TableHead>
                          <TableHead>ISIN</TableHead>
                          <TableHead className="text-right">Quantité</TableHead>
                          <TableHead className="text-right">Cours</TableHead>
                          <TableHead>Devise</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {trAccount.positions.map((pos, idx) => (
                          <TableRow key={idx}>
                            <TableCell>{pos.name}</TableCell>
                            <TableCell className="font-mono text-sm">
                              {pos.isin || "-"}
                            </TableCell>
                            <TableCell className="text-right">{pos.quantity}</TableCell>
                            <TableCell className="text-right">
                              {pos.avgCostPerUnit.toFixed(2)}
                            </TableCell>
                            <TableCell>{pos.currency}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ))
            ) : (
              <div className="border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nom</TableHead>
                      <TableHead>ISIN</TableHead>
                      <TableHead>Ticker</TableHead>
                      <TableHead className="text-right">Quantité</TableHead>
                      <TableHead className="text-right">Px. Revient</TableHead>
                      <TableHead>Devise</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {parsedPositions.map((pos, idx) => (
                      <TableRow key={idx}>
                        <TableCell>{pos.name}</TableCell>
                        <TableCell className="font-mono text-sm">
                          {pos.isin || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {pos.ticker || "-"}
                        </TableCell>
                        <TableCell className="text-right">{pos.quantity}</TableCell>
                        <TableCell className="text-right">
                          {pos.avgCostPerUnit.toFixed(2)}
                        </TableCell>
                        <TableCell>{pos.currency}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
```

- [ ] **Step 9: Update step 1 card title**

Replace the step 1 `CardTitle` text (line 148):

```
Étape 1: Sélectionner le compte et le fichier CSV
```

with:

```
Étape 1: Sélectionner le compte et le fichier
```

- [ ] **Step 10: Reset state on cancel**

In the cancel button's `onClick` handler (around line 261), add `setTrAccounts([])`:

```typescript
                onClick={() => {
                  setStep(1);
                  setParsedPositions([]);
                  setParsedTransactions([]);
                  setTrAccounts([]);
                }}
```

- [ ] **Step 11: Run all tests**

Run: `pnpm test`
Expected: All tests pass.

- [ ] **Step 12: Commit**

```bash
git add src/components/csv-upload.tsx src/app/import/page.tsx
git commit -m "feat: add Trade Republic PDF import to UI with multi-account support"
```

---

### Task 7: Seed the database and test end-to-end

- [ ] **Step 1: Re-seed the database**

Run: `pnpm db:push && pnpm db:seed`

Note: If the database already has data, you may need to delete `data/portfolio.db` first and re-run `pnpm db:push && pnpm db:seed`.

- [ ] **Step 2: Manual test**

1. Start the dev server: `pnpm dev`
2. Go to `/import`
3. Select "Trade Republic - PEA" or "Trade Republic - CTO" from the dropdown
4. Upload `Securities.pdf`
5. Verify the preview shows both PEA and CTO sections with correct positions
6. Click "Importer" and verify positions appear on the dashboard

- [ ] **Step 3: Run full test suite**

Run: `pnpm test`
Expected: All tests pass.

- [ ] **Step 4: Final commit if any fixes were needed**

```bash
git add -A
git commit -m "fix: adjustments from manual testing"
```
