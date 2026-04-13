import * as vscode from "vscode";
import { parseAccountStructs, AccountStruct } from "./parser";

export class AnchorCostCodeLensProvider implements vscode.CodeLensProvider {
  private _onDidChangeCodeLenses = new vscode.EventEmitter<void>();
  public readonly onDidChangeCodeLenses = this._onDidChangeCodeLenses.event;

  refresh(): void {
    this._onDidChangeCodeLenses.fire();
  }

  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    const text = document.getText();

    // Quick bail: no #[account] anywhere in the file
    if (!text.includes("#[account")) {
      return [];
    }

    const structs = parseAccountStructs(text);
    const solPrice = vscode.workspace
      .getConfiguration("anchorCostEstimation")
      .get<number>("solPrice", 0);

    const lenses: vscode.CodeLens[] = [];

    for (const s of structs) {
      const range = new vscode.Range(s.attributeLine, 0, s.attributeLine, 0);

      if (s.rent) {
        let title = `💰 ${s.rent.dataSize} bytes · ${formatSol(s.rent.rentSol)} SOL rent-exempt`;
        if (solPrice > 0) {
          const usd = s.rent.rentSol * solPrice;
          title += ` (~$${usd.toFixed(4)})`;
        }

        lenses.push(
          new vscode.CodeLens(range, {
            title,
            command: "anchor-cost-estimation.showBreakdown",
            arguments: [s],
          }),
        );
      } else {
        const resolved = s.fields.filter((f) => f.size !== undefined);
        const unresolved = s.fields.filter((f) => f.size === undefined);
        lenses.push(
          new vscode.CodeLens(range, {
            title: `⚠️ ${s.name}: ${resolved.length}/${s.fields.length} fields resolved — unknown: ${unresolved.map((f) => f.typeExpr).join(", ")}`,
            command: "",
          }),
        );
      }
    }

    return lenses;
  }
}

function formatSol(sol: number): string {
  // Full lamport precision: 1 SOL = 1e9 lamports → 9 decimal places
  return sol.toFixed(9);
}

export function buildBreakdownMarkdown(s: AccountStruct): string {
  const lines: string[] = [`## ${s.name} — Account Cost Breakdown\n`];

  lines.push("| Field | Type | Bytes |");
  lines.push("|-------|------|------:|");
  lines.push(`| *(discriminator)* | — | 8 |`);

  for (const f of s.fields) {
    const sizeStr = f.size !== undefined ? String(f.size) : "?";
    lines.push(`| ${f.name} | \`${f.typeExpr}\` | ${sizeStr} |`);
  }

  if (s.rent) {
    lines.push("");
    lines.push(`**Total data size:** ${s.rent.dataSize} bytes`);
    lines.push("");
    lines.push(
      `**Rent-exempt minimum:** ${s.rent.rentLamports.toLocaleString()} lamports (${formatSol(s.rent.rentSol)} SOL)`,
    );
  }

  return lines.join("\n");
}
