export interface Item {
  id: string;
  name: string;
  imageUrl: string;
  quantity: number;
  price: number;
  slug: string;
  category: string;
  rarity?: string;
  description?: string;
  solanaListing?: any; // For storing Solana program data
  isDemo?: boolean; // For demo items
  isUserListing?: boolean; // For user listed items from inventory
  listingData?: any; // Store the full listing data for user listings
}
