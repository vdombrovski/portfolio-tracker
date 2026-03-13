import { describe, it, expect } from "vitest";
import { parseTradeRepublicPDF } from "./trade-republic";

// Matches actual unpdf output: prices on separate lines, followed by date
const MOCK_PDF_PAGES = [
  [
    "TRADE REPUBLIC BANK GMBH, BRANCH FRANCE 75 BOULEVARD HAUSSMANN 75008 PARIS",
    "PAGE 1 de 1",
    "DATE 13.03.2026",
    "COMPTE-TITRES 0946572203",
    "PLAN D'ÉPARGNE EN ACTIONS",
    "jusqu'au 13/03/2026",
    "POSITIONS",
    "Relevé de positions de votre compte titres 0946572203 au 13/03/2026 .",
    "TITRE(S) / NOMINAL NOM DU TITRE COURS PAR TITRE COURS EN EUR",
    "296,00 titre(s) BNPP.E.FR-S&P 500 UCITS ETF",
    "Actions au Port. EUR C o.N.",
    "ISIN : FR0011550185",
    "Pays d'enregistrement: France",
    "29,26",
    "13/03/2026",
    "8660,96",
    "2438,00 titre(s) IShs VI-IShs MSCI Wid Sw.P.ETF",
    "Reg.Shs EUR Acc. oN",
    "ISIN : IE0002XZSHO1",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Irlande",
    "6,08",
    "13/03/2026",
    "14818,16",
    "NOMBRE DE POSITIONS: 2 23479,12 EUR",
  ].join("\n"),
  [
    "TRADE REPUBLIC BANK GMBH, BRANCH FRANCE 75 BOULEVARD HAUSSMANN 75008 PARIS",
    "PAGE 1 de 1",
    "DATE 13.03.2026",
    "COMPTE-TITRES 0946572201",
    "COMPTE-TITRES ORDINAIRE",
    "jusqu'au 13/03/2026",
    "POSITIONS",
    "Relevé de positions de votre compte titres 0946572201 au 13/03/2026 .",
    "TITRE(S) / NOMINAL NOM DU TITRE COURS PAR TITRE COURS EN EUR",
    "27,093968 titre(s) Am.ETF-A.Core MSCI World U.ETF",
    "Registered Shs Acc. o.N.",
    "ISIN : IE000BI8OT95",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Royaume-Uni",
    "140,17",
    "13/03/2026",
    "3797,76",
    "0,180718 titre(s) iShs VII-Core S&P 500 U.ETF",
    "Reg. Shares USD (Acc) o.N.",
    "ISIN : IE00B5BMR087",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Irlande",
    "622,94",
    "13/03/2026",
    "112,58",
    "6,804572 titre(s) iShsIV-MSCI EMU Mid Cap U.ETF",
    "Registered Shares EUR (Acc)o.N",
    "ISIN : IE00BCLWRD08",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Irlande",
    "70,79",
    "13/03/2026",
    "481,70",
    "5,229073 titre(s) Vanguard S&P 500 UCITS ETF",
    "Reg. Shs USD Acc. oN",
    "ISIN : IE00BFMXXD54",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Royaume-Uni",
    "111,64",
    "13/03/2026",
    "583,77",
    "99,428058 titre(s) Vanguard FTSE Dev.Europe U.ETF",
    "Registered Shares (EUR)Acc. oN",
    "ISIN : IE00BK5BQX27",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Royaume-Uni",
    "53,98",
    "13/03/2026",
    "5367,13",
    "73,913431 titre(s) Vanguard FTSE Em.Markets U.ETF",
    "Registered Shares USD Acc.oN",
    "ISIN : IE00BK5BR733",
    "Relevé de transaction en Allemagne",
    "Pays d'enregistrement: Royaume-Uni",
    "68,57",
    "13/03/2026",
    "5068,24",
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
      isin: "IE0002XZSHO1",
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
