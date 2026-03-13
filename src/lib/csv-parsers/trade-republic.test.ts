import { describe, it, expect } from "vitest";
import { parseTradeRepublicPDF } from "./trade-republic";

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
    "ISIN : IE000XZSHO1",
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
