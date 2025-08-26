use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};

declare_id!("DUVx6vhkwvutiA6i7bUEf6D63n5mTvfCZETnbFKs8XBb");

#[program]
pub mod marketplace {
    use super::*;

    pub fn initialize_marketplace(ctx: Context<InitializeMarketplace>) -> Result<()> {
        let marketplace = &mut ctx.accounts.marketplace;
        marketplace.authority = ctx.accounts.authority.key();
        marketplace.fee_percentage = 250; // 2.5%
        marketplace.total_listings = 0;
        marketplace.is_active = true;
        Ok(())
    }

    pub fn create_listing(
        ctx: Context<CreateListing>,
        price: u64,
        item_type: String,
        metadata_uri: String,
    ) -> Result<()> {
        let listing = &mut ctx.accounts.listing;
        let marketplace = &mut ctx.accounts.marketplace;
        
        require!(
            ctx.accounts.seller_token_account.amount >= 1,
            MarketplaceError::InsufficientTokens
        );
        
        // Transfer NFT to escrow
        let transfer_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.seller_token_account.to_account_info(),
                to: ctx.accounts.escrow_token_account.to_account_info(),
                authority: ctx.accounts.seller.to_account_info(),
            },
        );
        token::transfer(transfer_ctx, 1)?;

        // Set listing data
        listing.seller = ctx.accounts.seller.key();
        listing.mint = ctx.accounts.mint.key();
        listing.price = price;
        listing.item_type = item_type;
        listing.metadata_uri = metadata_uri;
        listing.is_active = true;
        listing.created_at = Clock::get()?.unix_timestamp;
        listing.listing_id = marketplace.total_listings;

        marketplace.total_listings += 1;

        msg!("Created listing {} for mint {} at price {}", 
             listing.listing_id, 
             listing.mint, 
             listing.price);

        Ok(())
    }

    pub fn purchase_item(ctx: Context<PurchaseItem>) -> Result<()> {
        let listing = &mut ctx.accounts.listing;
        let marketplace = &ctx.accounts.marketplace;
        
        require!(listing.is_active, MarketplaceError::ListingNotActive);
        require!(
            ctx.accounts.escrow_token_account.amount >= 1,
            MarketplaceError::InsufficientTokens
        );
        
        // Calculate marketplace fee
        let fee = listing.price
            .checked_mul(marketplace.fee_percentage as u64)
            .ok_or(MarketplaceError::CalculationError)?
            .checked_div(10000)
            .ok_or(MarketplaceError::CalculationError)?;
        
        let seller_amount = listing.price
            .checked_sub(fee)
            .ok_or(MarketplaceError::CalculationError)?;
        
        // Transfer SOL to seller
        let seller_transfer = anchor_lang::system_program::Transfer {
            from: ctx.accounts.buyer.to_account_info(),
            to: ctx.accounts.seller.to_account_info(),
        };
        anchor_lang::system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                seller_transfer,
            ),
            seller_amount,
        )?;
        
        // Transfer fee to marketplace authority
        if fee > 0 {
            let fee_transfer = anchor_lang::system_program::Transfer {
                from: ctx.accounts.buyer.to_account_info(),
                to: ctx.accounts.marketplace_authority.to_account_info(),
            };
            anchor_lang::system_program::transfer(
                CpiContext::new(
                    ctx.accounts.system_program.to_account_info(),
                    fee_transfer,
                ),
                fee,
            )?;
        }
        
        // Transfer NFT to buyer
        let marketplace_key = marketplace.authority;
        let seeds = &[
            b"marketplace",
            marketplace_key.as_ref(),
            &[ctx.bumps.marketplace],
        ];
        let signer_seeds = &[&seeds[..]];
        
        let transfer_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.escrow_token_account.to_account_info(),
                to: ctx.accounts.buyer_token_account.to_account_info(),
                authority: ctx.accounts.marketplace.to_account_info(),
            },
            signer_seeds,
        );
        token::transfer(transfer_ctx, 1)?;
        
        listing.is_active = false;
        
        msg!("Item purchased: listing {} by buyer {}", 
             listing.listing_id, 
             ctx.accounts.buyer.key());
        
        Ok(())
    }

    pub fn cancel_listing(ctx: Context<CancelListing>) -> Result<()> {
        let listing = &mut ctx.accounts.listing;
        let marketplace = &ctx.accounts.marketplace;
        
        require!(listing.is_active, MarketplaceError::ListingNotActive);
        require!(listing.seller == ctx.accounts.seller.key(), MarketplaceError::NotSeller);
        require!(
            ctx.accounts.escrow_token_account.amount >= 1,
            MarketplaceError::InsufficientTokens
        );
        
        // Transfer NFT back to seller
        let marketplace_key = marketplace.authority;
        let seeds = &[
            b"marketplace",
            marketplace_key.as_ref(),
            &[ctx.bumps.marketplace],
        ];
        let signer_seeds = &[&seeds[..]];
        
        let transfer_ctx = CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.escrow_token_account.to_account_info(),
                to: ctx.accounts.seller_token_account.to_account_info(),
                authority: ctx.accounts.marketplace.to_account_info(),
            },
            signer_seeds,
        );
        token::transfer(transfer_ctx, 1)?;
        
        listing.is_active = false;
        
        msg!("Listing cancelled: {}", listing.listing_id);
        
        Ok(())
    }

    pub fn update_listing_price(
        ctx: Context<UpdateListingPrice>,
        new_price: u64,
    ) -> Result<()> {
        let listing = &mut ctx.accounts.listing;
        
        require!(listing.is_active, MarketplaceError::ListingNotActive);
        require!(listing.seller == ctx.accounts.seller.key(), MarketplaceError::NotSeller);
        require!(new_price > 0, MarketplaceError::InvalidPrice);
        
        let old_price = listing.price;
        listing.price = new_price;
        
        msg!("Listing {} price updated from {} to {}", 
             listing.listing_id, 
             old_price, 
             new_price);
        
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializeMarketplace<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + 32 + 2 + 8 + 1 + 32, // discriminator + authority + fee_percentage + total_listings + is_active + padding
        seeds = [b"marketplace", authority.key().as_ref()],
        bump
    )]
    pub marketplace: Account<'info, Marketplace>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct CreateListing<'info> {
    #[account(
        init,
        payer = seller,
        space = 8 + 32 + 32 + 8 + 64 + 256 + 1 + 8 + 8 + 32, // discriminator + seller + mint + price + item_type + metadata_uri + is_active + created_at + listing_id + padding
        seeds = [b"listing", mint.key().as_ref()],
        bump
    )]
    pub listing: Account<'info, Listing>,
    #[account(mut)]
    pub marketplace: Account<'info, Marketplace>,
    #[account(mut)]
    pub seller: Signer<'info>,
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        constraint = seller_token_account.mint == mint.key(),
        constraint = seller_token_account.owner == seller.key(),
    )]
    pub seller_token_account: Account<'info, TokenAccount>,
    #[account(
        init,
        payer = seller,
        token::mint = mint,
        token::authority = marketplace,
        seeds = [b"escrow", mint.key().as_ref()],
        bump
    )]
    pub escrow_token_account: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct PurchaseItem<'info> {
    #[account(mut)]
    pub listing: Account<'info, Listing>,
    #[account(
        mut,
        seeds = [b"marketplace", marketplace.authority.as_ref()],
        bump
    )]
    pub marketplace: Account<'info, Marketplace>,
    #[account(mut)]
    pub buyer: Signer<'info>,
    /// CHECK: This is the seller account that will receive payment
    #[account(
        mut,
        constraint = seller.key() == listing.seller
    )]
    pub seller: UncheckedAccount<'info>,
    /// CHECK: This is the marketplace authority that will receive fees
    #[account(
        mut,
        constraint = marketplace_authority.key() == marketplace.authority
    )]
    pub marketplace_authority: UncheckedAccount<'info>,
    pub mint: Account<'info, Mint>,
    #[account(
        init_if_needed,
        payer = buyer,
        token::mint = mint,
        token::authority = buyer,
    )]
    pub buyer_token_account: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [b"escrow", mint.key().as_ref()],
        bump,
        constraint = escrow_token_account.mint == mint.key()
    )]
    pub escrow_token_account: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}

