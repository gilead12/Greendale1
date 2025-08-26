# 🚀 Netlify Deployment Guide for Greendale Game

This guide will help you deploy your Greendale game to Netlify for free hosting with automatic deployments.

## 📋 Prerequisites

- GitHub repository with your game code
- Netlify account (free)
- Environment variables configured

## 🔧 Step-by-Step Deployment

### 1. Prepare Your Repository

Ensure your repository has the following files:
- `netlify.toml` - Netlify configuration
- `package.json` - Dependencies and build scripts
- `.gitignore` - Exclude unnecessary files
- `README.md` - Project documentation

### 2. Connect to Netlify

1. **Sign up/Login to Netlify**
   - Go to [netlify.com](https://netlify.com)
   - Sign up with GitHub or existing account

2. **New Site from Git**
   - Click "New site from Git"
   - Choose GitHub as your Git provider
   - Select your Greendale repository

### 3. Configure Build Settings

Netlify will auto-detect Next.js, but verify these settings:

**Build command:**
```bash
yarn build
```

**Publish directory:**
```
out
```

**Node version:**
```
18
```

### 4. Set Environment Variables

In your Netlify dashboard, go to **Site settings > Environment variables** and add:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
NEXT_PUBLIC_SOLANA_RPC_URL=your_solana_rpc_url
NEXT_PUBLIC_IPFS_BUILD=true
```

### 5. Deploy

1. Click **Deploy site**
2. Wait for build to complete (usually 2-5 minutes)
3. Your site will be live at `https://your-site-name.netlify.app`

## 🔄 Automatic Deployments

### Enable Auto-Deploy
- **Automatic deploys**: Enabled by default
- **Branch deploys**: Deploy from any branch
- **Preview deploys**: Automatic for pull requests

### Custom Domain (Optional)
1. Go to **Domain management**
2. Click **Add custom domain**
3. Follow DNS configuration instructions

## 🛠️ Build Configuration

### netlify.toml
The `netlify.toml` file configures:
- Build commands and output directory
- Redirects for SPA routing
- Security headers
- Asset caching

### Build Optimization
- Static site generation for better performance
- Asset optimization and compression
- CDN distribution worldwide

## 🚨 Troubleshooting

### Common Issues

**Build Fails:**
- Check Node.js version (use 18+)
- Verify all dependencies are in package.json
- Check environment variables

**404 Errors:**
- Ensure `netlify.toml` has proper redirects
- Verify `out` directory is generated

**Environment Variables:**
- Double-check variable names
- Ensure no spaces in values
- Redeploy after adding variables

### Debug Builds
1. Check build logs in Netlify dashboard
2. Test build locally: `yarn build`
3. Verify `out` directory contents

## 📱 Performance Features

### Netlify Benefits
- **Global CDN**: Fast loading worldwide
- **Automatic HTTPS**: SSL certificates included
- **Edge Functions**: Serverless functions support
- **Form Handling**: Built-in form processing
- **Analytics**: Basic site analytics included

### Optimization Tips
- Use Next.js Image component for optimized images
- Enable gzip compression
- Leverage browser caching
- Minimize bundle size

## 🔒 Security

### Security Headers
The `netlify.toml` includes:
- X-Frame-Options: Prevent clickjacking
- X-XSS-Protection: XSS protection
- X-Content-Type-Options: MIME type sniffing protection
- Referrer-Policy: Control referrer information

### Environment Variables
- Never commit sensitive data to Git
- Use Netlify's encrypted environment variables
- Rotate keys regularly

## 📊 Monitoring

### Netlify Analytics
- Page views and unique visitors
- Top pages and referrers
- Performance metrics
- Error tracking

### Build Monitoring
- Build success/failure rates
- Build time optimization
- Dependency updates

## 🚀 Advanced Features

### Edge Functions
Deploy Supabase Edge Functions:
```toml
[build]
  functions = "supabase/functions"
```

### Branch Deploys
- Deploy different branches to different URLs
- Test features before merging to main
- Staging environment setup

### Form Handling
- Automatic form submissions
- Spam protection
- Email notifications

## 📞 Support

### Netlify Support
- [Netlify Docs](https://docs.netlify.com/)
- [Community Forum](https://community.netlify.com/)
- [Support Chat](https://www.netlify.com/support/)

### Game-Specific Issues
- Check game logs in browser console
- Verify Supabase connection
- Test Solana wallet integration

---

**Your Greendale game is now live on the web! 🎮✨** 