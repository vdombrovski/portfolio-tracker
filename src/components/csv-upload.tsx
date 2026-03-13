"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { toast } from "sonner";
import type { Account } from "@/types";
import type { ParsedPosition, ParsedTransaction, BrokerType } from "@/lib/csv-parsers/types";
import { parseBoursobankCSV } from "@/lib/csv-parsers/boursobank";
import { parseIBKRTransactions, computePositionsFromTransactions } from "@/lib/csv-parsers/ibkr-transactions";
import type { TradeRepublicAccount } from "@/lib/csv-parsers/trade-republic";
import { parseTradeRepublicCSV, type TradeRepublicCSVAccount } from "@/lib/csv-parsers/trade-republic-csv";

interface AccountWithBroker extends Account {
  brokerName: string;
}

interface CSVUploadProps {
  accounts: AccountWithBroker[];
}

export function CSVUpload({ accounts }: CSVUploadProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [accountId, setAccountId] = useState<string>("");
  const [parsedPositions, setParsedPositions] = useState<ParsedPosition[]>([]);
  const [parsedTransactions, setParsedTransactions] = useState<ParsedTransaction[]>([]);
  const [trAccounts, setTrAccounts] = useState<TradeRepublicAccount[]>([]);
  const [trCsvAccounts, setTrCsvAccounts] = useState<TradeRepublicCSVAccount[]>([]);
  const [loading, setLoading] = useState(false);

  const selectedAccount = accounts.find(
    (a) => a.id === parseInt(accountId)
  );

  const brokerType: BrokerType | "" = selectedAccount
    ? selectedAccount.brokerName === "Boursobank"
      ? "boursobank"
      : selectedAccount.brokerName === "Trade Republic"
        ? "trade_republic"
        : "ibkr"
    : "";

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !brokerType || !accountId) return;

    try {
      if (brokerType === "trade_republic" && file.name.endsWith(".pdf")) {
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/parse-pdf", { method: "POST", body: formData });
        if (!res.ok) {
          toast.error("Erreur lors de l'analyse du PDF");
          return;
        }
        const parsed: { accounts: TradeRepublicAccount[] } = await res.json();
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
        setTrCsvAccounts([]);
        setParsedPositions(allPositions);
        setParsedTransactions([]);
      } else if (brokerType === "trade_republic" && file.name.endsWith(".csv")) {
        const content = await file.text();
        const result = parseTradeRepublicCSV(content);
        const allTransactions = result.accounts.flatMap((a) => a.transactions);
        if (allTransactions.length === 0) {
          toast.error("Aucune transaction trouvée dans le fichier CSV");
          return;
        }
        setTrCsvAccounts(result.accounts);
        setTrAccounts([]);
        setParsedTransactions(allTransactions);
        setParsedPositions([]);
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

  const handleImport = async () => {
    if (parsedPositions.length === 0 && parsedTransactions.length === 0) return;

    setLoading(true);

    try {
      if (brokerType === "trade_republic" && trCsvAccounts.length > 0) {
        // CSV-based import: transaction-based like IBKR, per account
        const trDbAccounts = accounts.filter(
          (a) => a.brokerName === "Trade Republic"
        );

        let totalImported = 0;
        let totalPositions = 0;
        const allErrors: string[] = [];

        for (const trCsvAccount of trCsvAccounts) {
          const dbAccount = trDbAccounts.find(
            (a) => a.type === trCsvAccount.accountType
          );
          if (!dbAccount) {
            allErrors.push(
              `Compte ${trCsvAccount.accountType} Trade Republic non trouvé en base`
            );
            continue;
          }

          const response = await fetch("/api/import-transactions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              accountId: dbAccount.id,
              transactions: trCsvAccount.transactions,
            }),
          });

          if (!response.ok) {
            const error = await response.json();
            allErrors.push(
              `${trCsvAccount.accountType}: ${error.error || "Échec de l'import"}`
            );
            continue;
          }

          const data = await response.json();
          totalImported += data.newTransactionsCount || 0;
          totalPositions += data.positionsCount || 0;
          if (data.errors) allErrors.push(...data.errors);
        }

        if (totalImported === 0 && allErrors.length > 0) {
          toast.error("Échec de l'import: " + allErrors.join("; "));
          return;
        }

        if (allErrors.length > 0) {
          toast.warning(
            `${totalImported} transactions importées, ${totalPositions} positions (${allErrors.length} erreurs)`
          );
        } else {
          toast.success(
            `${totalImported} transactions importées, ${totalPositions} positions calculées`
          );
        }

        router.push("/");
        router.refresh();
      } else if (brokerType === "trade_republic" && trAccounts.length > 0) {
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

  return (
    <div className="space-y-6">
      {step === 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Étape 1: Sélectionner le compte et le fichier</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="account">Compte</Label>
              <Select value={accountId} onValueChange={setAccountId}>
                <SelectTrigger id="account">
                  <SelectValue placeholder="Sélectionner un compte" />
                </SelectTrigger>
                <SelectContent>
                  {accounts.map((account) => (
                    <SelectItem key={account.id} value={account.id.toString()}>
                      {account.brokerName} - {account.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="file">
                {brokerType === "trade_republic" ? "Relevé PDF ou CSV (scraper)" : "Fichier CSV"}
              </Label>
              <Input
                id="file"
                type="file"
                accept={brokerType === "trade_republic" ? ".pdf,.csv" : ".csv"}
                onChange={handleFileUpload}
                disabled={!accountId}
              />
            </div>

            <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-md">
              <p className="text-sm text-yellow-800 font-semibold">
                ⚠️ Attention
              </p>
              <p className="text-sm text-yellow-700 mt-1">
                {brokerType === "ibkr"
                  ? "Les nouvelles transactions seront ajoutées (les doublons sont ignorés). Les positions seront recalculées."
                  : brokerType === "trade_republic"
                    ? "PDF : remplace les positions existantes. CSV (scraper) : ajoute les transactions (doublons ignorés), positions recalculées."
                    : "L'import remplacera toutes les positions existantes pour ce compte."}
              </p>
            </div>

            {brokerType && (
              <div className="p-4 bg-muted/50 border rounded-md space-y-2">
                <p className="text-sm font-semibold">
                  {brokerType === "trade_republic"
                    ? "Comment importer ?"
                    : "Comment obtenir le fichier CSV ?"}
                </p>
                {brokerType === "boursobank" ? (
                  <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
                    <li>Se connecter sur <span className="font-medium">boursobank.com</span></li>
                    <li>Aller dans <span className="font-medium">Patrimoine &gt; {selectedAccount?.name === "PEA" ? "PEA" : "Compte-Titres"}</span></li>
                    <li>Cliquer sur <span className="font-medium">Exporter en CSV</span> (icône en haut à droite du tableau des positions)</li>
                  </ol>
                ) : brokerType === "trade_republic" ? (
                  <div className="text-sm text-muted-foreground space-y-2">
                    <p className="font-medium text-foreground">Option 1 : Relevé PDF</p>
                    <ol className="list-decimal list-inside space-y-1">
                      <li>Aller dans <span className="font-medium">Profil &gt; Documents &gt; Relevé des titres</span></li>
                      <li>Télécharger le <span className="font-medium">relevé PDF</span> le plus récent</li>
                    </ol>
                    <p className="font-medium text-foreground">Option 2 : CSV du scraper</p>
                    <ol className="list-decimal list-inside space-y-1">
                      <li>Lancer le <span className="font-medium">trade_republic_scraper</span></li>
                      <li>Importer le fichier <span className="font-medium">trade_republic_transactions.csv</span></li>
                    </ol>
                  </div>
                ) : (
                  <ol className="text-sm text-muted-foreground list-decimal list-inside space-y-1">
                    <li>Se connecter sur <span className="font-medium">IBKR Portal</span></li>
                    <li>Aller dans <span className="font-medium">Performance & Reports &gt; Flex Queries</span></li>
                    <li>Lancer la Flex Query <span className="font-medium">Transaction History</span> au format CSV</li>
                  </ol>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader>
            <CardTitle>Étape 2: Vérifier les positions importées</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {parsedTransactions.length > 0 && !trCsvAccounts.length && (
              <p className="text-sm text-muted-foreground">
                {parsedTransactions.length} transactions analysées — {parsedPositions.length} position{parsedPositions.length > 1 ? "s" : ""} calculée{parsedPositions.length > 1 ? "s" : ""}
              </p>
            )}
            {trCsvAccounts.length > 0 ? (
              trCsvAccounts.map((trCsvAccount) => (
                <div key={trCsvAccount.accountType} className="space-y-2">
                  <h3 className="text-sm font-semibold">
                    {trCsvAccount.accountType} — {trCsvAccount.transactions.length} transaction{trCsvAccount.transactions.length > 1 ? "s" : ""}
                  </h3>
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Nom</TableHead>
                          <TableHead>ISIN</TableHead>
                          <TableHead className="text-right">Montant</TableHead>
                          <TableHead>Devise</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {trCsvAccount.transactions.map((txn, idx) => (
                          <TableRow key={idx}>
                            <TableCell className="font-mono text-sm">{txn.date}</TableCell>
                            <TableCell>{txn.description}</TableCell>
                            <TableCell className="font-mono text-sm">
                              {txn.isin || "-"}
                            </TableCell>
                            <TableCell className="text-right">{txn.netAmount.toFixed(2)}</TableCell>
                            <TableCell>{txn.priceCurrency}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              ))
            ) : trAccounts.length > 0 ? (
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

            <div className="flex gap-2">
              <Button onClick={handleImport} disabled={loading}>
                {loading
                  ? "Import en cours..."
                  : trCsvAccounts.length > 0
                    ? `Importer ${parsedTransactions.length} transactions`
                    : `Importer ${parsedPositions.length} positions`}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setStep(1);
                  setParsedPositions([]);
                  setParsedTransactions([]);
                  setTrAccounts([]);
                  setTrCsvAccounts([]);
                }}
              >
                Annuler
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
