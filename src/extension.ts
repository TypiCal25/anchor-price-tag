import * as vscode from "vscode";
import { AnchorCostCodeLensProvider, buildBreakdownMarkdown } from "./codelens";
import { AccountStruct } from "./parser";

export function activate(context: vscode.ExtensionContext) {
  const provider = new AnchorCostCodeLensProvider();

  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider({ language: "rust" }, provider),
  );

  // Re-compute on config changes (e.g. SOL price)
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("anchorCostEstimation")) {
        provider.refresh();
      }
    }),
  );

  // Command: show detailed breakdown in a webview panel
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "anchor-cost-estimation.showBreakdown",
      (struct: AccountStruct) => {
        const md = buildBreakdownMarkdown(struct);
        const panel = vscode.window.createWebviewPanel(
          "anchorCostBreakdown",
          `${struct.name} — Cost`,
          vscode.ViewColumn.Beside,
          {},
        );
        panel.webview.html = renderMarkdownHtml(struct.name, md);
      },
    ),
  );
}

export function deactivate() {}

function renderMarkdownHtml(title: string, md: string): string {
  // Convert the simple markdown table + text to HTML
  const htmlBody = md
    .split("\n")
    .map((line) => {
      if (line.startsWith("## ")) {
        return `<h2>${esc(line.slice(3))}</h2>`;
      }
      if (line.startsWith("**") && line.endsWith("**")) {
        return `<p><strong>${esc(line.slice(2, -2))}</strong></p>`;
      }
      if (line.startsWith("**")) {
        return `<p>${line.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</p>`;
      }
      if (line.startsWith("|")) {
        return line; // handled below as table
      }
      return line ? `<p>${esc(line)}</p>` : "";
    })
    .join("\n");

  // Convert markdown table rows to actual HTML table
  const tableRows = md
    .split("\n")
    .filter((l) => l.startsWith("|") && !l.includes("---"));
  let tableHtml = "";
  if (tableRows.length > 0) {
    const header = tableRows[0];
    const body = tableRows.slice(1);
    const headerCells = parseMdRow(header);
    tableHtml += "<table><thead><tr>";
    for (const cell of headerCells) {
      tableHtml += `<th>${esc(cell)}</th>`;
    }
    tableHtml += "</tr></thead><tbody>";
    for (const row of body) {
      const cells = parseMdRow(row);
      tableHtml += "<tr>";
      for (const cell of cells) {
        const formatted = cell.includes("`")
          ? cell.replace(/`(.+?)`/g, "<code>$1</code>")
          : esc(cell);
        tableHtml += `<td>${formatted}</td>`;
      }
      tableHtml += "</tr>";
    }
    tableHtml += "</tbody></table>";
  }

  // Replace the raw table lines in the body with the HTML table
  const finalBody = htmlBody
    .split("\n")
    .filter((l) => !l.startsWith("|"))
    .join("\n")
    .replace("</h2>", `</h2>\n${tableHtml}`);

  return `<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: var(--vscode-font-family, sans-serif); padding: 16px; color: var(--vscode-foreground); background: var(--vscode-editor-background); }
    table { border-collapse: collapse; width: 100%; margin: 12px 0; }
    th, td { border: 1px solid var(--vscode-panel-border, #444); padding: 6px 12px; text-align: left; }
    th { background: var(--vscode-editor-inactiveSelectionBackground, #2a2a2a); }
    td:last-child { text-align: right; }
    code { background: var(--vscode-textCodeBlock-background, #1e1e1e); padding: 2px 4px; border-radius: 3px; }
    h2 { margin-top: 0; }
  </style>
</head>
<body>${finalBody}</body>
</html>`;
}

function parseMdRow(row: string): string[] {
  return row
    .split("|")
    .slice(1, -1)
    .map((c) => c.trim());
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
