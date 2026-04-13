# Anchor Cost Estimation

A Visual Studio Code extension that calculates and displays the **on-chain rent cost** for `#[account]` structs in [Anchor](https://www.anchor-lang.com/) (Solana) programs — right in your editor.

![VS Code](https://img.shields.io/badge/VS%20Code-^1.85.0-blue?logo=visualstudiocode)
![Solana](https://img.shields.io/badge/Solana-Anchor-purple?logo=solana)
![License](https://img.shields.io/badge/license-ISC-green)

---

## How It Works

When you open a Rust file containing Anchor `#[account]` structs, the extension:

1. **Parses** each `#[account]` struct and its fields
2. **Calculates** the Borsh-serialized byte size (including the 8-byte Anchor discriminator)
3. **Computes** the rent-exempt minimum using Solana's rent formula
4. **Displays** the cost as an inline **CodeLens** above each `#[account]` attribute

```
💰 89 bytes · 0.001510320 SOL rent-exempt
#[account]
pub struct GameState {
    pub authority: Pubkey,      // 32 bytes
    pub score: u64,             //  8 bytes
    pub is_active: bool,        //  1 byte
    pub player_name: [u8; 32],  // 32 bytes
    pub last_played: i64,       //  8 bytes
}
```

Click the CodeLens to open a **detailed breakdown panel** showing per-field sizes and the full rent calculation.

---

## Supported Types

| Type | Size |
|------|-----:|
| `bool` | 1 byte |
| `u8` / `i8` | 1 byte |
| `u16` / `i16` | 2 bytes |
| `u32` / `i32` | 4 bytes |
| `u64` / `i64` | 8 bytes |
| `u128` / `i128` | 16 bytes |
| `f32` | 4 bytes |
| `f64` | 8 bytes |
| `Pubkey` | 32 bytes |
| `String` | 4 bytes (length prefix) |
| `Vec<T>` | 4 bytes (length prefix) |
| `Option<T>` | 1 + sizeof(T) |
| `Box<T>` | sizeof(T) |
| `[T; N]` | N × sizeof(T) |

Cross-references between `#[account]` structs in the same file are also resolved.

---

## Rent Calculation

Solana requires accounts to maintain a **rent-exempt minimum** balance:

```
rent_lamports = (data_size + 128) × 6,960
```

Where:
- **data_size** = struct bytes (including 8-byte discriminator)
- **128** = Solana account header overhead
- **6,960** = lamports per byte (3,480/byte/year × 2 years)
- **1 SOL** = 1,000,000,000 lamports

---

## Configuration

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `anchorCostEstimation.solPrice` | `number` | `0` | SOL price in USD. Set to a value greater than 0 to show USD estimates alongside SOL. |

---

## Installation

### From Source

```bash
git clone https://github.com/TypiCal25/anchor-cost-estimation.git
cd anchor-cost-estimation
pnpm install
pnpm run compile
```

Then press **F5** in VS Code to launch the Extension Development Host.

### Package as VSIX

```bash
pnpm install -g @vscode/vsce
vsce package
code --install-extension anchor-cost-estimation-0.1.0.vsix
```

---

## Development

```bash
pnpm install        # Install dependencies
pnpm run compile    # Build once
pnpm run watch      # Build on file changes
```

Open `examples/sample.rs` in the Extension Development Host to see the extension in action.

---

## License

ISC
