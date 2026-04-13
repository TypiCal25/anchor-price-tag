import { resolveTypeSize, ANCHOR_DISCRIMINATOR_SIZE, computeRent, SizeResult } from "./sizes";

export interface AccountStruct {
  /** Struct name. */
  name: string;
  /** 0-based line number of the `#[account]` attribute. */
  attributeLine: number;
  /** 0-based line number of the `pub struct …` declaration. */
  structLine: number;
  /** Parsed fields with their resolved sizes (undefined if unresolvable). */
  fields: { name: string; typeExpr: string; size: number | undefined }[];
  /** Total resolved data size, or undefined if any field is unresolvable. */
  totalSize: number | undefined;
  /** Rent info (only set when totalSize is known). */
  rent: SizeResult | undefined;
}

/**
 * Parse all `#[account]` structs from the given Rust source text.
 *
 * Strategy: regex-based, good enough for the overwhelmingly common patterns
 * found in Anchor programs. Not a full Rust parser.
 */
export function parseAccountStructs(text: string): AccountStruct[] {
  const lines = text.split("\n");
  const results: AccountStruct[] = [];

  // First pass: collect all structs so we can resolve cross-references.
  // We'll parse sizes in a second pass.
  const structDefs: {
    name: string;
    attributeLine: number;
    structLine: number;
    body: string;
  }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();

    // Match #[account] or #[account(...)]
    if (!/^#\[account(\(.*\))?\]$/.test(trimmed)) {
      continue;
    }

    const attributeLine = i;

    // Scan forward past any other attributes or blank lines to find `pub struct`
    let j = i + 1;
    while (j < lines.length) {
      const next = lines[j].trim();
      if (next === "" || next.startsWith("#[") || next.startsWith("//")) {
        j++;
        continue;
      }
      break;
    }

    const structMatch = lines[j]?.trim().match(/^pub\s+struct\s+(\w+)/);
    if (!structMatch) {
      continue;
    }

    const structLine = j;
    const name = structMatch[1];

    // Collect the struct body between { and }
    let braceDepth = 0;
    let bodyStart = -1;
    let bodyLines: string[] = [];
    for (let k = j; k < lines.length; k++) {
      const line = lines[k];
      for (const ch of line) {
        if (ch === "{") {
          if (braceDepth === 0) {
            bodyStart = k;
          }
          braceDepth++;
        } else if (ch === "}") {
          braceDepth--;
          if (braceDepth === 0) {
            // Collect lines between open and close braces
            bodyLines = lines.slice(bodyStart + 1, k);
            break;
          }
        }
      }
      if (braceDepth === 0 && bodyStart !== -1) {
        break;
      }
    }

    structDefs.push({
      name,
      attributeLine,
      structLine,
      body: bodyLines.join("\n"),
    });
  }

  // Build a known-structs map (forward-declared with undefined sizes).
  const knownStructs = new Map<string, number>();

  // Two-pass resolution: first parse fields, then resolve sizes.
  // This handles simple cross-references between account structs.
  const parsed: {
    def: (typeof structDefs)[number];
    fields: { name: string; typeExpr: string }[];
  }[] = [];

  for (const def of structDefs) {
    const fields = parseFields(def.body);
    parsed.push({ def, fields });
  }

  // Resolve sizes (iterate a few times for cross-struct dependencies)
  for (let pass = 0; pass < 3; pass++) {
    for (const { def, fields } of parsed) {
      let total = ANCHOR_DISCRIMINATOR_SIZE;
      let allResolved = true;

      for (const f of fields) {
        const size = resolveTypeSize(f.typeExpr, knownStructs);
        if (size === undefined) {
          allResolved = false;
        } else {
          total += size;
        }
      }

      if (allResolved) {
        knownStructs.set(def.name, total - ANCHOR_DISCRIMINATOR_SIZE);
      }
    }
  }

  // Build final results
  for (const { def, fields } of parsed) {
    let total: number | undefined = ANCHOR_DISCRIMINATOR_SIZE;
    let allResolved = true;

    const resolvedFields = fields.map((f) => {
      const size = resolveTypeSize(f.typeExpr, knownStructs);
      if (size === undefined) {
        allResolved = false;
      }
      return { ...f, size };
    });

    if (!allResolved) {
      total = undefined;
    } else {
      for (const f of resolvedFields) {
        total! += f.size!;
      }
    }

    results.push({
      name: def.name,
      attributeLine: def.attributeLine,
      structLine: def.structLine,
      fields: resolvedFields,
      totalSize: total,
      rent: total !== undefined ? computeRent(total) : undefined,
    });
  }

  return results;
}

/** Parse `field_name: Type` entries from a struct body. */
function parseFields(body: string): { name: string; typeExpr: string }[] {
  const fields: { name: string; typeExpr: string }[] = [];

  for (const line of body.split("\n")) {
    const trimmed = line.trim();

    // Skip comments, attributes, empty lines
    if (trimmed === "" || trimmed.startsWith("//") || trimmed.startsWith("#[")) {
      continue;
    }

    // Match `pub field_name: SomeType,` or `field_name: SomeType,`
    const fieldMatch = trimmed.match(/^(?:pub\s+)?(\w+)\s*:\s*(.+?)\s*,?\s*$/);
    if (fieldMatch) {
      fields.push({
        name: fieldMatch[1],
        typeExpr: fieldMatch[2].replace(/,\s*$/, "").trim(),
      });
    }
  }

  return fields;
}
