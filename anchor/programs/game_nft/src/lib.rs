use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, MintTo};

declare_id!("8tXvP9c7vqLJHS9kVojbd1e6qyNvnKyowip9wzKnDn9V");

#[program]
pub mod game_nft {
    use super::*;

    pub fn initialize_collection(
        ctx: Context<InitializeCollection>,
        name: String,
        symbol: String,
        uri: String,
    ) -> Result<()> {
        let collection = &mut ctx.accounts.collection;
        collection.authority = ctx.accounts.authority.key();
        collection.name = name.clone();
        collection.symbol = symbol.clone();
        collection.uri = uri.clone();
        collection.total_supply = 0;
        collection.is_mutable = true;
        
        // Mint NFT token to authority first
        let mint_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.authority_token_account.to_account_info(),
                authority: ctx.accounts.authority.to_account_info(),
            },
        );
        token::mint_to(mint_ctx, 1)?;
        
        Ok(())
    }

    pub fn mint_game_item(
        ctx: Context<MintGameItem>,
        name: String,
        symbol: String,
        uri: String,
        item_type: String,
        rarity: String,
        stats: Vec<GameItemStat>,
    ) -> Result<()> {
        let game_item = &mut ctx.accounts.game_item;
        let collection = &mut ctx.accounts.collection;
        
        game_item.owner = ctx.accounts.player.key();
        game_item.mint = ctx.accounts.mint.key();
        game_item.item_type = item_type;
        game_item.rarity = rarity;
        game_item.stats = stats;
        game_item.created_at = Clock::get()?.unix_timestamp;
        game_item.is_transferable = true;
        game_item.upgrade_count = 0;
        
        collection.total_supply += 1;
        
        // Mint NFT to player
        let mint_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            MintTo {
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.player_token_account.to_account_info(),
                authority: ctx.accounts.authority.to_account_info(),
            },
        );
        token::mint_to(mint_ctx, 1)?;
        
        Ok(())
    }

    pub fn upgrade_item(
        ctx: Context<UpgradeItem>,
        new_stats: Vec<GameItemStat>,
    ) -> Result<()> {
        let game_item = &mut ctx.accounts.game_item;
        
        require!(
            game_item.owner == ctx.accounts.player.key(),
            GameNftError::NotOwner
        );
        
        game_item.stats = new_stats;
        game_item.upgrade_count += 1;
        
        Ok(())
    }

    pub fn transfer_item(ctx: Context<TransferItem>) -> Result<()> {
        let game_item = &mut ctx.accounts.game_item;
        
        require!(
            game_item.owner == ctx.accounts.current_owner.key(),
            GameNftError::NotOwner
        );
        require!(
            game_item.is_transferable,
            GameNftError::NotTransferable
        );
        
        game_item.owner = ctx.accounts.new_owner.key();
        
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializeCollection<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 64 + 16 + 512 + 8 + 1 + 32,
        seeds = [b"collection", authority.key().as_ref()],
        bump
    )]
    pub collection: Account<'info, GameCollection>,
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        mint::decimals = 0,
        mint::authority = authority,
        mint::freeze_authority = authority,
    )]
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = authority,
        token::mint = mint,
        token::authority = authority,
    )]
    pub authority_token_account: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct MintGameItem<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 32 + 64 + 32 + 32 + 8 + 1 + 1 + 32,
        seeds = [b"game_item", mint.key().as_ref()],
        bump
    )]
    pub game_item: Account<'info, GameItem>,
    #[account(mut)]
    pub collection: Account<'info, GameCollection>,
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut)]
    pub player: Signer<'info>,
    #[account(
        init,
        payer = authority,
        mint::decimals = 0,
        mint::authority = authority,
        mint::freeze_authority = authority,
    )]
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = authority,
        token::mint = mint,
        token::authority = player,
    )]
    pub player_token_account: Account<'info, TokenAccount>,
    pub collection_mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct UpgradeItem<'info> {
    #[account(mut)]
    pub game_item: Account<'info, GameItem>,
    #[account(mut)]
    pub player: Signer<'info>,
}

#[derive(Accounts)]
pub struct TransferItem<'info> {
    #[account(mut)]
    pub game_item: Account<'info, GameItem>,
    #[account(mut)]
    pub current_owner: Signer<'info>,
    /// CHECK: This is the new owner of the item
    pub new_owner: UncheckedAccount<'info>,
}

#[account]
pub struct GameCollection {
    pub authority: Pubkey,
    pub name: String,
    pub symbol: String,
    pub uri: String,
    pub total_supply: u64,
    pub is_mutable: bool,
}

#[account]
pub struct GameItem {
    pub owner: Pubkey,
    pub mint: Pubkey,
    pub item_type: String,
    pub rarity: String,
    pub stats: Vec<GameItemStat>,
    pub created_at: i64,
    pub upgrade_count: u8,
    pub is_transferable: bool,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct GameItemStat {
    pub stat_type: String,
    pub value: u32,
}

#[error_code]
pub enum GameNftError {
    #[msg("You are not the owner of this item")]
    NotOwner,
    #[msg("This item is not transferable")]
    NotTransferable,
} 