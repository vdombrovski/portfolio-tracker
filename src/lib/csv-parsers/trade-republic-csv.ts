import Papa from "papaparse";
import type { ParsedTransaction } from "./types";

export interface TradeRepublicCSVAccount {
  accountType: "PEA" | "CTO";
  cashAccountNumber: string;
  transactions: ParsedTransaction[];
}

export interface TradeRepublicCSVResult {
  accounts: TradeRepublicCSVAccount[];
}

function parseFrenchNumber(str: string): number {
  return parseFloat(str.replace(/\s/g, "").replace(",", "."));
}

function extractISIN(iconPath: string): string | null {
  const match = iconPath.match(/logos\/([A-Z]{2}[A-Z0-9]{10})\//);
  return match ? match[1] : null;
}

function convertDate(dateStr: string): string {
  // DD/MM/YYYY → YYYY-MM-DD
  const [day, month, year] = dateStr.split("/");
  return `${year}-${month}-${day}`;
}

function detectAccountTypes(
  rows: Array<{ cashAccountNumber: string; eventType: string }>
): Map<string, "PEA" | "CTO"> {
  const accountEvents = new Map<string, Set<string>>();
  for (const row of rows) {
    const acct = row.cashAccountNumber;
    if (!accountEvents.has(acct)) accountEvents.set(acct, new Set());
    accountEvents.get(acct)!.add(row.eventType);
  }

  const result = new Map<string, "PEA" | "CTO">();
  for (const [acct, events] of accountEvents) {
    if (events.has("TRADING_TRADE_EXECUTED")) {
      // CTO account has PEA_DEPOSIT_DEBIT or BANK_TRANSACTION_INCOMING alongside trades
      if (events.has("PEA_DEPOSIT_DEBIT") || events.has("BANK_TRANSACTION_INCOMING")) {
        result.set(acct, "CTO");
      } else {
        result.set(acct, "PEA");
      }
    }
  }
  return result;
}

export function parseTradeRepublicCSV(csvContent: string): TradeRepublicCSVResult {
  const result = Papa.parse<Record<string, string>>(csvContent, {
    header: true,
    delimiter: ";",
    skipEmptyLines: true,
  });

  if (result.errors.length > 0) {
    console.error("CSV parsing errors:", result.errors);
  }

  const accountTypes = detectAccountTypes(
    result.data.map((row) => ({
      cashAccountNumber: row["cashAccountNumber"] || "",
      eventType: row["eventType"] || "",
    }))
  );

  // Filter to executed trades only
  const tradeRows = result.data.filter(
    (row) => row["eventType"] === "TRADING_TRADE_EXECUTED" && row["status"] === "EXECUTED"
  );

  // Group by account
  const byAccount = new Map<string, ParsedTransaction[]>();

  for (const row of tradeRows) {
    const cashAccount = row["cashAccountNumber"];
    const isin = extractISIN(row["icon"] || "");
    const amountStr = row["amount.value"];
    const dateStr = row["timestamp"];

    if (!isin || !amountStr || !dateStr) continue;

    const amount = parseFrenchNumber(amountStr);
    if (isNaN(amount)) continue;

    const transaction: ParsedTransaction = {
      date: convertDate(dateStr),
      description: row["title"] || "",
      transactionType: "buy",
      symbol: null,
      isin,
      quantity: null,
      price: null,
      priceCurrency: (row["amount.currency"] || "EUR").toUpperCase(),
      grossAmount: null,
      commission: null,
      netAmount: Math.abs(amount),
    };

    if (!byAccount.has(cashAccount)) byAccount.set(cashAccount, []);
    byAccount.get(cashAccount)!.push(transaction);
  }

  const accounts: TradeRepublicCSVAccount[] = [];
  for (const [cashAccount, transactions] of byAccount) {
    const accountType = accountTypes.get(cashAccount) || "CTO";
    accounts.push({ accountType, cashAccountNumber: cashAccount, transactions });
  }

  return { accounts };
}
