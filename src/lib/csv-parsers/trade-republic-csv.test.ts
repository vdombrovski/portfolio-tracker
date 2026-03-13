import { describe, it, expect } from "vitest";
import { parseTradeRepublicCSV } from "./trade-republic-csv";

const MOCK_CSV = [
  "\uFEFFid;timestamp;title;icon;avatar.asset;subtitle;amount.currency;amount.value;amount.fractionDigits;status;action.type;action.payload;cashAccountNumber;hidden;deleted;eventType",
  "aaa;03/02/2026;FTSE Emerging Markets USD (Acc);logos/IE00BK5BR733/v2;logos/IE00BK5BR733/v2;Ordre d'achat;EUR;-751,0;2;EXECUTED;timelineDetail;aaa;0946572211;False;False;TRADING_TRADE_EXECUTED",
  "bbb;03/02/2026;S&P 500 EUR (Acc);logos/FR0011550185/v2;logos/FR0011550185/v2;PEA;EUR;-747,9;2;EXECUTED;timelineDetail;bbb;0946572211;False;False;PEA_DEPOSIT_DEBIT",
  "ccc;03/02/2026;S&P 500 EUR (Acc);logos/FR0011550185/v2;logos/FR0011550185/v2;Ordre d'achat;EUR;-747,9;2;EXECUTED;timelineDetail;ccc;0946572213;False;False;TRADING_TRADE_EXECUTED",
  "ddd;03/02/2026;M VLADIMIR DOMBROVSKI;logos/contacts-M-Grey/v2;logos/contacts-M-Grey/v2;Terminé;EUR;2000,0;2;EXECUTED;timelineDetail;ddd;0946572211;False;False;BANK_TRANSACTION_INCOMING",
  "eee;21/01/2026;Core MSCI World USD (Acc);logos/IE000BI8OT95/v2;logos/IE000BI8OT95/v2;Ordre d'achat;EUR;-1007,0;2;EXECUTED;timelineDetail;eee;0946572211;False;False;TRADING_TRADE_EXECUTED",
].join("\n");

describe("parseTradeRepublicCSV", () => {
  it("filters to TRADING_TRADE_EXECUTED events only", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);
    const allTxns = result.accounts.flatMap((a) => a.transactions);

    expect(allTxns).toHaveLength(3);
    expect(allTxns.every((t) => t.transactionType === "buy")).toBe(true);
  });

  it("groups transactions by PEA and CTO accounts", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);

    expect(result.accounts).toHaveLength(2);

    const cto = result.accounts.find((a) => a.accountType === "CTO");
    const pea = result.accounts.find((a) => a.accountType === "PEA");

    expect(cto).toBeDefined();
    expect(pea).toBeDefined();
    expect(cto!.transactions).toHaveLength(2);
    expect(pea!.transactions).toHaveLength(1);
  });

  it("extracts ISIN from icon path", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);
    const cto = result.accounts.find((a) => a.accountType === "CTO")!;

    expect(cto.transactions[0].isin).toBe("IE00BK5BR733");
    expect(cto.transactions[1].isin).toBe("IE000BI8OT95");
  });

  it("converts date from DD/MM/YYYY to YYYY-MM-DD", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);
    const cto = result.accounts.find((a) => a.accountType === "CTO")!;

    expect(cto.transactions[0].date).toBe("2026-02-03");
    expect(cto.transactions[1].date).toBe("2026-01-21");
  });

  it("parses French number format for amounts", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);
    const cto = result.accounts.find((a) => a.accountType === "CTO")!;

    expect(cto.transactions[0].netAmount).toBe(751.0);
    expect(cto.transactions[1].netAmount).toBe(1007.0);
  });

  it("sets quantity and price to null (derived during import)", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);
    const allTxns = result.accounts.flatMap((a) => a.transactions);

    expect(allTxns.every((t) => t.quantity === null)).toBe(true);
    expect(allTxns.every((t) => t.price === null)).toBe(true);
  });

  it("sets symbol to null and description to instrument name", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);
    const cto = result.accounts.find((a) => a.accountType === "CTO")!;

    expect(cto.transactions[0].symbol).toBeNull();
    expect(cto.transactions[0].description).toBe("FTSE Emerging Markets USD (Acc)");
  });

  it("detects CTO account by presence of PEA_DEPOSIT_DEBIT events", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);
    const cto = result.accounts.find((a) => a.accountType === "CTO")!;
    // 0946572211 has PEA_DEPOSIT_DEBIT + BANK_TRANSACTION_INCOMING → CTO
    expect(cto.cashAccountNumber).toBe("0946572211");
  });

  it("detects PEA account (only TRADING_TRADE_EXECUTED events)", () => {
    const result = parseTradeRepublicCSV(MOCK_CSV);
    const pea = result.accounts.find((a) => a.accountType === "PEA")!;
    // 0946572213 has only TRADING_TRADE_EXECUTED → PEA
    expect(pea.cashAccountNumber).toBe("0946572213");
  });

  it("skips rows without valid ISIN", () => {
    const csv = [
      "\uFEFFid;timestamp;title;icon;avatar.asset;subtitle;amount.currency;amount.value;amount.fractionDigits;status;action.type;action.payload;cashAccountNumber;hidden;deleted;eventType",
      "xxx;03/02/2026;Unknown;logos/contacts-M-Grey/v2;logos/contacts-M-Grey/v2;Ordre d'achat;EUR;-100,0;2;EXECUTED;timelineDetail;xxx;0946572211;False;False;TRADING_TRADE_EXECUTED",
    ].join("\n");

    const result = parseTradeRepublicCSV(csv);
    const allTxns = result.accounts.flatMap((a) => a.transactions);
    expect(allTxns).toHaveLength(0);
  });

  it("returns empty accounts for empty CSV", () => {
    const csv = "\uFEFFid;timestamp;title;icon;avatar.asset;subtitle;amount.currency;amount.value;amount.fractionDigits;status;action.type;action.payload;cashAccountNumber;hidden;deleted;eventType";
    const result = parseTradeRepublicCSV(csv);
    expect(result.accounts).toHaveLength(0);
  });
});
