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
  return parseFloat(str.replace(/\s/g, "").replace(",", "."));
}

function parsePositionsFromPage(pageText: string): ParsedPosition[] {
  const lines = pageText.split("\n");
  const positions: ParsedPosition[] = [];

  for (let i = 0; i < lines.length; i++) {
    // Position rows match: "296,00 titre(s) BNPP.E.FR-S&P 500 UCITS ETF 29,26 8660,96"
    const titleMatch = lines[i].match(
      /^([\d\s,.]+)\s+titre\(s\)\s+(.+?)\s+([\d\s,.]+)\s+([\d\s,.]+)$/
    );
    if (!titleMatch) continue;

    const quantity = parseFrenchNumber(titleMatch[1]);
    const name = titleMatch[2].trim();
    const unitPrice = parseFrenchNumber(titleMatch[3]);

    if (isNaN(quantity) || isNaN(unitPrice)) continue;

    // Look ahead for ISIN in subsequent lines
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
