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
    // Position rows: "27,093968 titre(s) Am.ETF-A.Core MSCI World U.ETF"
    // Price and total are on separate lines further down
    const titleMatch = lines[i].match(
      /^([\d\s,.]+)\s+titre\(s\)\s+(.+)$/
    );
    if (!titleMatch) continue;

    const quantity = parseFrenchNumber(titleMatch[1]);
    const name = titleMatch[2].trim();

    if (isNaN(quantity)) continue;

    // Look ahead for ISIN and price in subsequent lines
    let isin: string | undefined;
    let unitPrice: number | undefined;
    for (let j = i + 1; j < Math.min(i + 10, lines.length); j++) {
      if (!isin) {
        const isinMatch = lines[j].match(/ISIN\s*:\s*([A-Z0-9]+)/);
        if (isinMatch) {
          isin = isinMatch[1];
        }
      }
      // Price line is a standalone number (e.g. "140,17") followed by a date line
      if (
        unitPrice === undefined &&
        /^\d[\d\s,.]*$/.test(lines[j].trim()) &&
        j + 1 < lines.length &&
        /^\d{2}\/\d{2}\/\d{4}$/.test(lines[j + 1].trim())
      ) {
        unitPrice = parseFrenchNumber(lines[j].trim());
      }
    }

    if (unitPrice === undefined || isNaN(unitPrice)) continue;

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
