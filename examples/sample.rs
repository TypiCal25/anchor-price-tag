use anchor_lang::prelude::*;

#[account]
pub struct GameState {
    pub authority: Pubkey,
    pub score: u64,
    pub is_active: bool,
    pub player_name: [u8; 32],
    pub last_played: i64,
}

#[account]
pub struct PlayerProfile {
    pub owner: Pubkey,
    pub wins: u32,
    pub losses: u32,
    pub rating: u64,
    pub avatar: Option<Pubkey>,
    pub created_at: i64,
}