#[derive(Accounts)]
pub struct CancelListing<'info> {
    #[account(mut)]
    pub listing: Account<'info, Listing>,
    #[account(
        mut,
        seeds = [b"marketplace", marketplace.authority.as_ref()],
        bump
    )]
    pub marketplace: Account<'info, Marketplace>,
    #[account(mut)]
    pub seller: Signer<'info>,
    pub mint: Account<'info, Mint>,
    #[account(
        mut,
        constraint = seller_token_account.mint == mint.key(),
        constraint = seller_token_account.owner == seller.key(),
    )]
    pub seller_token_account: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [b"escrow", mint.key().as_ref()],
        bump,
        constraint = escrow_token_account.mint == mint.key()
    )]
    pub escrow_token_account: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct UpdateListingPrice<'info> {
    #[account(mut)]
    pub listing: Account<'info, Listing>,
    pub seller: Signer<'info>,
}

#[account]
pub struct Marketplace {
    pub authority: Pubkey,
    pub fee_percentage: u16, // basis points (100 = 1%)
    pub total_listings: u64,
    pub is_active: bool,
}

#[account]
pub struct Listing {
    pub seller: Pubkey,
    pub mint: Pubkey,
    pub price: u64,
    pub item_type: String,
    pub metadata_uri: String,
    pub is_active: bool,
    pub created_at: i64,
    pub listing_id: u64,
}

#[error_code]
pub enum MarketplaceError {
    #[msg("Listing is not active")]
    ListingNotActive,
    #[msg("You are not the seller of this listing")]
    NotSeller,
    #[msg("Insufficient tokens in account")]
    InsufficientTokens,
    #[msg("Invalid price - must be greater than 0")]
    InvalidPrice,
    #[msg("Arithmetic calculation error")]
    CalculationError,
} 