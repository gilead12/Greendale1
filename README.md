# 🎮 Greendale - Web3 Gaming Platform

A comprehensive blockchain-based gaming platform built with Next.js, Solana, and Supabase, featuring a farming simulation game with NFT marketplace integration.

## ✨ Features

### 🎯 Core Game Features
- **Farming Simulation**: Plant, grow, and harvest various crops
- **Inventory System**: Collect and manage game items
- **Crafting System**: Create tools and equipment
- **Marketplace**: Buy, sell, and trade items with other players
- **XP & Leveling**: Progressive character development system
- **Daily Rewards**: Login bonuses and achievements

### 🔗 Web3 Integration
- **Solana Wallet Support**: Connect with Phantom, Solflare, and other Solana wallets
- **NFT Marketplace**: Trade game items as NFTs
- **Blockchain Transactions**: Secure on-chain item ownership
- **Smart Contract Integration**: Solana program integration with Anchor framework

### 🎨 Technical Features
- **Phaser.js Game Engine**: Smooth 2D game rendering
- **Real-time Updates**: Supabase real-time database integration
- **Responsive Design**: Mobile-first approach with Tailwind CSS
- **TypeScript**: Full type safety and modern development experience

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- Yarn 3.2.3+
- Solana CLI tools
- Supabase account

### Installation

1. **Clone the repository**
   ```bash
   git clone <your-repo-url>
   cd greendale3/packages/nextjs
   ```

2. **Install dependencies**
   ```bash
   yarn install
   ```

3. **Environment Setup**
   Create a `.env.local` file with your configuration:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
   NEXT_PUBLIC_SOLANA_RPC_URL=your_solana_rpc_url
   ```

4. **Run the development server**
   ```bash
   yarn dev
   ```

5. **Build for production**
   ```bash
   yarn build
   ```

## 🏗️ Project Structure

```
packages/nextjs/
├── app/                    # Next.js 13+ app directory
│   ├── game/              # Main game interface
│   ├── marketplace/       # NFT marketplace
│   ├── inventory/         # Player inventory
│   ├── recipes/           # Crafting recipes
│   └── admin/             # Admin panel
├── components/            # Reusable UI components
├── game/                  # Phaser.js game logic
│   ├── scenes/           # Game scenes and levels
│   ├── entities/         # Game objects and characters
│   ├── managers/         # Game state management
│   └── resources/        # Game assets and data
├── hooks/                 # Custom React hooks
├── lib/                   # Utility libraries and services
├── services/              # External service integrations
└── supabase/              # Database migrations and functions
```

## 🎮 Game Mechanics

### Farming System
- **Crop Types**: 20+ different crops with unique growth cycles
- **Seasons**: Dynamic weather and seasonal effects
- **Tools**: Axe, hoe, pickaxe, and shovel for different activities
- **Resources**: Wood, stone, iron, and other materials

### Economy System
- **Green Tokens**: In-game currency for transactions
- **Market Dynamics**: Supply and demand based pricing
- **Trading**: Player-to-player item exchange
- **Staking**: Earn rewards by staking items

### Anti-Cheat System
- **Server Validation**: All game actions verified server-side
- **Rate Limiting**: Prevent exploitation of game mechanics
- **Audit Logging**: Comprehensive transaction tracking

## 🔧 Development

### Available Scripts
- `yarn dev` - Start development server
- `yarn build` - Build for production
- `yarn lint` - Run ESLint
- `yarn check-types` - TypeScript type checking
- `yarn format` - Format code with Prettier

### Code Style
- **ESLint**: Code quality and consistency
- **Prettier**: Code formatting
- **TypeScript**: Type safety and modern JavaScript features

## 🚀 Deployment

### Netlify Deployment
This project is configured for Netlify deployment with:
- Automatic builds on git push
- Static site generation
- Edge functions support
- CDN optimization

### Environment Variables
Set the following in your Netlify dashboard:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SOLANA_RPC_URL`

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](../LICENSE) file for details.

## 🙏 Acknowledgments

- Built with [Scaffold-ETH 2](https://github.com/scaffold-eth/scaffold-eth-2)
- Game engine powered by [Phaser.js](https://phaser.io/)
- Blockchain integration with [Solana](https://solana.com/)
- Database powered by [Supabase](https://supabase.com/)

## 📞 Support

For support and questions:
- Create an issue in this repository
- Join our Discord community
- Check the documentation in the `/docs` folder

---

**Happy Gaming! 🎮✨** 